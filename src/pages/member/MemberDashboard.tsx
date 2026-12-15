import { useAuth } from "@/contexts/AuthContext";
import { getDevicePlatform } from "@/lib/devicePlatform";
import { leaveTypeLabel } from "@/lib/leaveLabel";
import { useEffect, useMemo, useRef, useState, Suspense } from "react";
import { supabase } from "@/integrations/supabase/client";
import { format, startOfMonth, endOfMonth, eachDayOfInterval, getDay, isSameDay, addMonths, subMonths, isBefore, differenceInMinutes } from "date-fns";
import { Clock, LogIn, LogOut, ChevronLeft, ChevronRight, Sparkles, AlertTriangle, CheckCircle, Timer, XCircle, UserCircle, Send, FileText, CalendarDays, Home, MapPin, Info, Sun, Moon, Sunrise, Sunset } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";

import { useToast } from "@/hooks/use-toast";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import OnboardingChecklist from "@/components/OnboardingChecklist";
import GoalsWidget from "@/components/GoalsWidget";
import FocusCard from "@/components/FocusCard";
import PendingReviewsWidget from "@/components/PendingReviewsWidget";
import { Skeleton } from "@/components/ui/skeleton";
import { distanceMeters, getCurrentPosition } from "@/lib/geo";
import { useIsMobile } from "@/hooks/use-mobile";
import WeatherWidget from "@/components/WeatherWidget";
import { getActiveLeaveTypes, getBirthdaysInMonth, getHolidaysAll, getWorkTimeConfig } from "@/lib/orgDataCache";
import { dashboardRequest } from "@/lib/dashboardRequest";
import { getMyProfileBits } from "@/lib/myProfileBits";
import { getTodayAttendance, invalidateTodayAttendance } from "@/lib/todayAttendance";
import { getAppContext, getMyCalendarMonth, getMyLeaveSummary, invalidateLeaveSummary } from "@/lib/dashboardData";
import { reusableAllowance, type RememberedAllowance } from "@/lib/wfhAllowance";
import DashboardSectionState from "@/components/DashboardSectionState";
import { cumulativeAllocation, offDayIndexSet, sumLeaveDaysByType, clipLeaveToYear } from "@/lib/leaveAllocation";
import { lazyWithRetry } from "@/lib/lazyWithRetry";
import { coreRetryDelay, readTodaySnapshot, saveTodaySnapshot, type TodayAttendanceRow } from "@/lib/dashboardCore";

// Both are only shown after an explicit user action (clock out / clock in),
// so they stay out of the dashboard's initial bundle.
const SignOffOverlay = lazyWithRetry(() => import("@/components/SignOffOverlay"));
const EnergyPickerModal = lazyWithRetry(() => import("@/components/EnergyPickerModal"));


interface LeaveTypeInfo {
  name: string;
  max_days: number;
  is_paid?: boolean;
  color: string;
}
interface WorkTimeConfig {
  shift_start: string;
  shift_end: string;
  grace_period_minutes: number;
  half_day_threshold_minutes: number;
  off_days: string[];
  office_lat: number;
  office_lng: number;
  office_radius_meters: number;
}

function getClockInStatus(clockInTime: Date, config: WorkTimeConfig) {
  const mins = clockInTime.getHours() * 60 + clockInTime.getMinutes();
  const [sh, sm] = config.shift_start.split(":").map(Number);
  const shiftStart = sh * 60 + sm;
  const lateBy = mins - shiftStart;

  if (lateBy <= 0) return { label: "On Time", color: "text-success", icon: CheckCircle };
  if (lateBy <= config.grace_period_minutes) return { label: "Within Grace", color: "text-success", icon: CheckCircle };
  const lateH = Math.floor(lateBy / 60);
  const lateM = lateBy % 60;
  const lateLabel = lateH > 0 ? `${lateH}h ${lateM}m` : `${lateM}m`;
  return { label: `Late by ${lateLabel}`, color: "text-warning", icon: AlertTriangle };
}

// Keep the existing call shape, but never substitute empty records on failure.
// Callers pass a factory so a brief 503 can be rebuilt instead of failing.
function safeDashboardQuery<T>(request: PromiseLike<T> | (() => PromiseLike<T>), _fallback: T) {
  return dashboardRequest(request);
}

export default function MemberDashboard() {
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [profile, setProfile] = useState<any>(null);
  const [isNewUser, setIsNewUser] = useState(false);
  const [isClockedIn, setIsClockedIn] = useState(false);
  const [clockAnimating, setClockAnimating] = useState<"in" | "out" | null>(null);
  const [showSignOff, setShowSignOff] = useState(false);
  const [showEnergyPicker, setShowEnergyPicker] = useState(false);
  const isMobile = useIsMobile();
  const [alreadyClockedOut, setAlreadyClockedOut] = useState(false);
  const [currentAttendance, setCurrentAttendance] = useState<any>(null);
  const [clockInTime, setClockInTime] = useState("");
  const [clockInStatus, setClockInStatus] = useState<{ label: string; color: string; icon: any } | null>(null);
  const [confirmClockOut, setConfirmClockOut] = useState(false);
  const [leaveTypes, setLeaveTypes] = useState<LeaveTypeInfo[]>([]);
  const [leaveUsed, setLeaveUsed] = useState<Record<string, number>>({});
  const [leaveAdjust, setLeaveAdjust] = useState<Record<string, number>>({});
  const [recentRequests, setRecentRequests] = useState<any[]>([]);
  const [calMonth, setCalMonth] = useState(new Date());
  const [leaveDates, setLeaveDates] = useState<{ date: string; color: string; isHalfDay?: boolean; period?: string }[]>([]);
  const [holidayDates, setHolidayDates] = useState<Record<string, string>>({});
  const [attendanceDates, setAttendanceDates] = useState<Set<string>>(new Set());
  const [halfDayAttendance, setHalfDayAttendance] = useState<Record<string, "first_half" | "second_half">>({});
  const [birthdayDates, setBirthdayDates] = useState<Record<string, string[]>>({});
  const [workConfig, setWorkConfig] = useState<WorkTimeConfig>({
    shift_start: "09:00", shift_end: "18:00", grace_period_minutes: 15,
    half_day_threshold_minutes: 240, off_days: ["sunday", "saturday"],
    office_lat: 28.423410494810966, office_lng: 77.08663295361646, office_radius_meters: 100,
  });
  const [wfhAllowed, setWfhAllowed] = useState(0);
  const [wfhUsed, setWfhUsed] = useState(0);
  const [hasWfh, setHasWfh] = useState(false);

  const [clockingIn, setClockingIn] = useState(false);
  const [clockingOut, setClockingOut] = useState(false);

  const [now, setNow] = useState(new Date());
  const [loading, setLoading] = useState(true);
  // True when a core read failed and the page is showing last known data.
  const [coreDegraded, setCoreDegraded] = useState(false);
  const coreRetryAttempt = useRef(0);
  const coreRetryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [calLoading, setCalLoading] = useState(true);
  const [calError, setCalError] = useState(false);
  const [leaveLoading, setLeaveLoading] = useState(true);
  const [leaveError, setLeaveError] = useState(false);
  const [wfhLoading, setWfhLoading] = useState(true);
  const [wfhError, setWfhError] = useState(false);
  // Secondary widgets (goals, focus, reviews, onboarding) mount after the
  // first paint so they don't join the initial query burst.
  const [widgetsReady, setWidgetsReady] = useState(false);

  // fetchAll already reads the company config and this member's WFH allowance
  // row. Secondary widgets reuse those rows from memory instead of asking
  // Supabase for the identical rows a fraction of a second later.
  const companyConfigRef = useRef<any>(null);
  const wfhAllowanceRef = useRef<RememberedAllowance | null>(null);

  // The clock only renders hours/minutes, so tick once per minute (aligned to
  // the minute boundary) instead of every second — that alone removes ~59
  // full dashboard re-renders per minute.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      const d = new Date();
      const msToNextMinute = 60000 - (d.getSeconds() * 1000 + d.getMilliseconds());
      timer = setTimeout(() => {
        setNow(new Date());
        schedule();
      }, msToNextMinute + 50);
    };
    schedule();
    return () => clearTimeout(timer);
  }, []);


  useEffect(() => {
    if (!user) return;
    fetchAll();
  }, [user?.id]);

  // Calendar loads once attendance prerequisites are in, alongside the other
  // secondary sections. Leave dates it shows come from the leave summary; a
  // leave failure is reflected through `calendarFailed` below.
  useEffect(() => {
    if (!user || loading || coreDegraded) return;
    void fetchCalendarData();
  }, [user?.id, calMonth, loading, coreDegraded]);
  const fetchAll = async (isAutoRetry = false) => {
    if (!user) return;
    if (coreRetryTimer.current) { clearTimeout(coreRetryTimer.current); coreRetryTimer.current = null; }
    if (!isAutoRetry) coreRetryAttempt.current = 0;
    setLoading(true);
    const year = new Date().getFullYear();
    const todayStr = format(new Date(), "yyyy-MM-dd");

    // Only profile, today's attendance and clock-in prerequisites block attendance.
    // Each read settles on its own: one slow read never takes the page down.
    // Profile, today's attendance and the WFH allowance arrive together in the
    // app-context read the shell already makes (one request for all of them).
    const [profileRes, todayAllRes, wtcRes, allowRes] = await Promise.allSettled([
      dashboardRequest(() => getMyProfileBits(user.id)),
      getTodayAttendance(user.id),
      getWorkTimeConfig<WorkTimeConfig>(),
      (async () => {
        const ctx = await getAppContext(user.id);
        if (ctx) return { data: ctx.wfh_allowance };
        return dashboardRequest<any>(() => (supabase as any).from("wfh_allowances").select("days_allowed, used_override, used_override_at").eq("user_id", user.id).eq("year", year).maybeSingle());
      })(),
    ]);

    let degraded = false;

    if (profileRes.status === "fulfilled" && profileRes.value) {
      setProfile(profileRes.value);
    } else {
      degraded = true;
    }

    const cfg = wtcRes.status === "fulfilled" ? (wtcRes.value as any) : null;
    if (!cfg) degraded = true;
    companyConfigRef.current = cfg || null;
    if (cfg) {
      setWorkConfig({
        shift_start: cfg.shift_start || "09:00",
        shift_end: cfg.shift_end || "18:00",
        grace_period_minutes: cfg.grace_period_minutes ?? 15,
        half_day_threshold_minutes: cfg.half_day_threshold_minutes ?? 240,
        off_days: cfg.off_days || ["sunday", "saturday"],
        office_lat: cfg.office_lat ?? 28.423410494810966,
        office_lng: cfg.office_lng ?? 77.08663295361646,
        office_radius_meters: cfg.office_radius_meters ?? 100,
      });
    }

    // Only remember the allowance row when it actually arrived, so a failed
    // read is re-attempted by the widget instead of being remembered as "none".
    if (allowRes.status === "fulfilled") {
      const allowData = (allowRes.value as any).data ?? null;
      wfhAllowanceRef.current = { userId: user.id, year, data: allowData };
      setHasWfh(!!allowData);
      setWfhAllowed(allowData?.days_allowed ?? 0);
    }

    // Today's attendance: live rows when available, otherwise the last status
    // this tab saw. Clock in/out always re-verifies against the server.
    let todayRecords: TodayAttendanceRow[] | null = null;
    if (todayAllRes.status === "fulfilled") {
      todayRecords = todayAllRes.value;
      saveTodaySnapshot(user.id, todayStr, todayRecords);
    } else {
      degraded = true;
      todayRecords = readTodaySnapshot(user.id, todayStr);
    }
    if (todayRecords) {
      const activeAttendance = todayRecords.find((record) => !record.clock_out) || null;
      if (activeAttendance) {
        setIsClockedIn(true);
        setAlreadyClockedOut(false);
        setCurrentAttendance(activeAttendance);
        const cinTime = new Date(activeAttendance.clock_in);
        setClockInTime(format(cinTime, "hh:mm a"));
        if (cfg) setClockInStatus(getClockInStatus(cinTime, cfg));
      } else {
        setIsClockedIn(false);
        setAlreadyClockedOut(todayRecords.length > 0);
        if (todayRecords.length > 0 && cfg) {
          setClockInStatus(getClockInStatus(new Date(todayRecords[0].clock_in), cfg));
        }
      }
    }

    setCoreDegraded(degraded);
    // Widgets stay mounted across re-reads (auto retry, refresh) so they keep
    // their own data instead of unmounting and fetching it all again.
    setLoading(false);

    if (degraded) {
      // Slow, jittered, capped re-reads so a struggling database is not flooded.
      const delay = coreRetryDelay(coreRetryAttempt.current);
      if (delay !== null) {
        coreRetryAttempt.current += 1;
        coreRetryTimer.current = setTimeout(() => {
          coreRetryTimer.current = null;
          if (document.visibilityState === "visible") void fetchAll(true);
        }, delay);
      }
    } else {
      coreRetryAttempt.current = 0;
    }
  };

  useEffect(() => () => { if (coreRetryTimer.current) clearTimeout(coreRetryTimer.current); }, []);

  // Secondary sections start together once attendance prerequisites are in.
  // They are independent, so none waits on another; each has its own
  // failure/retry state and none hides attendance.
  useEffect(() => {
    if (loading || coreDegraded || !user) return;
    void fetchLeaveSummary();
    void fetchWfhUsage();
    setWidgetsReady(true);
  }, [loading, coreDegraded, user?.id]);

  const fetchWfhUsage = async () => {
    if (!user) return;
    setWfhLoading(true);
    setWfhError(false);
    try {
      const year = new Date().getFullYear();
      const yStart = `${year}-01-01T00:00:00Z`;
      const yEnd = `${year}-12-31T23:59:59Z`;
      // The allowance row came back with the core load; only the WFH day count
      // is re-read here because that is the value that changes during the day.
      const remembered = reusableAllowance(wfhAllowanceRef.current, user.id, year);
      // The counts arrive with the leave summary (one request for both sections).
      const summary = await getMyLeaveSummary(user.id, year);
      if (summary) {
        const allowance = remembered ? remembered.data : (await getAppContext(user.id))?.wfh_allowance;
        const override = (allowance as any)?.used_override;
        setWfhUsed(override != null ? override + summary.wfh_count_after_override : summary.wfh_count);
        return;
      }
      const [allowRes, wfhUsedRes] = await Promise.all([
        remembered
          ? Promise.resolve(remembered)
          : dashboardRequest<any>(() => (supabase as any).from("wfh_allowances").select("days_allowed, used_override, used_override_at").eq("user_id", user.id).eq("year", year).maybeSingle()),
        dashboardRequest(() => supabase.from("attendance").select("id", { count: "exact", head: true }).eq("user_id", user.id).eq("is_wfh", true).gte("clock_in", yStart).lte("clock_in", yEnd)),
      ]);
    const override = (allowRes.data as any)?.used_override;
    const overrideAt = (allowRes.data as any)?.used_override_at as string | null;
    const actualUsed = (wfhUsedRes as any)?.count ?? 0;
    let afterOverride = 0;
    if (overrideAt) {
      // Second count query only runs when an override exists (rare).
      const { count } = await dashboardRequest(() => supabase.from("attendance").select("id", { count: "exact", head: true })
        .eq("user_id", user.id).eq("is_wfh", true)
        .gte("clock_in", yStart).lte("clock_in", yEnd)
        .gt("clock_in", overrideAt));
      afterOverride = count ?? 0;
    }
    setWfhUsed(override != null ? override + afterOverride : actualUsed);

    } catch { setWfhError(true); }
    finally { setWfhLoading(false); }
  };

  const fetchLeaveSummary = async () => {
    if (!user) return;
    setLeaveLoading(true);
    setLeaveError(false);
    try {
      const year = new Date().getFullYear();
      // Leave types, recent requests, approved leaves and adjustments arrive
      // in one request; holidays and work settings come from the settings cache.
      const [summary, holidaysRes, cfg] = await Promise.all([
        getMyLeaveSummary(user.id, year),
        getHolidaysAll(),
        companyConfigRef.current
          ? Promise.resolve<WorkTimeConfig>(companyConfigRef.current)
          : getWorkTimeConfig<WorkTimeConfig>(),
      ]);
      const [typesRes, leavesRes, adjRes, approvedRes] = summary
        ? [summary.leave_types, { data: summary.recent }, { data: summary.adjustments }, { data: summary.approved }] as const
        : await Promise.all([
          getActiveLeaveTypes(),
          dashboardRequest(() => supabase.from("leave_requests").select("id, leave_type, start_date, end_date, reason, status, is_half_day, half_day_period, created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(10)),
          dashboardRequest<any>(() => (supabase as any).from("leave_balance_adjustments").select("leave_type_id, days").eq("user_id", user.id).eq("year", year)),
          // Balances must be counted from every approved leave this year. The
          // recent-requests list above is capped at 10 rows and would drop older
          // approved leaves, overstating what is left.
          dashboardRequest<any>(() => (supabase as any).from("leave_requests").select("leave_type, start_date, end_date, is_half_day, half_day_period")
            .eq("user_id", user.id).eq("status", "approved")
            .lte("start_date", `${year}-12-31`).gte("end_date", `${year}-01-01`)),
        ]);
    setLeaveTypes(((typesRes || []) as LeaveTypeInfo[]).filter((type) => type.is_paid !== false));
    const leaves = leavesRes.data || [];
    setRecentRequests(leaves);
    const approvedLeaves = ((approvedRes.data || []) as any[]).map((l) => clipLeaveToYear(l, year));

    const hasAttendance = isClockedIn || alreadyClockedOut;
    const hasLeaves = leaves.length > 0;
    setIsNewUser(!hasAttendance && !hasLeaves);

    const typeIdByName: Record<string, string> = {};
    (typesRes || []).forEach((t: any) => {
      if (t.is_paid !== false) typeIdByName[(t.name || "").toLowerCase()] = t.id;
    });

    const offSetForLeave = offDayIndexSet(cfg?.off_days);
    const holidaySetForLeave = new Set<string>((holidaysRes || []).map((h: any) => String(h.date).slice(0, 10)));

    setLeaveUsed(sumLeaveDaysByType(approvedLeaves, typeIdByName, offSetForLeave, holidaySetForLeave));


    const adj: Record<string, number> = {};
    (adjRes.data || []).forEach((a: any) => {
      adj[a.leave_type_id] = (adj[a.leave_type_id] || 0) + Number(a.days || 0);
    });
    setLeaveAdjust(adj);

    const dates: { date: string; color: string; isHalfDay?: boolean; period?: string }[] = [];
    approvedLeaves.forEach((l: any) => {
      const s = new Date(l.start_date);
      const e = new Date(l.end_date);
      const lt = (l.leave_type || "").toLowerCase();
      const typeInfo = (typesRes || []).find((t: any) => (t.name || "").toLowerCase() === lt);
      const color = typeInfo ? (typeInfo as LeaveTypeInfo).color : "#8B5CF6";
      const allDays = eachDayOfInterval({ start: s, end: e });
      allDays.forEach((d) => dates.push({
        date: format(d, "yyyy-MM-dd"),
        color,
        isHalfDay: l.is_half_day,
        period: l.half_day_period,
      }));
    });
    setLeaveDates(dates);

    const hMap: Record<string, string> = {};
    (holidaysRes || []).forEach((h: any) => { hMap[h.date] = h.name; });
    setHolidayDates(hMap);
    } catch { setLeaveError(true); }
    finally { setLeaveLoading(false); }
  };

  const fetchCalendarData = async () => {
    if (!user) return;
    setCalLoading(true);
    setCalError(false);
    try {
    const mStart = format(startOfMonth(calMonth), "yyyy-MM-dd");
    const mEnd = format(endOfMonth(calMonth), "yyyy-MM-dd");
    const month = calMonth.getMonth() + 1;

    // Own attendance and birthdays for the month arrive in one request.
    const loadMonth = async () => {
      const combined = await getMyCalendarMonth(`${mStart}T00:00:00`, `${mEnd}T23:59:59`, month);
      if (combined) return [{ data: combined.attendance }, combined.birthdays] as const;
      return Promise.all([
        safeDashboardQuery(() => supabase.from("attendance").select("clock_in, clock_out").eq("user_id", user!.id)
          .gte("clock_in", `${mStart}T00:00:00`).lte("clock_in", `${mEnd}T23:59:59`), { data: [] } as any),
        // Only this month's birthdays, not every member's profile.
        getBirthdaysInMonth(month),
      ]);
    };
    const [[attendanceRes, birthdays], cfgRes] = await Promise.all([
      loadMonth(),
      safeDashboardQuery(() => companyConfigRef.current
        ? Promise.resolve(companyConfigRef.current)
        : getWorkTimeConfig("half_day_threshold_minutes, second_half_start"), null),
    ]);

    const halfDayThreshold = (cfgRes as any)?.half_day_threshold_minutes ?? 240;
    const secondHalfStart = ((cfgRes as any)?.second_half_start ?? "13:00") as string;
    const [shH, shM] = secondHalfStart.split(":").map(Number);

    // Attendance dates set — only count as full "present" if clocked out and worked the full half-day threshold
    const attSet = new Set<string>();
    const halfMap: Record<string, "first_half" | "second_half"> = {};
    (attendanceRes.data || []).forEach((a: any) => {
      if (!a.clock_out) return;
      const inDate = new Date(a.clock_in);
      const mins = (new Date(a.clock_out).getTime() - inDate.getTime()) / 60000;
      const key = format(inDate, "yyyy-MM-dd");
      if (mins >= halfDayThreshold) {
        attSet.add(key);
      } else if (mins >= halfDayThreshold / 2) {
        // Half day worked — figure out which half by clock-in time
        const inMins = inDate.getHours() * 60 + inDate.getMinutes();
        const splitMins = shH * 60 + shM;
        halfMap[key] = inMins >= splitMins ? "second_half" : "first_half";
      }
    });
    setAttendanceDates(attSet);
    setHalfDayAttendance(halfMap);

    // Birthday map
    const bMap: Record<string, string[]> = {};
    birthdays.forEach((b) => {
      const dayKey = format(new Date(calMonth.getFullYear(), month - 1, b.birth_day), "yyyy-MM-dd");
      if (!bMap[dayKey]) bMap[dayKey] = [];
      bMap[dayKey].push(b.full_name || "?");
    });
    setBirthdayDates(bMap);
    } catch {
      setCalError(true);
    } finally {
      setCalLoading(false);
    }
  };

  const handleClockIn = async () => {
    if (!user || clockingIn || isClockedIn) return;
    setClockingIn(true);
    try {
      const year = new Date().getFullYear();
      // The GPS fix is the slowest step (up to 15s). When the allowance row
      // loaded with the dashboard says this member is geofenced, start it now,
      // alongside the server checks, instead of after them. The fresh allowance
      // read below still decides whether the position is used.
      const remembered = reusableAllowance(wfhAllowanceRef.current, user.id, year);
      const earlyPosition = remembered?.data ? getCurrentPosition() : null;
      // Handled when awaited below; silence the rejection if it never is.
      earlyPosition?.catch(() => {});
      const [existing, freshConfig, allowance] = await Promise.all([
        getTodayAttendance(user.id, true),
        getWorkTimeConfig<WorkTimeConfig>("*", true),
        // Re-read fresh at clock-in time: geofencing must never use a stale allowance row.
        dashboardRequest<any>(() => (supabase as any).from("wfh_allowances").select("days_allowed").eq("user_id", user.id).eq("year", year).maybeSingle()),
      ]);
      if (existing && existing.length > 0) {
        const active = existing.find((e: any) => !e.clock_out);
        if (active) {
          setIsClockedIn(true);
          setCurrentAttendance(active);
          setClockInTime(format(new Date(active.clock_in), "hh:mm a"));
          toast({ title: "Already clocked in", description: "You already have an active session today." });
          return;
        }
        toast({ title: "Already clocked in today", description: "You've already recorded attendance for today.", variant: "destructive" });
        return;
      }
      // Geofence only applies to users with a WFH allowance assigned
      let isWfh = false;
      let distRounded: number | null = null;
      if (allowance.data) {
        let pos;
        try {
          pos = await (earlyPosition ?? getCurrentPosition());
        } catch (e: any) {
          toast({ title: "Location required", description: e.message, variant: "destructive" });
          return;
        }
        const dist = distanceMeters(pos.lat, pos.lng, freshConfig.office_lat, freshConfig.office_lng);
        isWfh = dist > freshConfig.office_radius_meters;
        distRounded = Math.round(dist);
      }

      const nowTime = new Date();
      const { data, error } = await supabase
        .from("attendance")
        .insert({
          user_id: user!.id,
          clock_in: nowTime.toISOString(),
          is_wfh: isWfh,
          distance_meters: distRounded,
          platform: getDevicePlatform(),
        } as any)
        .select().single();


      if (error) { toast({ title: "Error", description: error.message, variant: "destructive" }); return; }
      setClockAnimating("in");
      setTimeout(() => setClockAnimating(null), 1200);
      setIsClockedIn(true);
      setCurrentAttendance(data);
      setClockInTime(format(nowTime, "hh:mm a"));
      setIsNewUser(false);
      invalidateTodayAttendance(user!.id);
      // A WFH clock-in changes the yearly WFH count it carries.
      invalidateLeaveSummary(user!.id);
      saveTodaySnapshot(user!.id, format(nowTime, "yyyy-MM-dd"), [data as TodayAttendanceRow]);
      // Mood check-in is enforced app-wide (see AppLayout) — notify it right away
      window.dispatchEvent(new Event("pw:clocked-in"));


      setClockInStatus(getClockInStatus(nowTime, freshConfig));
      if (isWfh) {
        setWfhUsed((u) => u + 1);
        const balance = wfhAllowed - (wfhUsed + 1);
        toast({
          title: "Clocked In · WFH",
          description: balance < 0
            ? `Marked as Work From Home. Balance: ${balance} (over limit by ${Math.abs(balance)}).`
            : `Marked as Work From Home. Remaining: ${balance} day(s).`,
        });
      } else {
        toast({ title: "Clocked In!", description: `At ${format(nowTime, "hh:mm a")} from office` });
      }
    } catch {
      toast({ title: "Couldn’t clock in", description: "Attendance could not be verified. Please try again shortly.", variant: "destructive" });
    } finally {
      setClockingIn(false);
    }
  };

  const handleClockOut = async () => {
    if (!currentAttendance || clockingOut) return;
    setClockingOut(true);
    try {
      const attempt = async () =>
        supabase
          .from("attendance")
          .update({ clock_out: new Date().toISOString() })
          .eq("id", currentAttendance.id);

      let error: any = null;
      for (let i = 0; i < 3; i++) {
        const res = await attempt();
        error = res.error;
        if (!error) break;
        const msg = `${error.message ?? ""}`.toLowerCase();
        const transient =
          msg.includes("failed to fetch") || msg.includes("network") ||
          msg.includes("fetch") || msg.includes("timeout") ||
          msg.includes("jwt") || msg.includes("502") || msg.includes("503") || msg.includes("504");
        if (!transient) break;
        // Let the connection settle; Supabase auto-refresh owns token rotation.
        await new Promise((r) => setTimeout(r, 600 * (i + 1)));
      }

      if (error) {
        toast({
          title: "Couldn't clock out",
          description: "Your connection dropped. Check your internet and tap Clock Out again.",
          variant: "destructive",
        });
        return;
      }
      setClockAnimating("out");
      setTimeout(() => setClockAnimating(null), 1200);
      if (user) {
        const outDay = format(new Date(currentAttendance.clock_in), "yyyy-MM-dd");
        saveTodaySnapshot(user.id, outDay, [{ ...currentAttendance, clock_out: new Date().toISOString() }]);
        invalidateTodayAttendance(user.id);
      }
      setIsClockedIn(false);
      setAlreadyClockedOut(true);
      setCurrentAttendance(null);
      if (!isMobile) setShowSignOff(true);
      toast({ title: "Clocked Out!", description: `At ${format(new Date(), "hh:mm a")}` });
      // Only today's calendar cell can change (it may now count as present);
      // leave, WFH, goals and other widgets are unaffected by clocking out.
      if (isSameDay(startOfMonth(calMonth), startOfMonth(new Date()))) void fetchCalendarData();
    } finally {
      setClockingOut(false);
    }
  };


  const greeting = () => {
    const h = now.getHours();
    if (h < 12) return "Good Morning";
    if (h < 17) return "Good Afternoon";
    return "Good Evening";
  };

  const statusColors: Record<string, string> = {
    pending: "bg-warning/20 text-warning border border-warning/30",
    approved: "bg-success/20 text-success border border-success/30",
    rejected: "bg-destructive/20 text-destructive border border-destructive/30",
  };

  const leaveColorMap: Record<string, string> = {
    annual: "#3B82F6",
    sick: "#EF4444",
    personal: "#A855F7",
    unpaid: "#10B981",
  };

  // Lowercased off-day lookup — previously re-mapped for every calendar cell.
  const offDaySet = useMemo(
    () => new Set((workConfig.off_days || []).map((d) => d.toLowerCase())),
    [workConfig.off_days],
  );

  // Calendar logic — memoised so the month grid is only rebuilt when the month
  // changes, not on every clock tick or state update.
  const { days, startDay } = useMemo(() => {
    const monthStart = startOfMonth(calMonth);
    return {
      days: eachDayOfInterval({ start: monthStart, end: endOfMonth(calMonth) }),
      startDay: getDay(monthStart),
    };
  }, [calMonth]);
  const todayKey = format(now, "yyyy-MM-dd");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const today = useMemo(() => new Date(), [todayKey]);

  // O(1) lookup per day instead of a linear scan through every leave date.
  const leaveDateMap = useMemo(() => {
    const map: Record<string, { date: string; color: string; isHalfDay?: boolean; period?: string }> = {};
    leaveDates.forEach((ld) => {
      // Weekends (off days) and holidays are never leave days
      const d = new Date(ld.date + "T00:00:00");
      const dayName = format(d, "EEEE").toLowerCase();
      if (offDaySet.has(dayName)) return;
      if (holidayDates[ld.date]) return;
      if (!map[ld.date]) map[ld.date] = ld;
    });
    return map;
  }, [leaveDates, offDaySet, holidayDates]);

  // The calendar shows attendance/birthdays (its own read) and leave and
  // holiday dates (from the leave summary), so it waits on and fails with both.
  const calendarFailed = calError || leaveError;
  const calendarLoading = !calendarFailed && (calLoading || leaveLoading);

  const monthHolidays = useMemo(
    () => Object.entries(holidayDates).filter(([date]) => {
      const d = new Date(date + "T00:00:00");
      return d.getMonth() === calMonth.getMonth() && d.getFullYear() === calMonth.getFullYear();
    }),
    [holidayDates, calMonth],
  );

  const monthBirthdays = useMemo(
    () => Object.entries(birthdayDates).filter(([date]) => {
      const d = new Date(date + "T00:00:00");
      return d.getMonth() === calMonth.getMonth() && d.getFullYear() === calMonth.getFullYear();
    }),
    [birthdayDates, calMonth],
  );

  return (
    <div className="space-y-6">
      {coreDegraded && !loading && (
        <div role="status" className="flex flex-col gap-3 rounded-xl border border-warning/30 bg-warning/10 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
            <p className="text-sm text-foreground">
              Live data is slow right now. You are seeing your last known status and can still clock in or out. We will refresh it automatically.
            </p>
          </div>
          <Button variant="outline" size="sm" className="shrink-0" onClick={() => void fetchAll()}>Refresh now</Button>
        </div>
      )}
      <Suspense fallback={null}>
        {showSignOff && (
          <SignOffOverlay show={showSignOff} name={profile?.full_name} onDone={() => setShowSignOff(false)} />
        )}
      </Suspense>


      {/* Welcome Banner */}
      {(() => {
        const h = now.getHours();
        const TimeIcon = h < 6 ? Moon : h < 12 ? Sunrise : h < 17 ? Sun : h < 20 ? Sunset : Moon;
        const firstName = profile?.full_name?.split(" ")[0] || "";
        const accent =
          h < 6 ? "rest easy" :
          h < 12 ? "make it count" :
          h < 17 ? "keep flowing" :
          h < 20 ? "wind it down" : "soft landing";
        return (
          <div className="relative overflow-hidden rounded-2xl md:rounded-[28px] border border-border/60 bg-card">
            {/* Drifting soft shapes — borrowed from auth */}
            <div className="pointer-events-none absolute -top-16 -left-12 h-56 w-56 rounded-full bg-primary/10 blur-3xl animate-drift" />
            <div className="pointer-events-none absolute -bottom-20 -right-10 h-56 w-56 rounded-full bg-secondary/10 blur-3xl animate-drift-slow" />

            {/* Grain */}
            <svg className="pointer-events-none absolute inset-0 w-full h-full opacity-[0.035] mix-blend-multiply" aria-hidden>
              <filter id="grainBanner">
                <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" stitchTiles="stitch" />
                <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.9 0" />
              </filter>
              <rect width="100%" height="100%" filter="url(#grainBanner)" />
            </svg>

            <div className="relative px-5 py-4 sm:px-7 sm:py-5 md:px-10 md:py-6">
              {/* Eyebrow & Weather */}
              <div className="flex items-center justify-between gap-4">
                <p className="flex items-center gap-2 text-[10px] sm:text-xs uppercase tracking-[0.32em] text-muted-foreground">
                  <TimeIcon className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-foreground/60" />
                  {format(now, "EEEE")} · {format(now, "MMM d")}
                </p>
                <WeatherWidget />
              </div>

              {/* Headline */}
              <h1 className="mt-3 font-display font-extrabold leading-[0.98] tracking-tight text-foreground text-[26px] xs:text-3xl sm:text-4xl md:text-5xl">
                {greeting()},
                <br className="sm:hidden" />
                <span className="hidden sm:inline"> </span>
                <span className="relative inline-block">
                  <span
                    className="italic font-normal text-primary"
                    style={{ fontFamily: "'Instrument Serif', serif" }}
                  >
                    {firstName || <span className="inline-block align-middle h-[0.8em] w-32 sm:w-40 rounded-md bg-foreground/10 animate-pulse" />}
                  </span>
                  <svg
                    viewBox="0 0 300 14"
                    className="absolute -bottom-1.5 left-0 w-full h-2.5 text-primary/60"
                    fill="none"
                    preserveAspectRatio="none"
                  >
                    <path
                      d="M2 8 Q 75 1 150 7 T 298 6"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      className="underline-draw"
                    />
                  </svg>
                </span>
                <span className="text-foreground/90">.</span>
              </h1>

              {/* Footer row: live clock + paper plane */}
              <div className="mt-4 sm:mt-5 flex items-end justify-between gap-4">
                <div className="flex items-baseline gap-2 font-display">
                  <span className="text-2xl sm:text-3xl md:text-4xl font-bold text-foreground tabular-nums tracking-tight leading-none">
                    {format(now, "hh:mm")}
                  </span>
                  <span className="text-[10px] sm:text-xs font-semibold tracking-[0.25em] text-muted-foreground">
                    {format(now, "a")}
                  </span>
                </div>

                {/* Tiny paper-plane orbit */}
                <div className="relative h-10 w-28 sm:h-12 sm:w-40 shrink-0">
                  <svg viewBox="0 0 200 60" className="w-full h-full" fill="none">
                    <path
                      d="M5,50 C50,5 110,5 140,35 S 195,20 195,10"
                      stroke="hsl(var(--foreground) / 0.25)"
                      strokeWidth="1.2"
                      strokeDasharray="2 5"
                      strokeLinecap="round"
                      className="path-draw"
                    />
                    <g className="plane-fly-banner">
                      <g transform="translate(-10,-8)">
                        <path d="M0 8 L20 0 L15 8 L20 16 Z" fill="hsl(var(--primary))" />
                        <path d="M0 8 L15 8" stroke="hsl(var(--background))" strokeWidth="1" />
                      </g>
                    </g>
                  </svg>
                </div>
              </div>

            </div>

            <style>{`
              .plane-fly-banner {
                offset-path: path("M5,50 C50,5 110,5 140,35 S 195,20 195,10");
                offset-rotate: auto;
                animation: planeFlyBanner 7s cubic-bezier(.65,.05,.36,1) infinite;
              }
              @keyframes planeFlyBanner {
                0% { offset-distance: 0%; opacity: 0; }
                10% { opacity: 1; }
                90% { opacity: 1; }
                100% { offset-distance: 100%; opacity: 0; }
              }
              @keyframes drift {
                0%,100% { transform: translate(0,0) scale(1); }
                50% { transform: translate(30px,-20px) scale(1.08); }
              }
              @keyframes drift-slow {
                0%,100% { transform: translate(0,0) scale(1); }
                50% { transform: translate(-25px,15px) scale(1.05); }
              }
              .animate-drift { animation: drift 14s ease-in-out infinite; }
              .animate-drift-slow { animation: drift-slow 20s ease-in-out infinite; }
              .path-draw { stroke-dasharray: 4 8; animation: dashflow 6s linear infinite; }
              @keyframes dashflow { to { stroke-dashoffset: -120; } }
              .underline-draw {
                stroke-dasharray: 320;
                stroke-dashoffset: 320;
                animation: underline 1.4s ease-out 0.3s forwards;
              }
              @keyframes underline { to { stroke-dashoffset: 0; } }
            `}</style>
          </div>
        );
      })()}


      {widgetsReady && <GoalsWidget />}

      {widgetsReady && <PendingReviewsWidget />}

      {widgetsReady && <OnboardingChecklist />}

      {/* Onboarding Cards for New Users */}
      {isNewUser && (
        <div>
          <h2 className="text-lg font-semibold font-display text-foreground mb-3">Quick Start</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                icon: UserCircle,
                title: "Complete Profile",
                desc: "Add your photo & details",
                color: "hsl(var(--primary))",
                action: () => navigate("/profile"),
              },
              {
                icon: LogIn,
                title: "Clock In",
                desc: "Mark your attendance",
                color: "hsl(var(--success))",
                action: handleClockIn,
              },
              {
                icon: Send,
                title: "Apply Leave",
                desc: "Request time off",
                color: "hsl(280 80% 65%)",
                action: () => navigate("/apply-leave"),
              },
              {
                icon: FileText,
                title: "View Leaves",
                desc: "Check your balances",
                color: "hsl(var(--warning))",
                action: () => navigate("/my-leaves"),
              },
            ].map((card) => (
              <button
                key={card.title}
                onClick={card.action}
                className="glow-card rounded-xl p-5 text-left transition-all hover:scale-[1.03] hover:-translate-y-1 group"
              >
                <div
                  className="h-10 w-10 rounded-lg flex items-center justify-center mb-3 transition-transform group-hover:scale-110"
                  style={{ backgroundColor: `${card.color}20`, color: card.color }}
                >
                  <card.icon className="h-5 w-5" />
                </div>
                <p className="text-sm font-semibold text-foreground">{card.title}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{card.desc}</p>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Left column: Focus + Leave Balances + Recent Requests */}
        <div className="md:col-span-2 space-y-6 order-2 md:order-1">
          {/* Focus — personal to-do (max 5) */}
          {widgetsReady && <FocusCard />}

          {/* Leave Balances */}
          <div>
            <h2 className="text-lg font-semibold font-display text-foreground mb-3">Leave Balances</h2>
            <div className="grid grid-cols-2 sm:grid-cols-2 gap-3 sm:gap-4">
              {leaveError ? (
                <DashboardSectionState loading={false} error onRetry={() => void fetchLeaveSummary()} />
              ) : leaveLoading ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="card-3d rounded-xl p-3 sm:p-4 space-y-2 sm:space-y-3">
                    <Skeleton className="h-3 w-20" />
                    <Skeleton className="h-7 w-16" />
                    <Skeleton className="h-1.5 w-full" />
                  </div>
                ))
              ) : leaveTypes.length === 0 ? (
                <p className="text-sm text-muted-foreground col-span-2">No leave types configured.</p>
              ) : (
                leaveTypes.filter((lt) => lt.name.toLowerCase() !== "unpaid").map((lt: any) => {
                  const used = leaveUsed[lt.id] || 0;
                  const adj = leaveAdjust[lt.id] || 0;
                  const allocated = cumulativeAllocation(lt, (profile as any)?.joined_at ?? null);
                  const max = Math.round((allocated + adj) * 100) / 100;
                  const remaining = Math.max(0, Math.round((max - used) * 100) / 100);
                  const color = lt.color || leaveColorMap[lt.name.toLowerCase().split(" ")[0]] || "#8B5CF6";
                  return (
                    <div key={lt.name} className="card-3d rounded-xl p-3 sm:p-4 space-y-2 sm:space-y-3">
                      <div className="flex items-center gap-1.5 sm:gap-2">
                        <div className="h-2 w-2 sm:h-2.5 sm:w-2.5 rounded-full shadow-lg" style={{ backgroundColor: color, boxShadow: `0 0 8px ${color}60` }} />
                        <span className="text-xs sm:text-sm font-medium text-foreground truncate">{lt.name}</span>
                      </div>
                      <div className="flex items-baseline gap-1">
                        <span
                          className="text-2xl sm:text-3xl font-bold font-display"
                          style={{
                            background: `linear-gradient(180deg, ${color} 0%, ${color}99 100%)`,
                            WebkitBackgroundClip: "text",
                            WebkitTextFillColor: "transparent",
                            backgroundClip: "text",
                            color: "transparent",
                            filter: `drop-shadow(0 2px 2px ${color}36)`,
                          }}
                        >
                          {remaining}
                        </span>
                        <span className="text-xs sm:text-sm text-muted-foreground">/ {max}</span>
                      </div>
                      <p className="text-[10px] sm:text-xs text-muted-foreground -mt-1">Days Available</p>

                      {/* 3D progress bar */}
                      <div className="relative h-2.5 sm:h-3 rounded-full inset-3d overflow-hidden">
                        <div
                          className="relative h-full rounded-full transition-all duration-700 ease-out"
                          style={{
                            width: `${max > 0 ? (remaining / max) * 100 : 0}%`,
                            background: `linear-gradient(180deg, ${color} 0%, ${color}cc 55%, ${color}99)`,
                            boxShadow: `0 1px 2px 0 ${color}66, 0 0 10px -2px ${color}55, inset 0 1px 0 0 hsl(0 0% 100% / 0.45), inset 0 -2px 3px -1px ${color}44`,
                          }}
                        >
                          <div className="absolute inset-x-0 top-0 h-1/2 rounded-full pointer-events-none bg-gradient-to-b from-white/40 to-transparent" />
                        </div>
                      </div>

                      {/* Balance badge */}
                      <div
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] sm:text-xs font-semibold"
                        style={{
                          color,
                          background: `${color}15`,
                          border: `1px solid ${color}25`,
                          boxShadow: `inset 0 1px 0 0 hsl(0 0% 100% / 0.25), 0 2px 4px -2px ${color}22`,
                        }}
                      >
                        <CalendarDays className="h-3 w-3" style={{ color }} />
                        {max > 0 ? Math.round((remaining / max) * 100) : 0}% Balance
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Recent Requests - last on mobile */}
          <div className="order-3 md:order-none">
            <h2 className="text-lg font-semibold font-display text-foreground mb-3">Recent Requests</h2>
            {leaveError ? (
                <DashboardSectionState loading={false} error onRetry={() => void fetchLeaveSummary()} />
              ) : leaveLoading ? (
              <div className="space-y-3">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="card-3d rounded-xl px-5 py-4 flex items-center justify-between">
                    <div className="space-y-2">
                      <Skeleton className="h-4 w-32" />
                      <Skeleton className="h-3 w-40" />
                    </div>
                    <Skeleton className="h-6 w-16 rounded-full" />
                  </div>
                ))}
              </div>
            ) : recentRequests.length === 0 ? (
              <p className="text-sm text-muted-foreground">No requests yet.</p>
            ) : (
              <div className="space-y-3">
                {recentRequests.slice(0, 4).map((req) => (
                  <div key={req.id} className="card-3d rounded-xl px-5 py-4 flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-foreground capitalize">
                        {leaveTypeLabel(req.leave_type)}
                        {req.is_half_day && (
                          <span className="ml-2 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-warning/15 text-warning border border-warning/30">
                            Half Day {req.half_day_period === "second_half" ? "(2nd)" : "(1st)"}
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {format(new Date(req.start_date), "MMM d")} – {format(new Date(req.end_date), "MMM d, yyyy")}
                      </p>
                    </div>
                    <span className={`text-xs font-semibold px-3 py-1 rounded-full capitalize ${statusColors[req.status]}`}>
                      {req.status === "approved" ? "Approved" : req.status === "rejected" ? "Rejected" : "Pending"}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right column */}
        <div className="space-y-6 order-1 md:order-2">
          {/* Attendance */}
          <div>
            {loading ? (
              <div className="card-3d-static rounded-xl p-5 space-y-4">
                <div className="flex items-center gap-3">
                  <Skeleton className="h-10 w-10 rounded-full" />
                  <div className="space-y-2 flex-1">
                    <Skeleton className="h-4 w-24" />
                    <Skeleton className="h-3 w-32" />
                  </div>
                </div>
                <Skeleton className="h-12 w-full rounded-xl" />
              </div>
            ) : (
            <div className={`card-3d-static rounded-xl p-5 space-y-4 transition-all duration-500 ${clockAnimating === "in" ? "ring-2 ring-success/60 shadow-[0_0_24px_hsl(var(--success)/0.3)]" : clockAnimating === "out" ? "ring-2 ring-destructive/60 shadow-[0_0_24px_hsl(var(--destructive)/0.3)]" : ""}`}>
              {/* Card header */}
              <div className="flex items-center gap-3">
                <div className={`h-10 w-10 rounded-full flex items-center justify-center transition-all duration-500 ${
                  isClockedIn
                    ? "bg-success/20 text-success"
                    : alreadyClockedOut
                      ? "bg-muted text-muted-foreground"
                      : "bg-primary/20 text-primary"
                }`}>
                  <Clock className="h-5 w-5" />
                </div>
                <div>
                  <span className="font-semibold font-display text-foreground">Attendance</span>
                  <p className="text-xs text-muted-foreground">
                    {isClockedIn ? `Since ${clockInTime}` : alreadyClockedOut ? "Done for today" : "Ready to start"}
                  </p>
                </div>
              </div>

              {clockInStatus && (isClockedIn || alreadyClockedOut) && (
                <div className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full ${clockInStatus.color} bg-muted/50`}>
                  <clockInStatus.icon className="h-3.5 w-3.5" />
                  {clockInStatus.label}
                </div>
              )}


              {isClockedIn ? (
                <Button
                  variant="destructive"
                  size="lg"
                  onClick={() => setConfirmClockOut(true)}
                  disabled={clockingOut}
                  className="w-full"
                >
                  <LogOut className="h-4 w-4" />
                  {clockingOut ? "Clocking out…" : "Clock Out"}
                </Button>

              ) : alreadyClockedOut ? (
                <div className="w-full h-12 rounded-2xl bg-muted/50 border border-border flex items-center justify-center gap-2 text-sm text-muted-foreground">
                  <CheckCircle className="h-4 w-4" /> Done for today
                </div>
              ) : (
                <Button
                  size="lg"
                  onClick={handleClockIn}
                  disabled={clockingIn}
                  className="w-full"
                >
                  {clockingIn ? <MapPin className="h-4 w-4 animate-pulse" /> : <LogIn className="h-4 w-4" />}
                  {clockingIn ? "Checking location..." : "Clock In"}
                </Button>
              )}
            </div>
            )}
          </div>


          {/* WFH balance */}
          {!loading && wfhAllowed > 0 && (
            <div className="card-3d-static rounded-xl p-5">
              <div className="flex items-center gap-3 mb-4">
                <div className="h-10 w-10 rounded-full bg-accent/20 text-accent flex items-center justify-center">
                  <Home className="h-5 w-5" />
                </div>
                <div>
                  <span className="font-semibold font-display text-foreground">Work From Home</span>
                  <p className="text-xs text-muted-foreground">Yearly balance · {new Date().getFullYear()}</p>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Allowed</p>
                  <p className="text-lg font-bold font-display text-foreground">{wfhAllowed}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Used</p>
                  <p className="text-lg font-bold font-display text-foreground">{wfhLoading || wfhError ? "—" : wfhUsed}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Balance</p>
                  <p className={`text-lg font-bold font-display ${(wfhAllowed - wfhUsed) < 0 ? "text-destructive" : (wfhAllowed - wfhUsed) === 0 ? "text-warning" : "text-success"}`}>
                    {wfhLoading || wfhError ? "—" : wfhAllowed - wfhUsed}
                  </p>
                </div>
              </div>
              {(wfhLoading || wfhError) && <DashboardSectionState loading={wfhLoading} error={wfhError} onRetry={() => void fetchWfhUsage()} />}
              {!wfhLoading && !wfhError && (wfhAllowed - wfhUsed) < 0 && (
                <p className="text-[11px] text-destructive mt-3 text-center">
                  Over WFH limit by {Math.abs(wfhAllowed - wfhUsed)} day(s)
                </p>
              )}
            </div>
          )}



          {/* Calendar */}
          <div className="card-3d-static rounded-xl p-3 sm:p-5">
            <div className="flex items-center justify-between mb-3 sm:mb-4">
              <h3 className="font-semibold font-display text-foreground text-sm sm:text-base">Calendar</h3>
              <span className="text-[10px] sm:text-xs text-primary font-medium">{format(calMonth, "MMMM yyyy")}</span>
            </div>
            <div className="flex items-center justify-between mb-2 sm:mb-3">
              <button onClick={() => setCalMonth(subMonths(calMonth, 1))} className="text-muted-foreground hover:text-foreground transition-colors p-1">
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="text-xs sm:text-sm font-medium text-foreground">{format(calMonth, "MMMM yyyy")}</span>
              <button onClick={() => setCalMonth(addMonths(calMonth, 1))} className="text-muted-foreground hover:text-foreground transition-colors p-1">
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-7 gap-1 sm:gap-1.5 text-center">
              {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
                <div key={i} className="text-[11px] sm:text-xs font-medium text-muted-foreground py-1 sm:py-1.5">{d}</div>
              ))}
              {calendarFailed && <DashboardSectionState loading={false} error onRetry={() => {
                if (leaveError) void fetchLeaveSummary();
                if (calError) void fetchCalendarData();
              }} />}
              {calendarLoading
                ? Array.from({ length: 35 }).map((_, i) => (
                    <Skeleton key={`s-${i}`} className="h-10 sm:h-12 w-full rounded-lg" />
                  ))
                : null}
              {!calendarLoading && !calendarFailed && Array.from({ length: startDay }).map((_, i) => (
                <div key={`e-${i}`} />
              ))}
              {!calendarLoading && !calendarFailed && days.map((day) => {
                const dateStr = format(day, "yyyy-MM-dd");
                const leaveDate = leaveDateMap[dateStr];
                const isToday = isSameDay(day, today);
                const dayName = format(day, "EEEE").toLowerCase();
                const isOffDay = offDaySet.has(dayName);

                const isHoliday = !!holidayDates[dateStr];
                const hasBirthday = !!birthdayDates[dateStr];
                const isPresent = attendanceDates.has(dateStr);
                const halfWorked = halfDayAttendance[dateStr]; // "first_half" | "second_half" | undefined
                const isPast = isBefore(day, today) && !isToday;
                const isHalfDayLeave = leaveDate?.isHalfDay;
                // Half day worked with NO half-day leave covering the other half → split present/absent
                const isHalfPresentSplit = !!halfWorked && !isPresent && (!leaveDate || !isHalfDayLeave);
                const isAbsent = isPast && !isPresent && !halfWorked && !isOffDay && !isHoliday && !leaveDate;

                let title = holidayDates[dateStr] || "";
                if (hasBirthday) title += (title ? " | " : "") + "Birthday: " + birthdayDates[dateStr].join(", ");
                if (isPresent) title += (title ? " | " : "") + "Present";
                if (isAbsent) title += (title ? " | " : "") + "Absent";
                if (isHalfPresentSplit) {
                  title += (title ? " | " : "") + `Half Day Present (${halfWorked === "second_half" ? "2nd Half" : "1st Half"}) · Other half Absent`;
                }
                if (leaveDate) {
                  title += (title ? " | " : "") + "Leave" + (isHalfDayLeave ? ` (Half Day - ${leaveDate.period === "second_half" ? "2nd Half" : "1st Half"})` : "");
                }

                // Compute split-background style for half-day cases
                let splitStyle: React.CSSProperties | undefined;
                if (leaveDate && !isToday && !isHalfDayLeave) {
                  splitStyle = { backgroundColor: leaveDate.color };
                } else if (leaveDate && !isToday && isHalfDayLeave) {
                  const workedColor = halfWorked || isPresent ? 'hsl(var(--success) / 0.25)' : 'transparent';
                  splitStyle = {
                    background: leaveDate.period === "second_half"
                      ? `linear-gradient(to right, ${workedColor} 0%, ${workedColor} 50%, ${leaveDate.color} 50%, ${leaveDate.color} 100%)`
                      : `linear-gradient(to right, ${leaveDate.color} 0%, ${leaveDate.color} 50%, ${workedColor} 50%, ${workedColor} 100%)`,
                    color: 'white',
                  };
                } else if (isHalfPresentSplit && !isToday) {
                  const present = 'hsl(var(--success) / 0.25)';
                  const absent = isPast ? 'hsl(var(--destructive) / 0.25)' : 'transparent';
                  splitStyle = {
                    background: halfWorked === "second_half"
                      ? `linear-gradient(to right, ${absent} 0%, ${absent} 50%, ${present} 50%, ${present} 100%)`
                      : `linear-gradient(to right, ${present} 0%, ${present} 50%, ${absent} 50%, ${absent} 100%)`,
                  };
                }

                const dayClasses = [
                  "relative text-xs sm:text-sm flex items-center justify-center h-10 sm:h-12 rounded-xl font-semibold cursor-default calendar-day-3d",
                  isToday && "calendar-day-3d-today",
                  !isToday && leaveDate && !isHalfDayLeave && "calendar-day-3d-leave",
                  !isToday && !leaveDate && isAbsent && "calendar-day-3d-absent",
                  !isToday && !leaveDate && !isAbsent && isPresent && "calendar-day-3d-present",
                  !isToday && !leaveDate && !isAbsent && !isPresent && isHoliday && "calendar-day-3d-holiday",
                  !isToday && !leaveDate && !isAbsent && !isPresent && !isHoliday && isOffDay && "calendar-day-3d-off",
                  !isToday && !leaveDate && !isAbsent && !isPresent && !isHoliday && !isOffDay && "text-foreground",
                ]
                  .filter(Boolean)
                  .join(" ");

                return (
                  <div
                    key={dateStr}
                    title={title || undefined}
                    className={dayClasses}
                    style={{
                      ...(splitStyle || {}),
                      ...((!isToday && leaveDate && !isHalfDayLeave)
                        ? { "--leave-color": leaveDate.color } as React.CSSProperties
                        : {}),
                    }}
                  >
                    <span className="relative z-10">{format(day, "d")}</span>
                    <div className="absolute -bottom-0.5 left-1/2 -translate-x-1/2 flex gap-[2px] z-10">
                      {isPresent && !isToday && !leaveDate && (
                        <span className="w-1 h-1 rounded-full bg-success calendar-day-3d-dot" />
                      )}
                      {isHalfPresentSplit && !isToday && (
                        <span className="w-1 h-1 rounded-full bg-warning calendar-day-3d-dot" />
                      )}
                      {isHalfDayLeave && !isToday && (
                        <span className="w-1 sm:w-1.5 h-1 sm:h-1.5 rounded-full border border-white calendar-day-3d-dot" style={{ backgroundColor: leaveDate?.color }} />
                      )}
                      {hasBirthday && (
                        <span className="w-1 h-1 rounded-full bg-pink-400 calendar-day-3d-dot" />
                      )}
                      {isHoliday && !isToday && (
                        <span className="w-1 h-1 rounded-full bg-warning calendar-day-3d-dot" />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            {/* Legend */}
            <div className="mt-3 sm:mt-4 flex justify-end">
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="ghost" size="sm" className="h-7 px-2 text-[11px] text-muted-foreground hover:text-foreground gap-1.5">
                    <Info className="h-3 w-3" /> Legend
                  </Button>
                </PopoverTrigger>
                <PopoverContent align="end" className="w-56 p-3">
                  <div className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs text-foreground">
                    <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full shrink-0 bg-success" />Present</span>
                    <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full shrink-0 bg-destructive" />Absent</span>
                    <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full shrink-0 bg-primary" />Leave</span>
                    <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full shrink-0" style={{ background: "linear-gradient(135deg, hsl(var(--primary)) 50%, transparent 50%)" }} />Half Day</span>
                    <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full shrink-0 bg-warning" />Holiday</span>
                    <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full shrink-0 bg-muted-foreground/40" />Off Day</span>
                    <span className="flex items-center gap-1.5 col-span-2"><span className="w-2 h-2 rounded-full shrink-0 bg-pink-400" />Birthday</span>
                  </div>
                </PopoverContent>
              </Popover>
            </div>

            {/* Holidays this month */}
            {monthHolidays.length > 0 && (
              <div className="mt-3 sm:mt-4 space-y-1.5 sm:space-y-2">
                <h4 className="text-[9px] sm:text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Holidays This Month</h4>
                {monthHolidays.map(([date, name]) => (
                  <div key={date} className="flex items-center justify-between rounded-lg border border-warning/20 bg-warning/5 px-2 sm:px-3 py-1.5 sm:py-2">
                    <span className="text-[10px] sm:text-xs font-medium text-warning">{name}</span>
                    <span className="text-[9px] sm:text-[10px] text-muted-foreground">{format(new Date(date + "T00:00:00"), "MMM d, EEE")}</span>
                  </div>
                ))}
              </div>
            )}

            {/* Birthdays this month */}
            {monthBirthdays.length > 0 && (
              <div className="mt-2 sm:mt-3 space-y-1.5 sm:space-y-2">
                <h4 className="text-[9px] sm:text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Birthdays This Month</h4>
                {monthBirthdays.map(([date, names]) => (
                  <div key={date} className="flex items-center justify-between rounded-lg border border-pink-400/20 bg-pink-400/5 px-2 sm:px-3 py-1.5 sm:py-2">
                    <span className="text-[10px] sm:text-xs font-medium text-pink-400">{(names as string[]).join(", ")}</span>
                    <span className="text-[9px] sm:text-[10px] text-muted-foreground">{format(new Date(date + "T00:00:00"), "MMM d, EEE")}</span>
                  </div>
                ))}
              </div>
            )}

          </div>
        </div>
      </div>

      <AlertDialog open={confirmClockOut} onOpenChange={setConfirmClockOut}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Clock out now?</AlertDialogTitle>
            <AlertDialogDescription>
              You won't be able to clock in again today. Make sure you're done for the day.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleClockOut}>Clock Out</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Suspense fallback={null}>
        {showEnergyPicker && (
          <EnergyPickerModal open={showEnergyPicker} onOpenChange={setShowEnergyPicker} />
        )}
      </Suspense>

    </div>
  );
}

import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { format, addDays, differenceInCalendarDays } from "date-fns";
import {
  Users,
  FileText,
  Clock,
  CalendarDays,
  Home,
  Plane,
  Cake,
  PartyPopper,
  TrendingUp,
  Palmtree,
} from "lucide-react";
import { getWorkTimeConfig, getHolidaysAll } from "@/lib/orgDataCache";
import { dashboardRequest } from "@/lib/dashboardRequest";
import { Button } from "@/components/ui/button";
import DashboardSectionState from "@/components/DashboardSectionState";
import { leaveTypeLabel } from "@/lib/leaveLabel";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

// Get today's date in IST as YYYY-MM-DD
function getISTToday() {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return fmt.format(new Date()); // YYYY-MM-DD
}

function dayKey(d: Date) {
  return format(d, "yyyy-MM-dd");
}

function istBounds(dateKey: string) {
  return {
    start: new Date(`${dateKey}T00:00:00+05:30`).toISOString(),
    end: new Date(`${dateKey}T23:59:59.999+05:30`).toISOString(),
  };
}

type Profile = { full_name: string | null; email: string | null; avatar_url?: string | null };

export default function HRDashboard() {
  const istToday = getISTToday();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const detailsRetry = useRef<() => void>(() => {});
  const [detailsLoading, setDetailsLoading] = useState(true);
  const [detailsError, setDetailsError] = useState(false);
  const [stats, setStats] = useState({
    members: 0,
    pending: 0,
    todayPresent: 0,
    onLeaveToday: 0,
    wfhToday: 0,
  });
  const [pendingRequests, setPendingRequests] = useState<any[]>([]);
  const [upcomingLeaves, setUpcomingLeaves] = useState<any[]>([]);
  const [upcomingWfh, setUpcomingWfh] = useState<any[]>([]);
  const [onLeaveToday, setOnLeaveToday] = useState<any[]>([]);
  const [trend, setTrend] = useState<{ key: string; label: string; present: number; working: boolean }[]>([]);
  const [celebrations, setCelebrations] = useState<any[]>([]);
  const [nextHolidays, setNextHolidays] = useState<any[]>([]);

  useEffect(() => {
    fetchStats();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchStats = async () => {
    setLoading(true);
    setLoadError(false);
    try {
    const bounds = istBounds(istToday);
    const trendStart = dayKey(addDays(new Date(`${istToday}T00:00:00+05:30`), -6));

    const [config, holidays] = await Promise.all([
      dashboardRequest(() => getWorkTimeConfig<{ off_days: number[] }>("off_days")),
      dashboardRequest(() => getHolidaysAll()),
    ]);
    const offDays: number[] = (config?.off_days as any) || [0, 6];
    const holidaySet = new Set((holidays || []).map((h: any) => h.date));
    const isWorkingDay = (key: string) => {
      const d = new Date(`${key}T00:00:00+05:30`);
      return !offDays.includes(d.getDay()) && !holidaySet.has(key);
    };

    const [membersRes, pendingRes, todayAttRes, upcomingWfhRes, leaveTodayRes] =
      await Promise.all([
        () => supabase.from("profiles").select("id", { count: "exact", head: true }).eq("is_active", true),
        () => supabase
          .from("leave_requests")
          .select("id, user_id, leave_type, start_date, end_date, reason, status, is_half_day, half_day_period, created_at")
          .eq("status", "pending")
          .order("created_at", { ascending: false })
          .limit(10),
        () => supabase.from("attendance").select("user_id, is_wfh").gte("clock_in", bounds.start).lte("clock_in", bounds.end),
        () => supabase
          .from("wfh_requests")
          .select("id, user_id, start_date, end_date, reason, created_at")
          .gte("end_date", istToday)
          .order("start_date", { ascending: true })
          .limit(10),
        () => supabase
          .from("leave_requests")
          .select("id, user_id, leave_type, is_half_day, half_day_period, start_date, end_date")
          .eq("status", "approved")
          .lte("start_date", istToday)
          .gte("end_date", istToday),
      ].map(request => dashboardRequest<{ data: any[] | null; count?: number | null; error: unknown }>(request)));

    const todayAtt = todayAttRes.data || [];
    const uniquePresent = new Set(todayAtt.map((r: any) => r.user_id));
    const wfhFromAttendance = new Set(todayAtt.filter((r: any) => r.is_wfh).map((r: any) => r.user_id));
    const wfhFromRequests = new Set(
      (upcomingWfhRes.data || [])
        .filter((w: any) => w.start_date <= istToday && w.end_date >= istToday)
        .map((w: any) => w.user_id),
    );
    const wfhToday = new Set([...wfhFromAttendance, ...wfhFromRequests]);

    const coreStats = {
      members: membersRes.count || 0,
      pending: (pendingRes.data || []).length,
      todayPresent: uniquePresent.size,
      onLeaveToday: isWorkingDay(istToday) ? (leaveTodayRes.data || []).length : 0,
      wfhToday: wfhToday.size,
    };
    setStats(coreStats);
    setLoading(false);
    void fetchDetails({ config, holidays, pendingRes, upcomingWfhRes, leaveTodayRes, coreStats });
    } catch { setLoadError(true); }
    finally { setLoading(false); }
  };

  const fetchDetails = async ({ config, holidays, pendingRes, upcomingWfhRes, leaveTodayRes, coreStats }: any) => {
    detailsRetry.current = () => { void fetchDetails({ config, holidays, pendingRes, upcomingWfhRes, leaveTodayRes, coreStats }); };
    setDetailsLoading(true);
    setDetailsError(false);
    try {
    const bounds = istBounds(istToday);
    const trendStart = dayKey(addDays(new Date(`${istToday}T00:00:00+05:30`), -6));
    const offDays = config?.off_days || [0, 6];
    const holidaySet = new Set((holidays || []).map((h: any) => h.date));
    const isWorkingDay = (key: string) => !offDays.includes(new Date(`${key}T00:00:00+05:30`).getDay()) && !holidaySet.has(key);
    const [upcomingRes, trendAttRes, profilesRes] = await Promise.all([
        () => supabase
          .from("leave_requests")
          .select("id, user_id, leave_type, start_date, end_date, reason, status, is_half_day, half_day_period, created_at")
          .eq("status", "approved")
          .gte("end_date", istToday)
          .order("start_date", { ascending: true })
          .limit(10),
        () => supabase
          .from("attendance")
          .select("user_id, clock_in")
          .gte("clock_in", istBounds(trendStart).start)
          .lte("clock_in", bounds.end),
        () => supabase
          .from("profiles")
          .select("id, full_name, email, avatar_url, date_of_birth, joined_at")
          .eq("is_active", true),
    ].map(request => dashboardRequest<{ data: any[] | null; error: unknown }>(request)));
    // Profiles map
    const allProfiles = profilesRes.data || [];
    const profileMap: Record<string, Profile> = Object.fromEntries(
      allProfiles.map((p: any) => [p.id, { full_name: p.full_name, email: p.email, avatar_url: p.avatar_url }]),
    );
    const missingIds = Array.from(
      new Set(
        [
          ...(pendingRes.data || []).map((r: any) => r.user_id),
          ...(upcomingRes.data || []).map((r: any) => r.user_id),
          ...(upcomingWfhRes.data || []).map((r: any) => r.user_id),
          ...(leaveTodayRes.data || []).map((r: any) => r.user_id),
        ].filter((id) => !profileMap[id]),
      ),
    );
    if (missingIds.length) {
      const { data: extra } = await dashboardRequest(() => supabase
        .from("profiles")
        .select("id, full_name, email, avatar_url")
        .in("id", missingIds));
      (extra || []).forEach((p: any) => {
        profileMap[p.id] = { full_name: p.full_name, email: p.email, avatar_url: p.avatar_url };
      });
    }

    const attachProfile = (r: any) => ({ ...r, profiles: profileMap[r.user_id] || null });
    const pendingWithProfiles = (pendingRes.data || []).map(attachProfile);
    const upcomingWithProfiles = (upcomingRes.data || []).map(attachProfile);
    const upcomingWfhWithProfiles = (upcomingWfhRes.data || []).map(attachProfile);
    const leaveTodayList = isWorkingDay(istToday) ? (leaveTodayRes.data || []).map(attachProfile) : [];

    // 7-day presence trend
    const trendRows = trendAttRes.data || [];
    const perDay: Record<string, Set<string>> = {};
    trendRows.forEach((r: any) => {
      const key = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Kolkata",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date(r.clock_in));
      (perDay[key] ||= new Set()).add(r.user_id);
    });
    const trendData = Array.from({ length: 7 }).map((_, i) => {
      const d = addDays(new Date(`${istToday}T00:00:00+05:30`), -6 + i);
      const key = dayKey(d);
      return {
        key,
        label: format(d, "EEE"),
        present: perDay[key]?.size ?? 0,
        working: isWorkingDay(key),
      };
    });

    // Birthdays + work anniversaries in the next 30 days
    const todayDate = new Date(`${istToday}T00:00:00+05:30`);
    const nextOccurrence = (iso: string) => {
      const src = new Date(`${iso}T00:00:00+05:30`);
      let next = new Date(todayDate.getFullYear(), src.getMonth(), src.getDate());
      if (differenceInCalendarDays(next, todayDate) < 0) {
        next = new Date(todayDate.getFullYear() + 1, src.getMonth(), src.getDate());
      }
      return next;
    };
    const celebs: any[] = [];
    allProfiles.forEach((p: any) => {
      if (p.date_of_birth) {
        const next = nextOccurrence(p.date_of_birth);
        const days = differenceInCalendarDays(next, todayDate);
        if (days <= 30) celebs.push({ id: `b-${p.id}`, type: "birthday", name: p.full_name || p.email, date: next, days });
      }
      if (p.joined_at) {
        const next = nextOccurrence(p.joined_at);
        const days = differenceInCalendarDays(next, todayDate);
        const years = next.getFullYear() - new Date(`${p.joined_at}T00:00:00+05:30`).getFullYear();
        if (days <= 30 && years > 0)
          celebs.push({ id: `a-${p.id}`, type: "anniversary", name: p.full_name || p.email, date: next, days, years });
      }
    });
    celebs.sort((a, b) => a.days - b.days);

    setPendingRequests(pendingWithProfiles);
    setUpcomingLeaves(upcomingWithProfiles);
    setUpcomingWfh(upcomingWfhWithProfiles);
    setOnLeaveToday(leaveTodayList);
    setTrend(trendData);
    setCelebrations(celebs.slice(0, 6));
    setNextHolidays((holidays || []).filter((h: any) => h.date >= istToday).slice(0, 4));
    } catch { setDetailsError(true); }
    finally { setDetailsLoading(false); }
  };

  const attendanceRate = useMemo(() => {
    const expected = Math.max(stats.members - stats.onLeaveToday, 0);
    if (!expected) return 0;
    return Math.min(Math.round((stats.todayPresent / expected) * 100), 100);
  }, [stats]);

  const maxTrend = useMemo(() => Math.max(1, ...trend.map((t) => t.present)), [trend]);

  if (loadError || loading) return (
    <div className="flex min-h-64 flex-col items-center justify-center gap-4 text-center" role="status">
      <h1 className="font-display text-xl text-foreground">{loading ? "Loading dashboard…" : "Dashboard temporarily unavailable"}</h1>
      {!loading && <>
        <p className="text-sm text-muted-foreground">Your records have not been changed. Please try again shortly.</p>
        <Button onClick={() => void fetchStats()}>Try again</Button>
      </>}
    </div>
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-display font-bold text-foreground">HR Dashboard</h1>
        <p className="text-sm text-muted-foreground mt-1">
          {format(new Date(`${istToday}T00:00:00+05:30`), "EEEE, d MMM yyyy")} · today at a glance
        </p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
        <StatCard icon={Users} label="Active Members" value={stats.members} />
        <StatCard icon={Clock} label="Present Today" value={stats.todayPresent} tone="success" />
        <StatCard icon={Plane} label="On Leave Today" value={stats.onLeaveToday} tone="primary" />
        <StatCard icon={Home} label="WFH Today" value={stats.wfhToday} tone="primary" />
        <StatCard icon={FileText} label="Pending Requests" value={stats.pending} tone="warning" />
      </div>

      <DashboardSectionState loading={detailsLoading} error={detailsError} onRetry={() => detailsRetry.current()} />
      {!detailsLoading && !detailsError && <>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Attendance pulse */}
        <div className="glow-card rounded-xl p-6 lg:col-span-2">
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-primary" />
              <h3 className="text-sm font-semibold text-foreground">Attendance Pulse · last 7 days</h3>
            </div>
            <span className="text-xs text-muted-foreground">
              Today <span className="font-semibold text-foreground">{attendanceRate}%</span> of expected
            </span>
          </div>
          <div className="h-44 w-full">
            <ResponsiveContainer>
              <AreaChart data={trend} margin={{ top: 12, right: 8, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="pulseFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity={0.45} />
                    <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeDasharray="3 3" />
                <XAxis
                  dataKey="label"
                  tickLine={false}
                  axisLine={false}
                  fontSize={11}
                  stroke="hsl(var(--muted-foreground))"
                />
                <YAxis
                  allowDecimals={false}
                  domain={[0, Math.max(1, maxTrend)]}
                  tickLine={false}
                  axisLine={false}
                  fontSize={11}
                  width={32}
                  stroke="hsl(var(--muted-foreground))"
                />
                <Tooltip
                  cursor={{ stroke: "hsl(var(--primary))", strokeDasharray: "3 3" }}
                  content={({ active, payload, label }: any) => {
                    if (!active || !payload?.length) return null;
                    const d = payload[0].payload;
                    return (
                      <div className="rounded-xl border border-border bg-card p-3 shadow-lg">
                        <p className="text-sm font-semibold text-foreground">{label}</p>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {d.present} present{d.working ? "" : " · non-working day"}
                        </p>
                      </div>
                    );
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="present"
                  stroke="hsl(var(--primary))"
                  strokeWidth={2.5}
                  fill="url(#pulseFill)"
                  dot={{ r: 3, fill: "hsl(var(--primary))", strokeWidth: 0 }}
                  activeDot={{ r: 5 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-4 h-2 rounded-full bg-muted/50 overflow-hidden">
            <div className="h-full rounded-full bg-success/70 transition-all" style={{ width: `${attendanceRate}%` }} />
          </div>
        </div>

        {/* Out today */}
        <div className="glow-card rounded-xl p-6">
          <div className="flex items-center gap-2 mb-4">
            <Plane className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-semibold text-foreground">Out Today</h3>
          </div>
          {onLeaveToday.length === 0 ? (
            <p className="text-sm text-muted-foreground">Full house — nobody is on leave today.</p>
          ) : (
            <div className="space-y-3">
              {onLeaveToday.map((l: any) => (
                <div key={l.id} className="flex items-center gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/20 text-primary text-xs font-medium">
                    {(l.profiles?.full_name || "?").charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground truncate">
                      {l.profiles?.full_name || l.profiles?.email}
                    </p>
                    <p className="text-xs text-muted-foreground truncate">
                      {leaveTypeLabel(l.leave_type)}
                      {l.is_half_day ? ` · ${l.half_day_period === "second_half" ? "2nd half" : "1st half"}` : ""}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Celebrations */}
        <div className="glow-card rounded-xl p-6">
          <div className="flex items-center gap-2 mb-4">
            <PartyPopper className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-semibold text-foreground">Celebrations · next 30 days</h3>
          </div>
          {celebrations.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nothing coming up this month</p>
          ) : (
            <div className="space-y-3">
              {celebrations.map((c) => (
                <div key={c.id} className="flex items-center justify-between gap-3 rounded-lg bg-muted/50 px-4 py-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {c.type === "birthday" ? (
                      <Cake className="h-4 w-4 shrink-0 text-warning" />
                    ) : (
                      <PartyPopper className="h-4 w-4 shrink-0 text-success" />
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">{c.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {c.type === "birthday" ? "Birthday" : `${c.years} year${c.years > 1 ? "s" : ""} at the company`}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 text-[10px] font-medium px-2 py-0.5 rounded-full bg-primary/10 text-primary">
                    {c.days === 0 ? "Today" : c.days === 1 ? "Tomorrow" : format(c.date, "MMM dd")}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Upcoming holidays */}
        <div className="glow-card rounded-xl p-6">
          <div className="flex items-center gap-2 mb-4">
            <Palmtree className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-semibold text-foreground">Upcoming Holidays</h3>
          </div>
          {nextHolidays.length === 0 ? (
            <p className="text-sm text-muted-foreground">No holidays scheduled</p>
          ) : (
            <div className="space-y-3">
              {nextHolidays.map((h: any) => (
                <div key={h.id} className="flex items-center justify-between gap-3 rounded-lg bg-muted/50 px-4 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground truncate">{h.name}</p>
                    <p className="text-xs text-muted-foreground capitalize">{h.type}</p>
                  </div>
                  <span className="shrink-0 text-xs font-medium text-foreground">
                    {format(new Date(`${h.date}T00:00:00+05:30`), "EEE, MMM dd")}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Pending Requests */}
      <div className="glow-card rounded-xl p-6">
        <h3 className="text-sm font-semibold text-foreground mb-4">Pending Leave Requests</h3>
        {pendingRequests.length === 0 ? (
          <p className="text-sm text-muted-foreground">No pending requests</p>
        ) : (
          <div className="space-y-3">
            {pendingRequests.map((req: any) => (
              <div key={req.id} className="flex items-center justify-between gap-3 rounded-lg bg-muted/50 px-4 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">
                    {req.profiles?.full_name || req.profiles?.email || "Unknown"}
                  </p>
                  <p className="text-xs text-muted-foreground truncate">
                    {leaveTypeLabel(req.leave_type)} · {format(new Date(req.start_date), "MMM dd")} –{" "}
                    {format(new Date(req.end_date), "MMM dd")}
                  </p>
                </div>
                <span className="shrink-0 text-xs font-medium px-2 py-1 rounded-full bg-warning/10 text-warning">
                  Pending
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Upcoming Leaves */}
      <div className="glow-card rounded-xl p-6">
        <div className="flex items-center gap-2 mb-4">
          <CalendarDays className="h-4 w-4 text-primary" />
          <h3 className="text-sm font-semibold text-foreground">Upcoming Leaves</h3>
        </div>
        {upcomingLeaves.length === 0 ? (
          <p className="text-sm text-muted-foreground">No upcoming approved leaves</p>
        ) : (
          <div className="space-y-3">
            {upcomingLeaves.map((l: any) => {
              const isOngoing = l.start_date <= istToday && l.end_date >= istToday;
              return (
                <div key={l.id} className="flex items-center justify-between gap-3 rounded-lg bg-muted/50 px-4 py-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/20 text-primary text-xs font-medium">
                      {(l.profiles?.full_name || "?").charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">
                        {l.profiles?.full_name || l.profiles?.email}
                      </p>
                      <p className="text-xs text-muted-foreground truncate">
                        {leaveTypeLabel(l.leave_type)} · {format(new Date(l.start_date), "MMM dd")} –{" "}
                        {format(new Date(l.end_date), "MMM dd")}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 text-[10px] font-medium px-2 py-0.5 rounded-full ${
                      isOngoing ? "bg-warning/10 text-warning" : "bg-success/10 text-success"
                    }`}
                  >
                    {isOngoing ? "On Leave" : "Upcoming"}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Upcoming WFH */}
      <div className="glow-card rounded-xl p-6">
        <div className="flex items-center gap-2 mb-4">
          <Home className="h-4 w-4 text-primary" />
          <h3 className="text-sm font-semibold text-foreground">Upcoming WFH Requests</h3>
        </div>
        {upcomingWfh.length === 0 ? (
          <p className="text-sm text-muted-foreground">No upcoming WFH requests</p>
        ) : (
          <div className="space-y-3">
            {upcomingWfh.map((w: any) => {
              const isOngoing = w.start_date <= istToday && w.end_date >= istToday;
              const range =
                w.start_date === w.end_date
                  ? format(new Date(w.start_date), "MMM dd")
                  : `${format(new Date(w.start_date), "MMM dd")} – ${format(new Date(w.end_date), "MMM dd")}`;
              return (
                <div key={w.id} className="flex items-center justify-between gap-3 rounded-lg bg-muted/50 px-4 py-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/20 text-primary text-xs font-medium">
                      {(w.profiles?.full_name || "?").charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">
                        {w.profiles?.full_name || w.profiles?.email}
                      </p>
                      <p className="text-xs text-muted-foreground truncate">
                        {range}
                        {w.reason ? ` · ${w.reason}` : ""}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 text-[10px] font-medium px-2 py-0.5 rounded-full ${
                      isOngoing ? "bg-warning/10 text-warning" : "bg-primary/10 text-primary"
                    }`}
                  >
                    {isOngoing ? "WFH Today" : "Upcoming"}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
      </>}
    </div>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  tone,
}: {
  icon: any;
  label: string;
  value: number;
  tone?: "success" | "warning" | "primary";
}) {
  const toneClass =
    tone === "warning" ? "text-warning" : tone === "success" ? "text-success" : tone === "primary" ? "text-primary" : "text-foreground";
  return (
    <div className="card-3d rounded-xl p-4 sm:p-5">
      <div className="flex items-center justify-between mb-3">
        <p className="text-[10px] font-medium uppercase tracking-widest text-muted-foreground">{label}</p>
        <Icon className={`h-4 w-4 ${tone ? toneClass : "text-muted-foreground"}`} />
      </div>
      <p className={`text-2xl font-bold font-display ${toneClass}`}>{value}</p>
    </div>
  );
}

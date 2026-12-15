import { useState, useEffect, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  format,
  parseISO,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  addDays,
  addMonths,
  isSameMonth,
  isSameDay,
  isWithinInterval,
  differenceInCalendarDays,
} from "date-fns";
import { Send, Lock, ChevronLeft, ChevronRight, Users, CheckCircle2, CalendarDays } from "lucide-react";
import { getActiveLeaveTypes, getWorkTimeConfig, getHolidaysAll } from "@/lib/orgDataCache";
import { cumulativeAllocation, countLeaveDays, clipLeaveToYear, offDayIndexSet } from "@/lib/leaveAllocation";
import LeaveTicket from "@/components/LeaveTicket";
import { invalidateLeaveSummary } from "@/lib/dashboardData";


const QUICK_REASONS = [
  { emoji: "🤒", label: "Not feeling well", types: ["sick"] },
  { emoji: "✈️", label: "Travel", types: ["annual", "earned", "personal"] },
  { emoji: "🏠", label: "Family", types: ["personal", "annual"] },
  { emoji: "📋", label: "Personal work", types: ["personal", "annual"] },
  { emoji: "🎉", label: "Occasion", types: ["festive", "annual", "personal"] },
  { emoji: "💍", label: "Wedding", types: ["marriage", "annual"] },
];

export default function ApplyLeave() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [leaveTypes, setLeaveTypes] = useState<any[]>([]);
  const [usedByType, setUsedByType] = useState<Record<string, number>>({});
  const [adjustByTypeId, setAdjustByTypeId] = useState<Record<string, number>>({});
  const [joinedAt, setJoinedAt] = useState<string | null>(null);
  const [myProfile, setMyProfile] = useState<{ full_name: string | null; avatar_url: string | null }>({ full_name: null, avatar_url: null });

  const [leaveType, setLeaveType] = useState<string>("");
  const [startDate, setStartDate] = useState<Date>();
  const [endDate, setEndDate] = useState<Date>();
  const [reason, setReason] = useState("");
  const [isHalfDay, setIsHalfDay] = useState(false);
  const [halfDayPeriod, setHalfDayPeriod] = useState<"first_half" | "second_half">("first_half");
  const [loading, setLoading] = useState(false);
  const [previewMonth, setPreviewMonth] = useState<Date>(new Date());

  const [teammateLeaves, setTeammateLeaves] = useState<any[]>([]);
  const [holidays, setHolidays] = useState<Record<string, string>>({});
  const [offDays, setOffDays] = useState<string[]>(["saturday", "sunday"]);
  const [profileNames, setProfileNames] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!user) return;
    const year = new Date().getFullYear();
    Promise.all([
      getActiveLeaveTypes(),
      (supabase as any).from("leave_requests").select("leave_type, start_date, end_date, is_half_day, status")
        .eq("user_id", user.id).eq("status", "approved")
        .lte("start_date", `${year}-12-31`).gte("end_date", `${year}-01-01`),
      (supabase as any).from("leave_balance_adjustments").select("leave_type_id, days").eq("user_id", user.id).eq("year", year),
      getWorkTimeConfig("off_days"),
      (supabase as any).from("profiles").select("joined_at, full_name, avatar_url").eq("id", user.id).maybeSingle(),
      getHolidaysAll(),
    ]).then(([typesRes, reqRes, adjRes, wtcRes, profRes, holiRes]: any) => {
      const types = typesRes || [];
      setLeaveTypes(types);
      setJoinedAt(profRes?.data?.joined_at ?? null);
      setMyProfile({ full_name: profRes?.data?.full_name ?? null, avatar_url: profRes?.data?.avatar_url ?? null });

      const jAt = profRes?.data?.joined_at ?? null;
      const typeIdByName: Record<string, string> = {};
      types.forEach((t: any) => { typeIdByName[(t.name || "").toLowerCase()] = t.id; });

      const offSet = offDayIndexSet(wtcRes?.off_days);
      const holidaySet = new Set<string>((holiRes || []).map((h: any) => String(h.date).slice(0, 10)));

      const used: Record<string, number> = {};
      (reqRes.data || []).forEach((raw: any) => {
        const r = clipLeaveToYear(raw, year);
        const days = countLeaveDays(r.start_date, r.end_date, !!r.is_half_day, offSet, holidaySet);
        const typeName = (r.leave_type || "").toLowerCase();
        const typeId = typeIdByName[typeName];
        const typeConfig = types.find((t: any) => (t.name || "").toLowerCase() === typeName);
        if (!typeId || typeConfig?.is_paid === false) return;
        used[typeId] = (used[typeId] || 0) + days;
      });
      setUsedByType(used);

      const adj: Record<string, number> = {};
      (adjRes.data || []).forEach((a: any) => {
        adj[a.leave_type_id] = (adj[a.leave_type_id] || 0) + Number(a.days || 0);
      });
      setAdjustByTypeId(adj);

      if (wtcRes?.off_days) setOffDays(wtcRes.off_days);

      // Auto-select first available type with balance
      const firstAvailable = types.find((t: any) => {
        const allocated = cumulativeAllocation(t, jAt);
        const bal = Math.max(0, allocated + (adj[t.id] || 0) - (used[t.id] || 0));
        return bal > 0 || !t.max_days;
      });
      if (firstAvailable) setLeaveType((firstAvailable.name || "").toLowerCase());
    });
  }, [user]);

  // Fetch teammates leaves & holidays for preview month
  useEffect(() => {
    const start = startOfMonth(previewMonth);
    const end = endOfMonth(previewMonth);
    Promise.all([
      (supabase as any).from("leave_requests").select("user_id, start_date, end_date, leave_type, status")
        .eq("status", "approved")
        .lte("start_date", format(end, "yyyy-MM-dd"))
        .gte("end_date", format(start, "yyyy-MM-dd")),
      getHolidaysAll(),
      (supabase as any).from("profiles").select("id, full_name").eq("is_active", true),
    ]).then(([lRes, hRes, pRes]: any) => {
      setTeammateLeaves((lRes.data || []).filter((l: any) => l.user_id !== user?.id));
      const hm: Record<string, string> = {};
      (hRes || []).forEach((h: any) => { hm[String(h.date).slice(0, 10)] = h.name; });
      setHolidays(hm);
      const pm: Record<string, string> = {};
      (pRes.data || []).forEach((p: any) => { pm[p.id] = p.full_name || "Teammate"; });
      setProfileNames(pm);
    });
  }, [previewMonth, user]);

  const allocatedFor = (t: any) => cumulativeAllocation(t, joinedAt);
  const balanceFor = (t: any) => Math.max(0, allocatedFor(t) + (adjustByTypeId[t.id] || 0) - (usedByType[t.id] || 0));

  const selectedType = leaveTypes.find((t) => (t.name || "").toLowerCase() === leaveType);

  // Working days calculation (excludes weekends & holidays)
  const offDayIndices = useMemo(() => {
    const map: Record<string, number> = { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 };
    return new Set(offDays.map((d) => map[d.toLowerCase()]));
  }, [offDays]);

  const workingDays = useMemo(() => {
    if (!startDate) return 0;
    if (isHalfDay) return 0.5;
    if (!endDate || endDate < startDate) return 0;
    return countLeaveDays(startDate, endDate, false, offDayIndices, new Set(Object.keys(holidays)));
  }, [startDate, endDate, isHalfDay, offDayIndices, holidays]);

  const remainingAfter = selectedType && selectedType.is_paid !== false ? balanceFor(selectedType) - workingDays : null;

  // Teammates on leave during selected range
  const overlappingTeammates = useMemo(() => {
    if (!startDate) return [];
    const e = isHalfDay ? startDate : (endDate || startDate);
    const names = new Set<string>();
    teammateLeaves.forEach((l) => {
      const ls = parseISO(l.start_date);
      const le = parseISO(l.end_date);
      if (ls <= e && le >= startDate) {
        names.add(profileNames[l.user_id] || "Teammate");
      }
    });
    return Array.from(names);
  }, [startDate, endDate, isHalfDay, teammateLeaves, profileNames]);

  // Calendar grid
  const calendarDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(previewMonth));
    const end = endOfWeek(endOfMonth(previewMonth));
    const days: Date[] = [];
    let d = start;
    while (d <= end) { days.push(d); d = addDays(d, 1); }
    return days;
  }, [previewMonth]);

  const teammateDateMap = useMemo(() => {
    const map: Record<string, string[]> = {};
    teammateLeaves.forEach((l) => {
      const ls = parseISO(l.start_date);
      const le = parseISO(l.end_date);
      let d = ls;
      while (d <= le) {
        const key = format(d, "yyyy-MM-dd");
        if (!map[key]) map[key] = [];
        map[key].push(profileNames[l.user_id] || "Teammate");
        d = addDays(d, 1);
      }
    });
    return map;
  }, [teammateLeaves, profileNames]);

  const typeColorByName = useMemo(() => {
    const map: Record<string, string> = {};
    leaveTypes.forEach((t) => { map[(t.name || "").toLowerCase()] = t.color || "#8B5CF6"; });
    return map;
  }, [leaveTypes]);

  const teammateColorMap = useMemo(() => {
    const map: Record<string, string> = {};
    teammateLeaves.forEach((l) => {
      const ls = parseISO(l.start_date);
      const le = parseISO(l.end_date);
      const color = typeColorByName[(l.leave_type || "").toLowerCase()] || "#8B5CF6";
      let d = ls;
      while (d <= le) {
        const key = format(d, "yyyy-MM-dd");
        if (!map[key]) map[key] = color;
        d = addDays(d, 1);
      }
    });
    return map;
  }, [teammateLeaves, typeColorByName]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!leaveType) {
      toast({ title: "Pick a leave type", variant: "destructive" });
      return;
    }
    if (!startDate) {
      toast({ title: "Please select a date", variant: "destructive" });
      return;
    }
    if (!isHalfDay && (!endDate || endDate < startDate)) {
      toast({ title: "End date must be after start date", variant: "destructive" });
      return;
    }
    if (selectedType && selectedType.is_paid !== false && remainingAfter !== null && remainingAfter < 0) {
      toast({ title: "Insufficient balance", description: `You only have ${balanceFor(selectedType)} day(s) left.`, variant: "destructive" });
      return;
    }
    setLoading(true);
    const { error } = await (supabase as any).from("leave_requests").insert({
      user_id: user!.id,
      leave_type: leaveType as any,
      start_date: format(startDate, "yyyy-MM-dd"),
      end_date: format(isHalfDay ? startDate : (endDate || startDate), "yyyy-MM-dd"),
      reason: reason || null,
      is_half_day: isHalfDay,
      half_day_period: isHalfDay ? halfDayPeriod : null,
    });
    setLoading(false);
    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
      return;
    }
    invalidateLeaveSummary(user!.id);
    const summaryText = `${workingDays} ${isHalfDay ? "half day" : `working day${workingDays === 1 ? "" : "s"}`} · ${format(startDate, "MMM d")}${
      !isHalfDay && endDate && !isSameDay(startDate, endDate) ? ` to ${format(endDate, "MMM d")}` : ""
    }`;
    toast({ title: "Leave request sent", description: summaryText });
    setStartDate(undefined);
    setEndDate(undefined);
    setReason("");
    setIsHalfDay(false);
    setHalfDayPeriod("first_half");
  };

  const isRangeDay = (d: Date) => {
    if (!startDate) return false;
    const e = isHalfDay ? startDate : (endDate || startDate);
    return isWithinInterval(d, { start: startDate < e ? startDate : e, end: startDate < e ? e : startDate });
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-12">
      <div className="space-y-1.5">
        <div className="inline-flex items-center gap-1.5 text-xs font-medium text-primary bg-primary/10 px-3 py-1 rounded-full">
          <CalendarDays className="h-3.5 w-3.5" /> Time Off Planner
        </div>
        <h1 className="text-2xl sm:text-3xl font-display font-bold text-foreground">Plan your next time off</h1>
        <p className="text-sm text-muted-foreground">Submit leave requests, check your current balances, and view teammate availability in real-time.</p>
      </div>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* LEFT — controls */}
        <div className="lg:col-span-3 space-y-6">
          {/* Leave Type cards */}
          <section className="glow-card rounded-2xl p-4 sm:p-5 space-y-3">
            <SectionLabel>Leave type</SectionLabel>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {(leaveTypes.length ? leaveTypes : []).map((t: any) => {
                const name = (t.name || "").toLowerCase();
                const bal = balanceFor(t);
                const locked = t.is_paid !== false && (t.max_days || 0) > 0 && bal <= 0;
                const max = allocatedFor(t) + (adjustByTypeId[t.id] || 0);
                const pct = max > 0 ? (bal / max) * 100 : 100;
                const active = leaveType === name;
                return (
                  <button
                    key={t.id}
                    type="button"
                    disabled={locked}
                    onClick={() => !locked && setLeaveType(name)}
                    className={cn(
                      "relative rounded-xl p-3 text-left overflow-hidden group tile-3d",
                      active && "tile-3d-active",
                      locked && "opacity-50 cursor-not-allowed grayscale"
                    )}
                  >
                    {/* glossy top highlight */}
                    <span className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/10 to-transparent" />
                    <div className="flex items-start justify-between">
                      <div className="w-2 h-2 rounded-full mt-1" style={{ backgroundColor: t.color }} />
                      {locked && <Lock className="h-3 w-3 text-muted-foreground" />}
                      {active && !locked && <CheckCircle2 className="h-3.5 w-3.5 text-primary" />}
                    </div>
                    <div className="mt-2 text-sm font-semibold text-foreground capitalize leading-tight">
                      {t.name}
                    </div>
                    {t.is_paid === false ? (
                      <div className="mt-1 text-[11px] text-warning">Unpaid · no balance needed</div>
                    ) : max > 0 ? (
                      <>
                        <div className="mt-1 text-[11px] text-muted-foreground">
                          <span className="font-medium text-foreground">{bal}</span>/{max} left
                        </div>
                        <div className="mt-2 h-1.5 rounded-full inset-3d overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all shadow-[inset_0_1px_0_0_rgba(255,255,255,0.35)]"
                            style={{ width: `${pct}%`, backgroundColor: t.color }}
                          />
                        </div>
                      </>
                    ) : (
                      <div className="mt-1 text-[11px] text-muted-foreground">Unpaid / unlimited</div>
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Duration */}
          <section className="glow-card rounded-2xl p-4 sm:p-5 space-y-3">
            <SectionLabel>Duration</SectionLabel>
            <div className="grid grid-cols-3 gap-2">
              {[
                { key: "full", label: "Full Day", icon: "☀️" },
                { key: "first", label: "First Half", icon: "🌅" },
                { key: "second", label: "Second Half", icon: "🌇" },
              ].map((opt) => {
                const active =
                  (opt.key === "full" && !isHalfDay) ||
                  (opt.key === "first" && isHalfDay && halfDayPeriod === "first_half") ||
                  (opt.key === "second" && isHalfDay && halfDayPeriod === "second_half");
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => {
                      if (opt.key === "full") setIsHalfDay(false);
                      else {
                        setIsHalfDay(true);
                        setHalfDayPeriod(opt.key === "first" ? "first_half" : "second_half");
                        setEndDate(startDate);
                      }
                    }}
                    className={cn(
                      "relative overflow-hidden rounded-xl py-3 px-2 text-xs sm:text-sm font-medium flex flex-col items-center gap-1 tile-3d",
                      active ? "tile-3d-active text-primary" : "text-muted-foreground"
                    )}
                  >
                    <span className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/10 to-transparent" />
                    <span className="text-lg">{opt.icon}</span>
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Date Range */}
          <section className="glow-card rounded-2xl p-4 sm:p-5 space-y-3">
            <SectionLabel>Date range</SectionLabel>
            <div className={cn("grid gap-3", isHalfDay ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-2")}>
              <NativeDateInput
                label={isHalfDay ? "Date" : "Start"}
                value={startDate}
                onChange={(d) => {
                  setStartDate(d);
                  if (isHalfDay || (endDate && d && endDate < d)) setEndDate(d);
                  if (d) setPreviewMonth(d);
                }}
              />
              {!isHalfDay && (
                <NativeDateInput
                  label="End"
                  value={endDate}
                  min={startDate}
                  onChange={(d) => setEndDate(d)}
                />
              )}
            </div>

            {/* 3D leave ticket preview */}
            {startDate && (
              <div className="pt-1">
                <LeaveTicket
                  startDate={startDate}
                  endDate={endDate}
                  days={workingDays}
                  isHalfDay={isHalfDay}
                  halfDayPeriod={halfDayPeriod}
                  leaveTypeName={selectedType?.name}
                  leaveTypeColor={selectedType?.color}
                  userName={myProfile.full_name || undefined}
                  avatarUrl={myProfile.avatar_url}
                />
              </div>
            )}

            {/* Live summary pill */}
            {startDate && (

              <div className="flex flex-wrap gap-2 pt-1">
                <Pill tone="primary">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {workingDays} working day{workingDays === 1 ? "" : "s"}
                  {selectedType && remainingAfter !== null && (
                    <span className="opacity-70">· {Math.max(0, remainingAfter)} left after</span>
                  )}
                </Pill>
                {selectedType && remainingAfter !== null && remainingAfter < 0 && (
                  <Pill tone="destructive">Over balance by {Math.abs(remainingAfter)}</Pill>
                )}
                {selectedType?.is_paid === false && (
                  <Pill tone="destructive">Unpaid leave · deducted from payroll after approval</Pill>
                )}
                {overlappingTeammates.length > 0 && (
                  <Pill tone="success">
                    <Users className="h-3.5 w-3.5" />
                    {overlappingTeammates.slice(0, 2).join(" & ")}
                    {overlappingTeammates.length > 2 && ` +${overlappingTeammates.length - 2}`}
                    {" on leave"}
                  </Pill>
                )}
              </div>
            )}
          </section>

          {/* Quick Reason chips */}
          <section className="glow-card rounded-2xl p-4 sm:p-5 space-y-3">
            <SectionLabel>Reason</SectionLabel>
            <div className="flex flex-wrap gap-2">
              {QUICK_REASONS.map((r) => {
                const active = reason === r.label;
                return (
                  <button
                    key={r.label}
                    type="button"
                    onClick={() => {
                      setReason(r.label);
                      // smart switch to most appropriate type if available
                      const match = leaveTypes.find((t) =>
                        r.types.includes((t.name || "").toLowerCase()) && balanceFor(t) > 0
                      );
                      if (match) setLeaveType((match.name || "").toLowerCase());
                    }}
                    className={cn(
                      "rounded-full px-3 py-1.5 text-xs sm:text-sm font-medium flex items-center gap-1.5 tile-3d",
                      active ? "tile-3d-active text-primary" : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    <span>{r.emoji}</span>
                    {r.label}
                  </button>
                );
              })}
            </div>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Add a note for your manager (optional)…"
              className="w-full rounded-xl border border-border inset-3d px-3 py-2.5 text-sm text-foreground min-h-[80px] focus:outline-none focus:ring-2 focus:ring-ring placeholder:text-muted-foreground resize-none"
            />
          </section>

          <Button
            type="submit"
            disabled={loading || !startDate || !leaveType}
            size="lg"
            className="w-full h-12 text-base font-semibold"
          >
            <Send className="mr-2 h-4 w-4" />
            {loading ? "Sending…" : "Submit request"}
          </Button>
        </div>

        {/* RIGHT — Live calendar preview */}
        <aside className="lg:col-span-2">
          <div className="glow-card rounded-2xl p-4 sm:p-5 space-y-4 lg:sticky lg:top-24">
            <div className="flex items-center justify-between">
              <SectionLabel className="!mb-0">Calendar preview</SectionLabel>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setPreviewMonth(addMonths(previewMonth, -1))}
                  className="h-7 w-7 rounded-md border border-border hover:bg-muted flex items-center justify-center"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMonth(addMonths(previewMonth, 1))}
                  className="h-7 w-7 rounded-md border border-border hover:bg-muted flex items-center justify-center"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="text-center text-sm font-semibold text-foreground">
              {format(previewMonth, "MMMM yyyy")}
            </div>

            <div className="grid grid-cols-7 gap-1 text-[10px] font-medium text-muted-foreground text-center">
              {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((d) => (
                <div key={d} className="py-1">{d}</div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1">
              {calendarDays.map((d) => {
                const inMonth = isSameMonth(d, previewMonth);
                const key = format(d, "yyyy-MM-dd");
                const isOff = offDayIndices.has(d.getDay());
                const holiday = holidays[key];
                const teammates = teammateDateMap[key] || [];
                const leaveColor = teammateColorMap[key]; // reserved for tooltip/legend use
                const inSelection = isRangeDay(d);
                const isStart = startDate && isSameDay(d, startDate);
                const isEnd = endDate && isSameDay(d, endDate);
                const isToday = isSameDay(d, new Date());
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      if (!inMonth) setPreviewMonth(d);
                      if (!startDate || isHalfDay) {
                        setStartDate(d);
                        if (isHalfDay) setEndDate(d);
                      } else if (!endDate || d < startDate) {
                        setStartDate(d);
                      } else {
                        setEndDate(d);
                      }
                    }}
                    className={cn(
                      "aspect-square rounded-xl text-[11px] sm:text-xs font-medium flex flex-col items-center justify-center overflow-hidden calendar-day-3d",
                      !inMonth && "opacity-30",
                      inSelection && "calendar-day-3d-selection",
                      !inSelection && isToday && "calendar-day-3d-today",
                      !inSelection && !isToday && holiday && "calendar-day-3d-holiday",
                      !inSelection && !isToday && !holiday && teammates.length > 0 && "calendar-day-3d-teammate",
                      !inSelection && !isToday && !holiday && teammates.length === 0 && isOff && "calendar-day-3d-off",
                      !inSelection && !isToday && !holiday && teammates.length === 0 && !isOff && "text-foreground",
                      (isStart || isEnd) && "ring-2 ring-primary/60 ring-offset-1 ring-offset-background"
                    )}

                    title={
                      holiday
                        ? `Holiday: ${holiday}`
                        : teammates.length
                        ? `On leave: ${teammates.join(", ")}`
                        : isOff
                        ? "Weekend"
                        : ""
                    }
                  >
                    <span className="relative z-10">{format(d, "d")}</span>
                    <div className="absolute -bottom-0.5 left-1/2 -translate-x-1/2 flex gap-[2px] z-10">
                      {teammates.length > 0 && !inSelection && (
                        <span className="w-1 h-1 rounded-full bg-success calendar-day-3d-dot" />
                      )}
                      {holiday && !inSelection && (
                        <span className="w-1 h-1 rounded-full bg-warning calendar-day-3d-dot" />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Legend */}
            <div className="grid grid-cols-2 gap-1.5 text-[10px] text-muted-foreground pt-2 border-t border-border">
              <LegendDot color="bg-primary" label="Your leave" />
              <LegendDot color="bg-success" label="Teammate on leave" />
              <LegendDot color="bg-warning" label="Holiday" />
              <LegendDot color="bg-muted-foreground/40" label="Weekend" />

            </div>

            {overlappingTeammates.length > 0 && (
              <div className="rounded-lg bg-success/10 border border-success/20 px-3 py-2 text-xs text-success flex items-start gap-2">
                <Users className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                <span>
                  <span className="font-semibold">
                    {overlappingTeammates.slice(0, 3).join(", ")}
                    {overlappingTeammates.length > 3 && ` +${overlappingTeammates.length - 3}`}
                  </span>{" "}
                  already on leave during your selection.
                </span>
              </div>
            )}
          </div>
        </aside>
      </form>

    </div>
  );
}

function SectionLabel({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-2", className)}>
      {children}
    </div>
  );
}

function Pill({ children, tone }: { children: React.ReactNode; tone: "primary" | "success" | "destructive" }) {
  const toneCls = {
    primary: "bg-primary/10 text-primary border-primary/20",
    success: "bg-success/10 text-success border-success/20",
    destructive: "bg-destructive/10 text-destructive border-destructive/20",
  }[tone];
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium", toneCls)}>
      {children}
    </span>
  );
}

function LegendDot({ color, label }: { color: string; label: string }) {
  return (
    <div className="flex items-center gap-1.5">
      <span className={cn("h-2 w-2 rounded-full", color)} />
      <span>{label}</span>
    </div>
  );
}

function NativeDateInput({
  label,
  value,
  min,
  onChange,
}: {
  label: string;
  value?: Date;
  min?: Date;
  onChange: (d?: Date) => void;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</span>
      <input
        type="date"
        value={value ? format(value, "yyyy-MM-dd") : ""}
        min={min ? format(min, "yyyy-MM-dd") : undefined}
        onChange={(e) => onChange(e.target.value ? parseISO(e.target.value) : undefined)}
        className="w-full rounded-xl border border-border inset-3d px-3 py-2.5 text-sm font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-ring [color-scheme:light] dark:[color-scheme:dark]"
      />
      {value && (
        <span className="text-[11px] text-muted-foreground">{format(value, "EEEE, MMM d")}</span>
      )}
    </label>
  );
}

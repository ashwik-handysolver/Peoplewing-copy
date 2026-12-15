import { useEffect, useState, useMemo } from "react";
import { leaveTypeLabel } from "@/lib/leaveLabel";
import { supabase } from "@/integrations/supabase/client";
import {
  format, eachDayOfInterval, startOfMonth, endOfMonth,
  addMonths, subMonths, isWithinInterval, parseISO, isSameDay, getDay,
} from "date-fns";
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight, CalendarDays, PartyPopper, Cake, Users, Trophy, Info } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { getActiveLeaveTypes, getActiveProfilesBasic, getTodayWfhUserIds, getWorkTimeConfig } from "@/lib/orgDataCache";
import TeamDayPulse from "@/components/TeamDayPulse";
import { buildTeamDayPulse, type TeamDayPulseData } from "@/lib/teamDayPulse";

interface LeaveItem {
  id: string;
  user_id: string;
  leave_type: string;
  start_date: string;
  end_date: string;
  status: string;
  is_half_day: boolean;
  half_day_period: string | null;
  member_name: string;
}

const ACTIVE_LEAVE_STATUSES = new Set(["approved"]);

export default function TeamCalendar() {
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [leaves, setLeaves] = useState<LeaveItem[]>([]);
  const [holidays, setHolidays] = useState<Record<string, string>>({});
  const [birthdays, setBirthdays] = useState<Record<string, string[]>>({});
  const [anniversaries, setAnniversaries] = useState<Record<string, { name: string; years: number }[]>>({});
  const [leaveTypeColors, setLeaveTypeColors] = useState<Record<string, string>>({});
  const [offDays, setOffDays] = useState<string[]>(["sunday", "saturday"]);
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [todayPulse, setTodayPulse] = useState<TeamDayPulseData>({ birthdays: [], onLeave: [], wfh: [] });
  const [pulseLoading, setPulseLoading] = useState(true);
  const [pulseError, setPulseError] = useState(false);

  useEffect(() => { void fetchPulse(); }, []);
  useEffect(() => { void fetchData(); }, [currentMonth]);

  const fetchPulse = async () => {
    setPulseLoading(true);
    setPulseError(false);
    const now = new Date();
    const todayKey = format(now, "yyyy-MM-dd");
    try {
      const [profiles, leaveTodayRes, wfhRows] = await Promise.all([
        getActiveProfilesBasic(),
        supabase.from("leave_requests")
          .select("user_id, leave_type, is_half_day, half_day_period")
          .eq("status", "approved")
          .lte("start_date", todayKey)
          .gte("end_date", todayKey),
        getTodayWfhUserIds(),
      ]);
      if (leaveTodayRes.error) throw leaveTodayRes.error;
      setTodayPulse(buildTeamDayPulse(
        (profiles as any[]) || [],
        leaveTodayRes.data || [],
        (wfhRows as { user_id: string }[]) || [],
        now,
      ));
    } catch {
      setPulseError(true);
    } finally {
      setPulseLoading(false);
    }
  };

  const fetchData = async () => {
    const start = startOfMonth(currentMonth);
    const end = endOfMonth(currentMonth);
    const month = currentMonth.getMonth() + 1;

    const [leavesRes, holidaysRes, profilesRes, leaveTypesRes, wtcRes] = await Promise.all([
      supabase.from("leave_requests").select("*")
        .eq("status", "approved")
        .lte("start_date", format(end, "yyyy-MM-dd"))
        .gte("end_date", format(start, "yyyy-MM-dd")),
      supabase.from("holidays").select("*")
        .gte("date", format(start, "yyyy-MM-dd"))
        .lte("date", format(end, "yyyy-MM-dd")),
      getActiveProfilesBasic(),
      getActiveLeaveTypes(),
      getWorkTimeConfig("off_days"),
    ]);

    const profileMap: Record<string, string> = {};
    ((profilesRes as any[]) || []).forEach((p) => { profileMap[p.id] = p.full_name || "?"; });

    const leavesWithNames: LeaveItem[] = (leavesRes.data || [])
      .filter((l: any) => ACTIVE_LEAVE_STATUSES.has(String(l.status || "").toLowerCase()))
      .map((l: any) => ({
        ...l,
        member_name: profileMap[l.user_id] || "Unknown",
      }));
    setLeaves(leavesWithNames);

    const colorMap: Record<string, string> = {};
    ((leaveTypesRes as any[]) || []).forEach((lt) => {
      colorMap[(lt.name || "").toLowerCase()] = lt.color;
    });
    setLeaveTypeColors(colorMap);

    const hMap: Record<string, string> = {};
    (holidaysRes.data || []).forEach((h: any) => { hMap[h.date] = h.name; });
    setHolidays(hMap);

    const bMap: Record<string, string[]> = {};
    ((profilesRes as any[]) || []).forEach((p) => {
      if (!p.date_of_birth) return;
      const dob = parseISO(p.date_of_birth);
      if (dob.getMonth() + 1 === month) {
        const dayKey = format(new Date(currentMonth.getFullYear(), dob.getMonth(), dob.getDate()), "yyyy-MM-dd");
        if (!bMap[dayKey]) bMap[dayKey] = [];
        bMap[dayKey].push(p.full_name || "?");
      }
    });
    setBirthdays(bMap);

    const aMap: Record<string, { name: string; years: number }[]> = {};
    ((profilesRes as any[]) || []).forEach((p) => {
      if (!p.joined_at) return;
      const j = parseISO(p.joined_at);
      if (j.getMonth() + 1 === month && j.getFullYear() < currentMonth.getFullYear()) {
        const dayKey = format(new Date(currentMonth.getFullYear(), j.getMonth(), j.getDate()), "yyyy-MM-dd");
        const years = currentMonth.getFullYear() - j.getFullYear();
        if (years < 1) return;
        if (!aMap[dayKey]) aMap[dayKey] = [];
        aMap[dayKey].push({ name: p.full_name || "?", years });
      }
    });
    setAnniversaries(aMap);

    if ((wtcRes as any)?.off_days) setOffDays((wtcRes as any).off_days as string[]);
  };

  const days = eachDayOfInterval({
    start: startOfMonth(currentMonth),
    end: endOfMonth(currentMonth),
  });
  const firstDayOfWeek = days[0].getDay();

  const getLeavesForDay = (day: Date) => {
    // Weekends (off days) and holidays are never leave days
    const dayName = format(day, "EEEE").toLowerCase();
    if (offDays.map((d) => d.toLowerCase()).includes(dayName)) return [];
    if (holidays[format(day, "yyyy-MM-dd")]) return [];
    return leaves.filter((l) =>
      isWithinInterval(day, { start: parseISO(l.start_date), end: parseISO(l.end_date) })
    );
  };

  const getLeaveColor = (leaveType: string) =>
    leaveTypeColors[(leaveType || "").toLowerCase()] || "hsl(var(--primary))";

  const today = new Date();

  // Month summary
  const summary = useMemo(() => {
    const onLeaveSet = new Set<string>();
    leaves.forEach((l) => onLeaveSet.add(l.user_id));
    return {
      onLeave: onLeaveSet.size,
      holidays: Object.keys(holidays).length,
      birthdays: Object.values(birthdays).reduce((sum, n) => sum + n.length, 0),
      anniversaries: Object.values(anniversaries).reduce((sum, n) => sum + n.length, 0),
    };
  }, [leaves, holidays, birthdays, anniversaries]);

  const selectedDayInfo = selectedDate
    ? {
        leaves: getLeavesForDay(selectedDate),
        holiday: holidays[format(selectedDate, "yyyy-MM-dd")],
        birthdays: birthdays[format(selectedDate, "yyyy-MM-dd")] || [],
        anniversaries: anniversaries[format(selectedDate, "yyyy-MM-dd")] || [],
      }
    : null;

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-xl sm:text-2xl font-display font-bold text-foreground flex items-center gap-2">
          <CalendarDays className="h-5 w-5 sm:h-6 sm:w-6 text-primary" />
          Team Calendar
        </h1>
        <p className="text-xs sm:text-sm text-muted-foreground mt-1">
          See who's on leave, holidays, birthdays, and work anniversaries at a glance
        </p>
      </div>

      <TeamDayPulse
        data={todayPulse}
        loading={pulseLoading}
        error={pulseError}
        onRetry={() => void fetchPulse()}
      />

      {/* Summary chips */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
        <SummaryCard icon={Users} label="On Leave" value={summary.onLeave} color="hsl(var(--primary))" />
        <SummaryCard icon={PartyPopper} label="Holidays" value={summary.holidays} color="hsl(var(--warning))" />
        <SummaryCard icon={Cake} label="Birthdays" value={summary.birthdays} color="#ec4899" />
        <SummaryCard icon={Trophy} label="Anniversaries" value={summary.anniversaries} color="#f59e0b" />
      </div>

      {/* Month nav + calendar */}
      <div className="glow-card rounded-2xl p-3 sm:p-5">
        <div className="flex items-center justify-between mb-3 sm:mb-4">
          <Button variant="ghost" size="icon" className="h-8 w-8 sm:h-9 sm:w-9 rounded-full" onClick={() => setCurrentMonth(subMonths(currentMonth, 1))}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <div className="text-center">
            <h2 className="text-base sm:text-lg font-display font-bold text-foreground">
              {format(currentMonth, "MMMM yyyy")}
            </h2>
            <button
              onClick={() => setCurrentMonth(new Date())}
              className="text-[10px] sm:text-xs text-primary hover:underline mt-0.5"
            >
              Jump to today
            </button>
          </div>
          <Button variant="ghost" size="icon" className="h-8 w-8 sm:h-9 sm:w-9 rounded-full" onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>

        {/* Weekday header */}
        <div className="grid grid-cols-7 gap-1 sm:gap-1.5 mb-1 sm:mb-2">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
            <div key={d} className="text-center text-[9px] sm:text-[10px] uppercase font-semibold tracking-wider text-muted-foreground py-1">
              <span className="sm:hidden">{d.charAt(0)}</span>
              <span className="hidden sm:inline">{d}</span>
            </div>
          ))}
        </div>

        {/* Days grid */}
        <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
          {Array.from({ length: firstDayOfWeek }).map((_, i) => (
            <div key={`e-${i}`} />
          ))}
          {days.map((day) => {
            const dateStr = format(day, "yyyy-MM-dd");
            const dayLeaves = getLeavesForDay(day);
            const isToday = isSameDay(day, today);
            const holidayName = holidays[dateStr];
            const dayBirthdays = birthdays[dateStr];
            const dayAnniversaries = anniversaries[dateStr];
            const dayName = format(day, "EEEE").toLowerCase();
            const isOff = offDays.map((d) => d.toLowerCase()).includes(dayName);
            const hasEvents = !!holidayName || !!dayBirthdays?.length || !!dayAnniversaries?.length || dayLeaves.length > 0;

            return (
              <button
                key={dateStr}
                onClick={() => hasEvents && setSelectedDate(day)}
                className={`group relative aspect-square sm:aspect-auto sm:min-h-[110px] rounded-lg sm:rounded-xl p-1.5 sm:p-2.5 flex flex-col items-stretch text-left transition-all ${
                  isToday
                    ? "bg-primary/15 ring-1 ring-primary/40"
                    : holidayName
                    ? "bg-warning/10 ring-1 ring-warning/30"
                    : isOff
                    ? "bg-muted/20"
                    : "bg-muted/30 hover:bg-muted/50"
                } ${hasEvents ? "cursor-pointer hover:scale-[1.03] hover:shadow-lg" : "cursor-default"}`}
              >
                {/* Day number */}
                <div className="flex items-center justify-between">
                  <span className={`text-sm sm:text-base font-bold ${
                    isToday ? "text-primary" : holidayName ? "text-warning" : isOff ? "text-muted-foreground/50" : "text-foreground"
                  }`}>
                    {format(day, "d")}
                  </span>
                  <div className="flex items-center gap-0.5">
                    {dayAnniversaries?.length > 0 && (
                      <Trophy className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-amber-400" />
                    )}
                    {dayBirthdays?.length > 0 && (
                      <Cake className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-pink-400" />
                    )}
                  </div>
                </div>

                {/* Mobile dots */}
                <div className="sm:hidden mt-auto flex flex-wrap justify-center gap-0.5 pb-0.5">
                  {holidayName && <span className="w-1.5 h-1.5 rounded-full bg-warning" />}
                  {dayAnniversaries?.length > 0 && <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />}
                  {dayLeaves.slice(0, 4).map((l, i) => (
                    <span key={i} className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: getLeaveColor(l.leave_type) }} />
                  ))}
                  {dayLeaves.length > 4 && (
                    <span className="text-[8px] leading-none text-muted-foreground">+{dayLeaves.length - 4}</span>
                  )}
                </div>

                {/* Desktop labels */}
                <div className="hidden sm:flex flex-col gap-0.5 mt-1.5 overflow-hidden">
                  {holidayName && (
                    <div className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-warning/15 text-warning truncate flex items-center gap-1">
                      <PartyPopper className="h-2.5 w-2.5 shrink-0" />
                      <span className="truncate">{holidayName}</span>
                    </div>
                  )}
                  {dayLeaves.slice(0, 2).map((l, i) => {
                    const color = getLeaveColor(l.leave_type);
                    const isHalf = l.is_half_day;
                    const isSecond = l.half_day_period === "second_half";
                    if (isHalf) {
                      const bg = isSecond
                        ? `linear-gradient(to right, ${color}25 0%, ${color}25 50%, ${color} 50%, ${color} 100%)`
                        : `linear-gradient(to right, ${color} 0%, ${color} 50%, ${color}25 50%, ${color}25 100%)`;
                      return (
                        <div key={i} className="text-[10px] font-medium px-1.5 py-0.5 rounded truncate text-white" style={{ background: bg }}>
                          {l.member_name.split(" ")[0]} {isSecond ? "▸" : "◂"}
                        </div>
                      );
                    }
                    return (
                      <div key={i} className="text-[10px] font-medium px-1.5 py-0.5 rounded truncate text-white" style={{ backgroundColor: color }}>
                        {l.member_name.split(" ")[0]}
                      </div>
                    );
                  })}
                  {dayLeaves.length > 2 && (
                    <div className="text-[9px] text-muted-foreground px-1">+{dayLeaves.length - 2} more</div>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Legend - compact popover */}
        <div className="mt-3 sm:mt-4 flex justify-end">
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="ghost" size="sm" className="h-7 px-2 text-[11px] text-muted-foreground hover:text-foreground gap-1.5">
                <Info className="h-3 w-3" /> Legend
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-56 p-3">
              <div className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs text-foreground">
                {Object.entries(leaveTypeColors).map(([name, color]) => (
                  <span key={name} className="flex items-center gap-1.5 capitalize">
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: color }} />
                    <span className="truncate">{name}</span>
                  </span>
                ))}
                <span className="flex items-center gap-1.5">
                  <PartyPopper className="h-3 w-3 text-warning shrink-0" /> Holiday
                </span>
                <span className="flex items-center gap-1.5">
                  <Cake className="h-3 w-3 text-pink-400 shrink-0" /> Birthday
                </span>
                <span className="flex items-center gap-1.5 col-span-2">
                  <Trophy className="h-3 w-3 text-amber-400 shrink-0" /> Work Anniversary
                </span>
              </div>
            </PopoverContent>
          </Popover>
        </div>
      </div>

      {/* Day detail modal */}
      <Dialog open={!!selectedDate} onOpenChange={(o) => !o && setSelectedDate(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display">
              {selectedDate && format(selectedDate, "EEEE, MMMM d, yyyy")}
            </DialogTitle>
          </DialogHeader>
          {selectedDayInfo && (
            <div className="space-y-3 max-h-[60vh] overflow-y-auto">
              {selectedDayInfo.holiday && (
                <div className="rounded-lg p-3 bg-warning/10 border border-warning/30 flex items-center gap-2">
                  <PartyPopper className="h-4 w-4 text-warning" />
                  <span className="text-sm font-medium text-warning">{selectedDayInfo.holiday}</span>
                </div>
              )}
              {selectedDayInfo.birthdays.map((name, i) => (
                <div key={`b-${i}`} className="rounded-lg p-3 bg-pink-500/10 border border-pink-500/30 flex items-center gap-2">
                  <Cake className="h-4 w-4 text-pink-400" />
                  <span className="text-sm font-medium text-pink-300">{name}'s Birthday 🎂</span>
                </div>
              ))}
              {selectedDayInfo.anniversaries.map((a, i) => (
                <div key={`a-${i}`} className="rounded-lg p-3 bg-amber-500/10 border border-amber-500/30 flex items-center gap-2">
                  <Trophy className="h-4 w-4 text-amber-400" />
                  <span className="text-sm font-medium text-amber-300">
                    {a.name} · {a.years} {a.years === 1 ? "year" : "years"} 🎉
                  </span>
                </div>
              ))}
              {selectedDayInfo.leaves.length > 0 && (
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                    On Leave ({selectedDayInfo.leaves.length})
                  </p>
                  <div className="space-y-2">
                    {selectedDayInfo.leaves.map((l, i) => {
                      const color = getLeaveColor(l.leave_type);
                      const periodLabel = l.is_half_day
                        ? l.half_day_period === "second_half" ? " · 2nd Half" : " · 1st Half"
                        : "";
                      return (
                        <div key={i} className="flex items-center gap-3 rounded-lg p-2.5 bg-muted/40">
                          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-foreground truncate">{l.member_name}</p>
                            <p className="text-xs text-muted-foreground capitalize">
                              {leaveTypeLabel(l.leave_type)}{periodLabel}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
              {!selectedDayInfo.holiday && !selectedDayInfo.birthdays.length && !selectedDayInfo.anniversaries.length && !selectedDayInfo.leaves.length && (
                <p className="text-sm text-muted-foreground text-center py-4">No events on this day</p>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function SummaryCard({ icon: Icon, label, value, color }: { icon: any; label: string; value: number; color: string }) {
  return (
    <div className="card-3d-static rounded-xl p-3 sm:p-4 flex items-center gap-2 sm:gap-3">
      <div
        className="h-8 w-8 sm:h-10 sm:w-10 rounded-lg flex items-center justify-center shrink-0"
        style={{ backgroundColor: `${color}20`, color }}
      >
        <Icon className="h-4 w-4 sm:h-5 sm:w-5" />
      </div>
      <div className="min-w-0">
        <p className="text-[10px] sm:text-xs uppercase tracking-wider text-muted-foreground truncate">{label}</p>
        <p className="text-lg sm:text-xl font-bold font-display text-foreground">{value}</p>
      </div>
    </div>
  );
}

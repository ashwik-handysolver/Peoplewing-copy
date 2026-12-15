import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  format, eachDayOfInterval, startOfMonth, endOfMonth,
  addMonths, subMonths, isWithinInterval, parseISO, isSameDay,
} from "date-fns";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ChevronLeft, ChevronRight, CalendarDays, Search } from "lucide-react";
import { getActiveLeaveTypes, getActiveProfilesBasic, getWorkTimeConfig } from "@/lib/orgDataCache";

interface LeaveItem {
  id: string;
  user_id: string;
  leave_type: string;
  start_date: string;
  end_date: string;
  status: string;
  is_half_day: boolean;
  half_day_period: string | null;
}

interface Profile {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  position: string | null;
}

export default function AllUsersCalendar() {
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [leavesByUser, setLeavesByUser] = useState<Record<string, LeaveItem[]>>({});
  const [attendanceByUser, setAttendanceByUser] = useState<Record<string, Record<string, string>>>({});
  const [holidays, setHolidays] = useState<Record<string, string>>({});
  const [leaveTypeColors, setLeaveTypeColors] = useState<Record<string, string>>({});
  const [offDays, setOffDays] = useState<string[]>(["sunday", "saturday"]);
  const [halfDayThreshold, setHalfDayThreshold] = useState<number>(240);
  const [search, setSearch] = useState("");

  useEffect(() => { fetchData(); }, [currentMonth]);

  const fetchData = async () => {
    const start = startOfMonth(currentMonth);
    const end = endOfMonth(currentMonth);

    const [leavesRes, holidaysRes, profilesRes, leaveTypesRes, wtcRes, attRes] = await Promise.all([
      supabase.from("leave_requests").select("*")
        .eq("status", "approved")
        .lte("start_date", format(end, "yyyy-MM-dd"))
        .gte("end_date", format(start, "yyyy-MM-dd")),
      supabase.from("holidays").select("*")
        .gte("date", format(start, "yyyy-MM-dd"))
        .lte("date", format(end, "yyyy-MM-dd")),
      getActiveProfilesBasic(),
      getActiveLeaveTypes(),
      getWorkTimeConfig<any>("off_days, half_day_threshold_minutes"),
      supabase.from("attendance").select("user_id, clock_in, clock_out, status")
        .gte("clock_in", start.toISOString())
        .lte("clock_in", endOfMonth(currentMonth).toISOString()),
    ]);

    const grouped: Record<string, LeaveItem[]> = {};
    (leavesRes.data || []).forEach((l: any) => {
      if (!grouped[l.user_id]) grouped[l.user_id] = [];
      grouped[l.user_id].push(l as LeaveItem);
    });
    setLeavesByUser(grouped);

    const threshold = ((wtcRes as any)?.half_day_threshold_minutes as number) ?? 240;
    const attMap: Record<string, Record<string, string>> = {};
    (attRes.data || []).forEach((a: any) => {
      const dateStr = format(new Date(a.clock_in), "yyyy-MM-dd");
      if (!attMap[a.user_id]) attMap[a.user_id] = {};
      // Derive status the same way as Team Attendance so edits stay in sync
      let derived: string;
      if (!a.clock_out) {
        derived = "absent";
      } else {
        const mins = (new Date(a.clock_out).getTime() - new Date(a.clock_in).getTime()) / 60000;
        if (mins < threshold / 2) derived = "absent";
        else derived = "present";
      }
      attMap[a.user_id][dateStr] = derived;
    });
    setAttendanceByUser(attMap);
    setHalfDayThreshold(threshold);

    const sorted = ((profilesRes as any[]) || []).slice().sort((a, b) =>
      (a.full_name || "").localeCompare(b.full_name || "")
    );
    setProfiles(sorted);

    const colorMap: Record<string, string> = {};
    ((leaveTypesRes as any[]) || []).forEach((lt) => {
      colorMap[(lt.name || "").toLowerCase()] = lt.color;
    });
    setLeaveTypeColors(colorMap);

    const hMap: Record<string, string> = {};
    (holidaysRes.data || []).forEach((h: any) => { hMap[h.date] = h.name; });
    setHolidays(hMap);

    if ((wtcRes as any)?.off_days) setOffDays((wtcRes as any).off_days as string[]);
  };

  const days = useMemo(() => eachDayOfInterval({
    start: startOfMonth(currentMonth),
    end: endOfMonth(currentMonth),
  }), [currentMonth]);
  const firstDayOfWeek = days[0].getDay();
  const today = new Date();

  const getLeaveColor = (leaveType: string) =>
    leaveTypeColors[(leaveType || "").toLowerCase()] || "hsl(var(--primary))";

  const filtered = profiles.filter((p) =>
    (p.full_name || "").toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-display font-bold text-foreground flex items-center gap-2">
            <CalendarDays className="h-5 w-5 sm:h-6 sm:w-6 text-primary" />
            All Users Calendar
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1">
            Mini calendar per team member showing leaves and holidays for the selected month
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search member..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8 h-9 w-48"
            />
          </div>
        </div>
      </div>

      {/* Month navigator */}
      <div className="glow-card rounded-2xl p-3 sm:p-4 flex items-center justify-between">
        <Button variant="ghost" size="icon" className="h-9 w-9 rounded-full" onClick={() => setCurrentMonth(subMonths(currentMonth, 1))}>
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <div className="text-center">
          <h2 className="text-base sm:text-lg font-display font-bold text-foreground">
            {format(currentMonth, "MMMM yyyy")}
          </h2>
          <button onClick={() => setCurrentMonth(new Date())} className="text-[10px] sm:text-xs text-primary hover:underline mt-0.5">
            Jump to today
          </button>
        </div>
        <Button variant="ghost" size="icon" className="h-9 w-9 rounded-full" onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}>
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>

      {/* Grid of mini calendars */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
        {filtered.map((p) => {
          const userLeaves = leavesByUser[p.id] || [];
          return (
            <div key={p.id} className="glow-card rounded-2xl p-3 sm:p-4">
              {/* Header */}
              <div className="flex items-center gap-2.5 mb-3">
                <div className="h-9 w-9 rounded-full overflow-hidden bg-primary/15 flex items-center justify-center shrink-0 ring-1 ring-primary/20">
                  {p.avatar_url ? (
                    <img src={p.avatar_url} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <span className="text-sm font-bold text-primary">
                      {(p.full_name || "?").charAt(0).toUpperCase()}
                    </span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-foreground truncate">{p.full_name || "Unknown"}</p>
                  {p.position && <p className="text-[10px] text-muted-foreground truncate">{p.position}</p>}
                </div>
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-muted/60 text-muted-foreground shrink-0">
                  {userLeaves.reduce((sum, l) => {
                    const s = parseISO(l.start_date);
                    const e = parseISO(l.end_date);
                    const overlap = eachDayOfInterval({
                      start: s < startOfMonth(currentMonth) ? startOfMonth(currentMonth) : s,
                      end: e > endOfMonth(currentMonth) ? endOfMonth(currentMonth) : e,
                    }).length;
                    return sum + (l.is_half_day ? 0.5 : overlap);
                  }, 0)} d
                </span>
              </div>

              {/* Weekday header */}
              <div className="grid grid-cols-7 gap-0.5 mb-1">
                {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
                  <div key={i} className="text-center text-[9px] font-semibold uppercase text-muted-foreground/70">
                    {d}
                  </div>
                ))}
              </div>

              {/* Days grid */}
              <div className="grid grid-cols-7 gap-0.5">
                {Array.from({ length: firstDayOfWeek }).map((_, i) => <div key={`e-${i}`} />)}
                {days.map((day) => {
                  const dateStr = format(day, "yyyy-MM-dd");
                  const isToday = isSameDay(day, today);
                  const holidayName = holidays[dateStr];
                  const dayName = format(day, "EEEE").toLowerCase();
                  const isOff = offDays.map((d) => d.toLowerCase()).includes(dayName);
                  // Weekends (off days) and holidays are never leave days
                  const leave = isOff || holidayName
                    ? undefined
                    : userLeaves.find((l) =>
                        isWithinInterval(day, { start: parseISO(l.start_date), end: parseISO(l.end_date) })
                      );
                  const leaveColor = leave ? getLeaveColor(leave.leave_type) : null;
                  const attStatus = attendanceByUser[p.id]?.[dateStr];

                  let bg = "";
                  let textColor = "text-foreground";
                  if (leave && !leave.is_half_day) {
                    bg = leaveColor!;
                    textColor = "text-white";
                  } else if (leave && leave.is_half_day) {
                    const isSecond = leave.half_day_period === "second_half";
                    const otherColor =
                      attStatus === "present"
                        ? "hsl(142 71% 45% / 0.75)"
                        : attStatus === "absent"
                        ? "hsl(0 72% 51% / 0.75)"
                        : "transparent";
                    bg = isSecond
                      ? `linear-gradient(to right, ${otherColor} 50%, ${leaveColor} 50%)`
                      : `linear-gradient(to right, ${leaveColor} 50%, ${otherColor} 50%)`;
                    if (attStatus) textColor = "text-white";
                  } else if (holidayName) {
                    bg = "hsl(var(--warning) / 0.2)";
                    textColor = "text-warning";
                  } else if (attStatus === "present") {
                    bg = "hsl(142 71% 45% / 0.75)";
                    textColor = "text-white";
                  } else if (attStatus === "absent") {
                    bg = "hsl(0 72% 51% / 0.75)";
                    textColor = "text-white";
                  } else if (isOff) {
                    textColor = "text-muted-foreground/40";
                  }

                  return (
                    <div
                      key={dateStr}
                      title={
                        leave
                          ? `${leave.leave_type}${leave.is_half_day ? " (half)" : ""}${attStatus ? ` · ${attStatus}` : ""}`
                          : holidayName || (attStatus ? attStatus : format(day, "MMM d"))
                      }
                      className={`aspect-square rounded-md flex items-center justify-center text-[10px] font-medium relative ${textColor} ${
                        isToday ? "ring-1 ring-primary" : ""
                      } ${!leave && !holidayName && !isOff && !attStatus ? "bg-muted/30" : ""}`}
                      style={bg ? (bg.startsWith("linear") ? { background: bg } : { backgroundColor: bg }) : undefined}
                    >
                      {format(day, "d")}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
        {filtered.length === 0 && (
          <div className="col-span-full text-center py-12 text-sm text-muted-foreground">
            No members found
          </div>
        )}
      </div>

      {/* Legend */}
      {Object.keys(leaveTypeColors).length > 0 && (
        <div className="glow-card rounded-2xl p-3 sm:p-4">
          <p className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground mb-2">Legend</p>
          <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs">
            {Object.entries(leaveTypeColors).map(([name, color]) => (
              <span key={name} className="flex items-center gap-1.5 capitalize text-foreground">
                <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: color }} />
                {name}
              </span>
            ))}
            <span className="flex items-center gap-1.5 text-warning">
              <span className="w-2.5 h-2.5 rounded-sm bg-warning/30" />
              Holiday
            </span>
            <span className="flex items-center gap-1.5 text-foreground">
              <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: "hsl(142 71% 45% / 0.75)" }} />
              Present
            </span>
            <span className="flex items-center gap-1.5 text-foreground">
              <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: "hsl(0 72% 51% / 0.75)" }} />
              Absent
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

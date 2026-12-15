import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { format, startOfMonth, endOfMonth, subMonths, differenceInMinutes } from "date-fns";
import { Search, Clock, Timer, AlertTriangle, XCircle } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { getWorkTimeConfig } from "@/lib/orgDataCache";
import { leaveInsights, fmtDays, WEEKDAYS, type LeaveRow } from "@/lib/leaveInsights";
import { CalendarDays } from "lucide-react";

type Preset = "current" | "last" | "3m" | "6m" | "12m";
const PRESETS: { key: Preset; label: string }[] = [
  { key: "current", label: "Current Month" },
  { key: "last", label: "Last Month" },
  { key: "3m", label: "Last 3 Months" },
  { key: "6m", label: "Last 6 Months" },
  { key: "12m", label: "Last 12 Months" },
];

interface Cfg { shift_start: string; grace_period_minutes: number; half_day_threshold_minutes: number }
interface Rec { user_id: string; clock_in: string; clock_out: string | null }

export function rangeFor(p: Preset, now = new Date()) {
  if (p === "current") return { start: startOfMonth(now), end: now };
  if (p === "last") { const m = subMonths(now, 1); return { start: startOfMonth(m), end: endOfMonth(m) }; }
  const n = p === "3m" ? 3 : p === "6m" ? 6 : 12;
  return { start: startOfMonth(subMonths(now, n - 1)), end: now };
}

const minsOfDay = (d: Date) => d.getHours() * 60 + d.getMinutes();
const fmtMins = (m: number | null) => {
  if (m == null) return "—";
  const h = Math.floor(m / 60), mm = Math.round(m % 60);
  const d = new Date(); d.setHours(h, mm, 0, 0);
  return format(d, "hh:mm a");
};
const fmtDur = (m: number | null) => (m == null ? "—" : `${Math.floor(m / 60)}h ${Math.round(m % 60)}m`);

export function punctualityPercentage(days: number, late: number): number | null {
  return days > 0 ? Math.round(((days - late) / days) * 100) : null;
}

export default function AttendanceReport() {
  const [preset, setPreset] = useState<Preset>("current");
  const [records, setRecords] = useState<Rec[]>([]);
  const [members, setMembers] = useState<{ id: string; full_name: string }[]>([]);
  const [cfg, setCfg] = useState<Cfg>({ shift_start: "09:00", grace_period_minutes: 15, half_day_threshold_minutes: 240 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [detail, setDetail] = useState<string | null>(null);
  const [leaves, setLeaves] = useState<LeaveRow[]>([]);

  useEffect(() => {
    let cancel = false;
    setLoading(true);
    const { start, end } = rangeFor(preset);
    Promise.all([
      supabase.from("attendance").select("user_id, clock_in, clock_out")
        .gte("clock_in", start.toISOString()).lte("clock_in", end.toISOString())
        .order("clock_in", { ascending: false }).limit(10000),
      supabase.from("profiles").select("id, full_name").eq("is_active", true).order("full_name"),
      getWorkTimeConfig<Cfg>("shift_start, grace_period_minutes, half_day_threshold_minutes"),
      supabase.from("leave_requests").select("user_id, created_at, start_date, status")
        .gte("start_date", format(start, "yyyy-MM-dd")).lte("start_date", format(end, "yyyy-MM-dd")).limit(5000),
    ]).then(([a, p, c, l]) => {
      if (cancel) return;
      setRecords((a.data as Rec[]) || []);
      setMembers((p.data as any[]) || []);
      if (c) setCfg(c);
      setLeaves((l.data as LeaveRow[]) || []);
      setLoading(false);
    });
    return () => { cancel = true; };
  }, [preset]);

  const shiftStart = useMemo(() => { const [h, m] = cfg.shift_start.split(":").map(Number); return h * 60 + m; }, [cfg]);

  const rows = useMemo(() => {
    const by: Record<string, Rec[]> = {};
    records.forEach((r) => { (by[r.user_id] ||= []).push(r); });
    return members.map((m) => {
      const recs = by[m.id] || [];
      let present = 0, half = 0, late = 0, missing = 0, inSum = 0, outSum = 0, outN = 0, durSum = 0;
      recs.forEach((r) => {
        const ci = new Date(r.clock_in);
        inSum += minsOfDay(ci);
        if (minsOfDay(ci) - shiftStart > cfg.grace_period_minutes) late++;
        if (!r.clock_out) { missing++; return; }
        const co = new Date(r.clock_out);
        const dur = differenceInMinutes(co, ci);
        outSum += minsOfDay(co); outN++; durSum += dur;
        if (dur < cfg.half_day_threshold_minutes) half++; else present++;
      });
      return {
        id: m.id, name: m.full_name, days: recs.length, present, half, late, missing,
        latePct: recs.length ? Math.round((late / recs.length) * 100) : 0,
        punctualityPct: punctualityPercentage(recs.length, late),
        avgIn: recs.length ? inSum / recs.length : null,
        avgOut: outN ? outSum / outN : null,
        avgDur: outN ? durSum / outN : null,
        recs,
      };
    });
  }, [records, members, shiftStart, cfg]);

  const team = useMemo(() => {
    const withData = rows.filter((r) => r.days > 0);
    const days = withData.reduce((s, r) => s + r.days, 0);
    const late = withData.reduce((s, r) => s + r.late, 0);
    const missing = withData.reduce((s, r) => s + r.missing, 0);
    const inAvg = days ? withData.reduce((s, r) => s + (r.avgIn ?? 0) * r.days, 0) / days : null;
    const outN = withData.filter((r) => r.avgDur != null);
    const durAvg = outN.length ? outN.reduce((s, r) => s + (r.avgDur ?? 0), 0) / outN.length : null;
    return { inAvg, durAvg, late, missing, onTime: punctualityPercentage(days, late) };
  }, [rows]);

  const leaveTeam = useMemo(() => leaveInsights(leaves), [leaves]);
  const selLeave = useMemo(() => leaveInsights(leaves.filter((l) => l.user_id === detail)), [leaves, detail]);

  const filtered = rows.filter((r) => r.name.toLowerCase().includes(search.toLowerCase()));
  const sel = rows.find((r) => r.id === detail);
  const lateTone = (pct: number) => pct === 0 ? "bg-success/15 text-success" : pct <= 15 ? "bg-warning/15 text-warning" : "bg-destructive/15 text-destructive";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        {PRESETS.map((p) => (
          <button key={p.key} onClick={() => setPreset(p.key)}
            className={`px-3 py-1.5 rounded-full text-sm border transition ${preset === p.key ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:text-foreground"}`}>
            {p.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {[
          { label: "Avg. Clock In", value: fmtMins(team.inAvg), sub: `Shift ${fmtMins(shiftStart)}`, icon: Clock },
          { label: "Avg. Work Hours", value: fmtDur(team.durAvg), sub: "per day", icon: Timer },
          { label: "On-Time Rate", value: team.onTime == null ? "—" : `${team.onTime}%`, sub: "of attended days", icon: Clock },
          { label: "Late Arrivals", value: String(team.late), sub: "total", icon: AlertTriangle },
          { label: "Missing Clock-outs", value: String(team.missing), sub: "total", icon: XCircle },
        ].map((c) => (
          <div key={c.label} className="glow-card rounded-xl p-4">
            <div className="flex items-center gap-2 text-xs text-muted-foreground"><c.icon className="h-3.5 w-3.5" />{c.label}</div>
            <p className="text-xl font-display font-bold text-foreground mt-1">{loading ? "…" : c.value}</p>
            <p className="text-[11px] text-muted-foreground">{c.sub}</p>
          </div>
        ))}
      </div>

      <div className="glow-card rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground"><CalendarDays className="h-4 w-4 text-primary" />Leave Application Insights</div>
          <p className="text-xs text-muted-foreground">{loading ? "…" : `${leaveTeam.count} leave${leaveTeam.count === 1 ? "" : "s"} in this period`}</p>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: "Avg. Advance Notice", value: fmtDays(leaveTeam.avgLead), sub: "before the leave day" },
            { label: "Same-Day Applications", value: String(leaveTeam.sameDay), sub: "applied on the leave day" },
            { label: "Most Applied On", value: leaveTeam.topApplied ?? "—", sub: "day requests are made" },
            { label: "Most Taken Off", value: leaveTeam.topTaken ?? "—", sub: "first day of leave" },
          ].map((c) => (
            <div key={c.label} className="rounded-lg border border-border bg-muted/20 p-3">
              <p className="text-xs text-muted-foreground">{c.label}</p>
              <p className="text-lg font-display font-bold text-foreground mt-1">{loading ? "…" : c.value}</p>
              <p className="text-[11px] text-muted-foreground">{c.sub}</p>
            </div>
          ))}
        </div>
        <div className="grid md:grid-cols-2 gap-5">
          {[{ title: "Day applied", data: leaveTeam.applied }, { title: "Day of leave", data: leaveTeam.taken }].map((g) => {
            const max = Math.max(1, ...g.data);
            return (
              <div key={g.title}>
                <p className="text-xs text-muted-foreground mb-2">{g.title}</p>
                <div className="flex items-end gap-2 h-24">
                  {g.data.map((v, i) => (
                    <div key={i} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                      <span className="text-[10px] text-muted-foreground">{v || ""}</span>
                      <div className="w-full rounded-t bg-primary/70" style={{ height: `${(v / max) * 100}%`, minHeight: v ? 4 : 1 }} />
                      <span className="text-[10px] text-muted-foreground">{WEEKDAYS[i]}</span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="relative max-w-xs">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input placeholder="Search employee" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
      </div>

      <div className="glow-card rounded-xl overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-xs text-muted-foreground border-b border-border">
            <tr>
              {["Employee", "Days", "Full", "Half", "Late", "Punctuality %", "Avg. In", "Avg. Out", "Avg. Hours", "No Clock-out"].map((h) => (
                <th key={h} className="px-4 py-3 text-left font-medium whitespace-nowrap">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {loading ? (
              <tr><td colSpan={10} className="p-6 text-muted-foreground">Loading…</td></tr>
            ) : filtered.length === 0 ? (
              <tr><td colSpan={10} className="p-6 text-muted-foreground">No active employees found.</td></tr>
            ) : filtered.map((r) => (
              <tr key={r.id} onClick={() => setDetail(r.id)} className="cursor-pointer hover:bg-muted/30">
                <td className="px-4 py-3 font-medium text-foreground whitespace-nowrap">{r.name}</td>
                <td className="px-4 py-3">{r.days}</td>
                <td className="px-4 py-3">{r.present}</td>
                <td className="px-4 py-3">{r.half}</td>
                <td className="px-4 py-3">
                  <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${lateTone(r.latePct)}`}>{r.late} ({r.latePct}%)</span>
                </td>
                <td className="px-4 py-3 whitespace-nowrap font-semibold text-foreground">
                  {r.punctualityPct == null ? <span className="text-muted-foreground">N/A</span> : `${r.punctualityPct}%`}
                </td>
                <td className="px-4 py-3 whitespace-nowrap">{fmtMins(r.avgIn)}</td>
                <td className="px-4 py-3 whitespace-nowrap">{fmtMins(r.avgOut)}</td>
                <td className="px-4 py-3 whitespace-nowrap">{fmtDur(r.avgDur)}</td>
                <td className="px-4 py-3">{r.missing > 0 ? <span className="text-destructive font-semibold">{r.missing}</span> : 0}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Dialog open={!!sel} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{sel?.name} — {PRESETS.find((p) => p.key === preset)?.label}</DialogTitle></DialogHeader>
          {sel && (
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg border border-border p-2"><p className="text-[11px] text-muted-foreground">Leaves</p><p className="font-semibold">{selLeave.count}</p></div>
              <div className="rounded-lg border border-border p-2"><p className="text-[11px] text-muted-foreground">Avg. notice</p><p className="font-semibold">{fmtDays(selLeave.avgLead)}</p></div>
              <div className="rounded-lg border border-border p-2"><p className="text-[11px] text-muted-foreground">Day of Leave</p><p className="font-semibold">{selLeave.topApplied ?? "—"}</p></div>
            </div>
          )}
          {sel && sel.recs.length === 0 && <p className="text-sm text-muted-foreground">No attendance in this period.</p>}
          <div className="divide-y divide-border">
            {sel?.recs.map((r) => {
              const ci = new Date(r.clock_in);
              const isLate = minsOfDay(ci) - shiftStart > cfg.grace_period_minutes;
              return (
                <div key={r.clock_in} className="flex items-center justify-between py-2 text-sm">
                  <span className="text-foreground">{format(ci, "EEE, MMM dd")}</span>
                  <span className="text-muted-foreground">
                    {format(ci, "hh:mm a")} – {r.clock_out ? format(new Date(r.clock_out), "hh:mm a") : "no clock-out"}
                  </span>
                  <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${!r.clock_out ? "bg-destructive/15 text-destructive" : isLate ? "bg-warning/15 text-warning" : "bg-success/15 text-success"}`}>
                    {!r.clock_out ? "Missing" : isLate ? "Late" : "On Time"}
                  </span>
                </div>
              );
            })}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

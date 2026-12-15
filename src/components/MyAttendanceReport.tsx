import { useMemo, useState } from "react";
import { format } from "date-fns";
import { CheckCircle, Clock, CalendarDays, AlertTriangle, Flame, Smartphone, Monitor } from "lucide-react";
import { REPORT_PRESETS, reportRange, type ReportPreset } from "@/lib/attendanceReportRange";

interface Cfg { shift_start: string; grace_period_minutes: number; half_day_threshold_minutes: number }

const fmtMin = (m: number) => format(new Date(2000, 0, 1, Math.floor(m / 60), m % 60), "hh:mm a");

/** Member's own punctuality report. Excludes working hours and the day-by-day list (Daily Logs has it). */
export default function MyAttendanceReport({ records, config }: { records: any[]; config: Cfg }) {
  const [preset, setPreset] = useState<ReportPreset>("this");

  const s = useMemo(() => {
    const [from, to] = reportRange(preset);
    const rows = records
      .filter((r) => { const d = new Date(r.clock_in); return d >= from && d < to; })
      .sort((a, b) => +new Date(a.clock_in) - +new Date(b.clock_in));
    const [sh, sm] = config.shift_start.split(":").map(Number);
    const shiftMin = sh * 60 + sm;
    let onTime = 0, late = 0, half = 0, mobile = 0, web = 0, inSum = 0, streak = 0, best = 0, earliest: number | null = null;
    const weekday = [0, 0, 0, 0, 0, 0, 0];
    for (const r of rows) {
      const ci = new Date(r.clock_in);
      const m = ci.getHours() * 60 + ci.getMinutes();
      inSum += m;
      earliest = earliest === null ? m : Math.min(earliest, m);
      if (r.platform === "mobile") mobile++; else if (r.platform === "web") web++;
      weekday[ci.getDay()]++;
      const dur = r.clock_out ? (new Date(r.clock_out).getTime() - ci.getTime()) / 60000 : null;
      let ok = false;
      if (dur !== null && dur < config.half_day_threshold_minutes) half++;
      else if (m - shiftMin > config.grace_period_minutes) late++;
      else { onTime++; ok = true; }
      streak = ok ? streak + 1 : 0;
      best = Math.max(best, streak);
    }
    const n = rows.length;
    const avg = n ? Math.round(inSum / n) : null;
    const tagged = mobile + web;
    return {
      n, onTime, late, half, mobile, web, tagged, streak, best,
      avgStr: avg === null ? "None" : fmtMin(avg),
      avgDelta: avg === null ? null : avg - shiftMin,
      earliestStr: earliest === null ? "None" : fmtMin(earliest),
      rate: n ? Math.round((onTime / n) * 100) : 0,
      weekday,
    };
  }, [records, config, preset]);

  const R = 52, C = 2 * Math.PI * R;
  const mood = s.rate >= 90 ? "Outstanding punctuality!" : s.rate >= 75 ? "Great rhythm. Keep it going." : s.rate >= 50 ? "Room to sharpen your mornings." : "A fresh start is one clock-in away.";
  const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const idx = [1, 2, 3, 4, 5, 6, 0];
  const maxDay = Math.max(1, ...s.weekday);

  const cards = [
    { label: "Avg. Clock-In", value: s.avgStr, sub: s.avgDelta === null ? `Shift ${config.shift_start.slice(0, 5)}` : s.avgDelta <= 0 ? `${-s.avgDelta} min before shift` : `${s.avgDelta} min after shift`, icon: Clock, tone: "text-primary bg-primary/15" },
    { label: "Days Present", value: String(s.n), sub: "in this period", icon: CalendarDays, tone: "text-accent-foreground bg-accent/60" },
    { label: "Late / Half Day", value: `${s.late} / ${s.half}`, sub: "days", icon: AlertTriangle, tone: "text-warning bg-warning/15" },
    { label: "Best Streak", value: `${s.best}`, sub: `on-time in a row, now ${s.streak}`, icon: Flame, tone: "text-success bg-success/15" },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {REPORT_PRESETS.map((p) => (
          <button key={p.key} onClick={() => setPreset(p.key)}
            className={`text-xs font-medium px-3 py-1.5 rounded-full border transition-all ${preset === p.key ? "bg-primary text-primary-foreground border-primary shadow-lg shadow-primary/30" : "border-border text-muted-foreground hover:text-foreground hover:border-primary/50"}`}>
            {p.label}
          </button>
        ))}
      </div>

      {/* Hero: on-time ring */}
      <div className="glow-card relative overflow-hidden rounded-2xl p-5 md:p-6 animate-fade-in">
        <div className="pointer-events-none absolute -top-16 -right-16 h-48 w-48 rounded-full bg-primary/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 -left-10 h-40 w-40 rounded-full bg-accent/15 blur-3xl" />
        <div className="relative flex flex-col sm:flex-row items-center gap-6">
          <div className="relative h-32 w-32 shrink-0 rounded-full"
            style={{
              background: "linear-gradient(145deg, hsl(var(--muted)), hsl(var(--card)))",
              boxShadow: "inset 0 3px 7px hsl(var(--foreground) / 0.12), inset 0 -3px 7px hsl(var(--background) / 0.6), 0 10px 22px -10px hsl(var(--primary) / 0.55)",
            }}>
            <svg viewBox="0 0 120 120" className="absolute inset-0 h-full w-full -rotate-90">
              <defs>
                <linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="hsl(var(--success))" />
                  <stop offset="55%" stopColor="hsl(var(--success))" stopOpacity="0.82" />
                  <stop offset="100%" stopColor="hsl(var(--primary))" />
                </linearGradient>
                <filter id="ringGlow" x="-30%" y="-30%" width="160%" height="160%">
                  <feDropShadow dx="0" dy="1.6" stdDeviation="1.8" floodColor="hsl(var(--primary))" floodOpacity="0.55" />
                </filter>
              </defs>
              {/* track groove */}
              <circle cx="60" cy="60" r={R} fill="none" stroke="hsl(var(--foreground) / 0.10)" strokeWidth="11" />
              <circle cx="60" cy="60" r={R} fill="none" stroke="hsl(var(--background) / 0.55)" strokeWidth="4" />
              {/* dark base of the arc for depth */}
              <circle cx="60" cy="60" r={R} fill="none" stroke="hsl(var(--foreground) / 0.25)" strokeWidth="10" strokeLinecap="round"
                strokeDasharray={C} strokeDashoffset={C - (C * s.rate) / 100} transform="translate(0,1.6)" />
              {/* main arc */}
              <circle cx="60" cy="60" r={R} fill="none" stroke="url(#ringGrad)" strokeWidth="9" strokeLinecap="round"
                strokeDasharray={C} strokeDashoffset={C - (C * s.rate) / 100} filter="url(#ringGlow)"
                style={{ transition: "stroke-dashoffset 900ms ease" }} />
              {/* top highlight on the arc */}
              <circle cx="60" cy="60" r={R + 1.8} fill="none" stroke="hsl(0 0% 100% / 0.35)" strokeWidth="1.8" strokeLinecap="round"
                strokeDasharray={C} strokeDashoffset={C - (C * Math.max(0, s.rate - 2)) / 100} />
            </svg>
            {/* glossy inner cap */}
            <div className="absolute inset-[14px] rounded-full flex flex-col items-center justify-center"
              style={{
                background: "linear-gradient(160deg, hsl(var(--card)), hsl(var(--muted) / 0.7))",
                boxShadow: "inset 0 1px 1px hsl(0 0% 100% / 0.18), 0 4px 10px -5px hsl(var(--foreground) / 0.35)",
              }}>
              <span className="text-3xl font-display font-bold text-foreground leading-none drop-shadow-sm">{s.rate}%</span>
              <span className="text-[10px] uppercase tracking-wider text-muted-foreground mt-1">On time</span>
            </div>
          </div>
          <div className="text-center sm:text-left space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">Your punctuality</p>
            <h3 className="text-xl md:text-2xl font-display font-bold text-foreground">{s.n ? mood : "No attendance in this period yet."}</h3>
            <p className="text-sm text-muted-foreground flex items-center justify-center sm:justify-start gap-1.5">
              <CheckCircle className="h-4 w-4 text-success" /> {s.onTime} of {s.n} days on time, earliest {s.earliestStr}
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {cards.map((c, i) => (
          <div key={c.label} className="glow-card rounded-xl p-3 md:p-4 animate-fade-in transition-transform hover:-translate-y-0.5"
            style={{ animationDelay: `${i * 70}ms`, animationFillMode: "both" }}>
            <div className={`h-8 w-8 rounded-lg flex items-center justify-center ${c.tone}`}><c.icon className="h-4 w-4" /></div>
            <p className="text-[11px] md:text-xs text-muted-foreground mt-3">{c.label}</p>
            <p className="text-lg md:text-2xl font-display font-bold text-foreground">{c.value}</p>
            <p className="text-[11px] text-muted-foreground">{c.sub}</p>
          </div>
        ))}
      </div>

      <div className="grid md:grid-cols-2 gap-3">
        <div className="glow-card rounded-xl p-4">
          <p className="text-xs font-medium text-muted-foreground mb-4">Attendance by weekday</p>
          <div className="flex items-end justify-between gap-2 h-28">
            {idx.map((d, i) => (
              <div key={d} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                <span className="text-[10px] text-muted-foreground">{s.weekday[d] || ""}</span>
                <div className="w-full rounded-md bg-gradient-to-t from-primary/60 to-primary transition-all duration-700"
                  style={{ height: `${(s.weekday[d] / maxDay) * 100}%`, minHeight: s.weekday[d] ? 6 : 2, opacity: s.weekday[d] ? 1 : 0.25 }} />
                <span className="text-[10px] text-muted-foreground">{days[i]}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="glow-card rounded-xl p-4">
          <p className="text-xs font-medium text-muted-foreground mb-4">Clock-in device</p>
          {s.tagged === 0 ? (
            <p className="text-sm text-muted-foreground">Device tags appear from new clock-ins onward.</p>
          ) : (
            <div className="space-y-4">
              {[
                { label: "Mobile", n: s.mobile, icon: Smartphone, bar: "bg-primary" },
                { label: "Web", n: s.web, icon: Monitor, bar: "bg-accent" },
              ].map((d) => {
                const pct = Math.round((d.n / s.tagged) * 100);
                return (
                  <div key={d.label}>
                    <div className="flex items-center justify-between text-sm mb-1.5">
                      <span className="flex items-center gap-2 text-foreground"><d.icon className="h-4 w-4 text-muted-foreground" />{d.label}</span>
                      <span className="font-semibold text-foreground">{pct}% <span className="text-xs font-normal text-muted-foreground">({d.n} days)</span></span>
                    </div>
                    <div className="h-2 rounded-full bg-muted overflow-hidden">
                      <div className={`h-full rounded-full ${d.bar} transition-all duration-700`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

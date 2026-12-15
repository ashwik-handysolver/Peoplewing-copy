import { useEffect, useMemo, useState } from "react";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend, Cell, ReferenceLine,
} from "recharts";
import { Users, Clock, TrendingUp, TrendingDown, Minus, Target, Settings2, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { useRole } from "@/hooks/useRole";
import { toast } from "@/hooks/use-toast";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface Goal {
  id: string;
  title: string;
  status: string;
  assignee_id: string;
  consumed_hours: number | null;
  estimated_hours: number | null;
  due_date: string;
  completed_at: string | null;
}
interface Member { id: string; full_name: string; }

interface Props {
  goals: Goal[];
  members: Member[];
}

const SETTING_KEY = "workload_monthly_target_hours";

function ymKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
function ymLabel(k: string) {
  const [y, m] = k.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" });
}
function shiftMonth(k: string, delta: number) {
  const [y, m] = k.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return ymKey(d);
}

export default function GoalWorkloadTab({ goals, members }: Props) {
  const { isAdmin } = useRole();
  const [scope, setScope] = useState<"all" | "completed">("all");
  const [monthKey, setMonthKey] = useState<string>(() => ymKey(new Date()));
  const [allMonths, setAllMonths] = useState(false);
  const [monthlyTarget, setMonthlyTarget] = useState<number | null>(null);
  const [settingOpen, setSettingOpen] = useState(false);
  const [targetDraft, setTargetDraft] = useState("");

  useEffect(() => {
    supabase
      .from("app_settings")
      .select("value")
      .eq("key", SETTING_KEY)
      .maybeSingle()
      .then(({ data }) => {
        const v = (data as any)?.value;
        const n = typeof v === "number" ? v : Number(v);
        setMonthlyTarget(Number.isFinite(n) && n > 0 ? n : null);
      });
  }, []);

  const filteredGoals = useMemo(() => {
    if (allMonths) return goals;
    return goals.filter((g) => {
      if (!g.due_date) return false;
      return g.due_date.slice(0, 7) === monthKey;
    });
  }, [goals, monthKey, allMonths]);

  const data = useMemo(() => {
    const memberMap = new Map(members.map((m) => [m.id, m.full_name]));
    const stats = new Map<string, {
      name: string;
      estimated: number;
      consumed: number;
      count: number;
      doneCount: number;
      tasks: { title: string; estimated: number; consumed: number }[];
    }>();

    for (const g of filteredGoals) {
      if (!memberMap.has(g.assignee_id)) continue;
      const isDone = g.status === "completed" || g.status === "pending_approval";
      if (scope === "completed" && !isDone) continue;

      const cur = stats.get(g.assignee_id) || {
        name: memberMap.get(g.assignee_id) || "Unknown",
        estimated: 0, consumed: 0, count: 0, doneCount: 0,
        tasks: [],
      };
      const est = Number(g.estimated_hours) || 0;
      const cons = Number(g.consumed_hours) || 0;
      cur.estimated += est;
      cur.consumed += cons;
      cur.count += 1;
      if (isDone) cur.doneCount += 1;
      if (est > 0 || cons > 0) {
        cur.tasks.push({ title: g.title || "Untitled goal", estimated: est, consumed: cons });
      }
      stats.set(g.assignee_id, cur);
    }
    return Array.from(stats.values())
      .filter((s) => s.estimated > 0 || s.consumed > 0)
      .map((s) => ({
        ...s,
        estimated: Math.round(s.estimated * 10) / 10,
        consumed: Math.round(s.consumed * 10) / 10,
        variance: Math.round((s.consumed - s.estimated) * 10) / 10,
        tasks: s.tasks
          .slice()
          .sort((a, b) => (b.consumed || 0) - (a.consumed || 0)),
      }))
      .sort((a, b) => b.estimated - a.estimated);
  }, [filteredGoals, members, scope]);

  const totals = useMemo(() => {
    const est = data.reduce((s, d) => s + d.estimated, 0);
    const cons = data.reduce((s, d) => s + d.consumed, 0);
    return { est: Math.round(est * 10) / 10, cons: Math.round(cons * 10) / 10, users: data.length };
  }, [data]);

  const showTarget = !allMonths && monthlyTarget != null && monthlyTarget > 0;

  const saveTarget = async () => {
    const n = Number(targetDraft);
    if (!Number.isFinite(n) || n < 0) {
      toast({ title: "Invalid target", description: "Enter a positive number of hours.", variant: "destructive" });
      return;
    }
    const { error } = await supabase
      .from("app_settings")
      .upsert({ key: SETTING_KEY, value: n as any }, { onConflict: "key" });
    if (error) {
      toast({ title: "Couldn't save", description: error.message, variant: "destructive" });
      return;
    }
    setMonthlyTarget(n > 0 ? n : null);
    setSettingOpen(false);
    toast({ title: "Monthly target updated" });
  };

  if (goals.length === 0) {
    return (
      <div className="rounded-2xl border border-border bg-card p-10 text-center text-muted-foreground">
        No goals yet. Create some to see workload insights.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Month + scope + settings */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1 rounded-full border border-border bg-card px-1 py-1">
            <button
              onClick={() => { setAllMonths(false); setMonthKey(shiftMonth(monthKey, -1)); }}
              className="p-1.5 rounded-full hover:bg-muted text-muted-foreground disabled:opacity-40"
              disabled={allMonths}
              aria-label="Previous month"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div className="min-w-[140px] text-center text-sm font-medium px-2">
              {allMonths ? "All time" : ymLabel(monthKey)}
            </div>
            <button
              onClick={() => { setAllMonths(false); setMonthKey(shiftMonth(monthKey, 1)); }}
              className="p-1.5 rounded-full hover:bg-muted text-muted-foreground disabled:opacity-40"
              disabled={allMonths}
              aria-label="Next month"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <button
            onClick={() => setAllMonths((v) => !v)}
            className={cn(
              "text-xs font-medium px-3 py-1.5 rounded-full border transition-colors",
              allMonths ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:text-foreground"
            )}
          >
            All time
          </button>
          {!allMonths && (
            <button
              onClick={() => setMonthKey(ymKey(new Date()))}
              className="text-xs font-medium px-3 py-1.5 rounded-full border border-border text-muted-foreground hover:text-foreground transition-colors"
            >
              This month
            </button>
          )}
        </div>
        <div className="flex items-center gap-2">
          <div className="flex gap-1 rounded-full border border-border p-1 bg-muted/40">
            {(["all", "completed"] as const).map((s) => (
              <button
                key={s}
                onClick={() => setScope(s)}
                className={cn(
                  "text-xs font-medium px-3 py-1 rounded-full transition-colors",
                  scope === s ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
                )}
              >
                {s === "all" ? "All goals" : "Completed only"}
              </button>
            ))}
          </div>
          {isAdmin && (
            <button
              onClick={() => { setTargetDraft(monthlyTarget != null ? String(monthlyTarget) : ""); setSettingOpen(true); }}
              className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-full border border-border text-muted-foreground hover:text-foreground transition-colors"
              title="Set monthly target"
            >
              <Settings2 className="h-3.5 w-3.5" />
              Target
            </button>
          )}
        </div>
      </div>

      {/* Summary */}
      <div className={cn("grid gap-2", showTarget ? "grid-cols-2 md:grid-cols-4" : "grid-cols-3")}>
        <StatCard icon={<Users className="h-4 w-4" />} label="Users tracked" value={totals.users.toString()} />
        <StatCard icon={<Clock className="h-4 w-4" />} label="Estimated hrs" value={totals.est.toString()} />
        <StatCard icon={<TrendingUp className="h-4 w-4" />} label="Actual hrs" value={totals.cons.toString()} />
        {showTarget && (
          <StatCard icon={<Target className="h-4 w-4" />} label="Target / user" value={`${monthlyTarget}h`} />
        )}
      </div>

      {/* Chart */}
      <div className="rounded-2xl border border-border bg-card p-4 md:p-6">
        <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
          <div>
            <h3 className="font-display font-bold text-foreground">Workload by user</h3>
            <p className="text-xs text-muted-foreground">
              {allMonths ? "Estimated vs actual hours consumed" : `Estimated vs actual — ${ymLabel(monthKey)}`}
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <LegendDot color="hsl(var(--primary))" label="Estimated" />
            <LegendDot color="hsl(280 80% 65%)" label="Actual" />
            {showTarget && <LegendDot color="hsl(var(--warning))" label="Target" />}
          </div>
        </div>
        {data.length === 0 ? (
          <div className="py-10 text-center text-sm text-muted-foreground">
            No hours logged yet for this scope.
          </div>
        ) : (
          <div style={{ width: "100%", height: Math.max(240, data.length * 44) }}>
            <ResponsiveContainer>
              <BarChart data={data} layout="vertical" margin={{ top: 8, right: 16, left: 8, bottom: 8 }}>
                <CartesianGrid horizontal={false} stroke="hsl(var(--border))" strokeDasharray="3 3" />
                <XAxis type="number" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                <YAxis
                  type="category"
                  dataKey="name"
                  stroke="hsl(var(--muted-foreground))"
                  fontSize={11}
                  width={110}
                  tick={{ fill: "hsl(var(--foreground))" }}
                />
                <Tooltip
                  cursor={{ fill: "hsl(var(--muted) / 0.4)" }}
                  content={<WorkloadTooltip showTarget={showTarget} monthlyTarget={monthlyTarget} />}
                />
                <Legend wrapperStyle={{ display: "none" }} />
                {showTarget && (
                  <ReferenceLine
                    x={monthlyTarget!}
                    stroke="hsl(var(--warning))"
                    strokeDasharray="4 4"
                    label={{ value: `Target ${monthlyTarget}h`, position: "top", fill: "hsl(var(--warning))", fontSize: 11 }}
                  />
                )}
                <Bar dataKey="estimated" fill="hsl(var(--primary))" radius={[4, 4, 4, 4]} barSize={12} />
                <Bar dataKey="consumed" radius={[4, 4, 4, 4]} barSize={12}>
                  {data.map((d, i) => {
                    const color =
                      d.estimated === 0 ? "hsl(280 80% 65%)" :
                      d.consumed > d.estimated * 1.1 ? "hsl(var(--destructive))" :
                      d.consumed < d.estimated * 0.9 ? "hsl(var(--success))" :
                      "hsl(280 80% 65%)";
                    return <Cell key={i} fill={color} />;
                  })}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Table */}
      <div className="rounded-2xl border border-border bg-card overflow-hidden">
        <div className="px-4 md:px-6 py-3 border-b border-border">
          <h3 className="font-display font-bold text-foreground">Details</h3>
          <p className="text-xs text-muted-foreground">
            Variance = actual − estimated. Efficiency &lt; 100% means under-budget.
            {showTarget && ` Target attainment compares actual hours to the ${monthlyTarget}h monthly target.`}
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-muted-foreground text-xs">
              <tr>
                <th className="text-left px-4 md:px-6 py-2 font-semibold">User</th>
                <th className="text-right px-3 py-2 font-semibold">Goals</th>
                <th className="text-right px-3 py-2 font-semibold">Done</th>
                <th className="text-right px-3 py-2 font-semibold">Est.</th>
                <th className="text-right px-3 py-2 font-semibold">Actual</th>
                <th className="text-right px-3 py-2 font-semibold">Variance</th>
                <th className="text-right px-3 py-2 font-semibold">Efficiency</th>
                {showTarget && <th className="text-right px-4 md:px-6 py-2 font-semibold">Target</th>}
              </tr>
            </thead>
            <tbody>
              {data.map((d) => {
                const eff = d.estimated > 0 ? Math.round((d.consumed / d.estimated) * 100) : null;
                const trend = d.variance > 0.5
                  ? <TrendingUp className="h-3.5 w-3.5 text-destructive" />
                  : d.variance < -0.5
                    ? <TrendingDown className="h-3.5 w-3.5 text-success" />
                    : <Minus className="h-3.5 w-3.5 text-muted-foreground" />;
                const targetPct = showTarget ? Math.round((d.consumed / monthlyTarget!) * 100) : null;
                return (
                  <tr key={d.name} className="border-t border-border hover:bg-muted/30">
                    <td className="px-4 md:px-6 py-2.5 font-medium text-foreground">{d.name}</td>
                    <td className="px-3 py-2.5 text-right text-muted-foreground">{d.count}</td>
                    <td className="px-3 py-2.5 text-right text-muted-foreground">{d.doneCount}</td>
                    <td className="px-3 py-2.5 text-right">{d.estimated}</td>
                    <td className="px-3 py-2.5 text-right">{d.consumed}</td>
                    <td className={cn(
                      "px-3 py-2.5 text-right font-medium",
                      d.variance > 0.5 ? "text-destructive" : d.variance < -0.5 ? "text-success" : "text-muted-foreground"
                    )}>
                      <span className="inline-flex items-center gap-1 justify-end">
                        {trend}{d.variance > 0 ? "+" : ""}{d.variance}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold">
                      {eff === null ? <span className="text-muted-foreground">—</span> : `${eff}%`}
                    </td>
                    {showTarget && (
                      <td className={cn(
                        "px-4 md:px-6 py-2.5 text-right font-semibold",
                        targetPct! >= 100 ? "text-success" : targetPct! >= 75 ? "text-foreground" : "text-warning"
                      )}>
                        {targetPct}%
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <Dialog open={settingOpen} onOpenChange={setSettingOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Monthly workload target</DialogTitle>
          </DialogHeader>
          <div className="space-y-2 pt-2">
            <Label htmlFor="target-hours">Target hours per user / month</Label>
            <Input
              id="target-hours"
              type="number"
              min={0}
              step="0.5"
              value={targetDraft}
              onChange={(e) => setTargetDraft(e.target.value)}
              placeholder="e.g. 160"
            />
            <p className="text-xs text-muted-foreground">
              Applied to all users. Set to 0 to disable.
            </p>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setSettingOpen(false)}>Cancel</Button>
            <Button onClick={saveTarget}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function WorkloadTooltip({ active, payload, label, showTarget, monthlyTarget }: any) {
  if (!active || !payload || !payload.length) return null;
  const row = payload[0]?.payload;
  if (!row) return null;
  const tasks: { title: string; estimated: number; consumed: number }[] = row.tasks || [];
  return (
    <div className="rounded-xl border border-border bg-card p-3 shadow-lg max-w-xs">
      <p className="text-sm font-semibold text-foreground mb-1">{label}</p>
      <div className="flex items-center gap-3 text-xs text-muted-foreground mb-2">
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full" style={{ background: "hsl(var(--primary))" }} />
          Est. {row.estimated}h
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full" style={{ background: "hsl(280 80% 65%)" }} />
          Actual {row.consumed}h
        </span>
        {showTarget && monthlyTarget != null && (
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full" style={{ background: "hsl(var(--warning))" }} />
            Target {monthlyTarget}h
          </span>
        )}
      </div>
      {tasks.length > 0 && (
        <div className="border-t border-border pt-2 space-y-1.5">
          <p className="text-[10px] uppercase tracking-wide text-muted-foreground font-semibold">Tasks</p>
          <div className="max-h-40 overflow-y-auto pr-1 space-y-1.5">
            {tasks.map((t: any, i: number) => (
              <div key={i} className="flex items-start justify-between gap-3 text-xs">
                <span className="text-foreground leading-tight line-clamp-2 flex-1">{t.title}</span>
                <span className="shrink-0 text-muted-foreground tabular-nums">
                  {t.consumed > 0 ? `${t.consumed}h` : "—"}
                  {t.estimated > 0 ? <span className="text-muted-foreground/70"> / {t.estimated}h</span> : null}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-card p-3">
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">{icon}{label}</div>
      <div className="text-xl font-display font-bold text-foreground mt-0.5">{value}</div>
    </div>
  );
}

function LegendDot({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="h-2.5 w-2.5 rounded-full" style={{ background: color }} />
      {label}
    </span>
  );
}

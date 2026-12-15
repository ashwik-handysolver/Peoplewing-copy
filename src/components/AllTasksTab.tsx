import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { CheckCircle2, Circle, Clock, ListChecks, Target, Timer } from "lucide-react";
import { fmtHours } from "@/lib/focusTasks";

interface Member { id: string; full_name: string }

interface TaskRow {
  id: string;
  user_id: string;
  title: string;
  due_date: string | null;
  completed: boolean;
  completed_at: string | null;
  created_at: string;
  goal_id: string | null;
  estimated_hours: number | null;
  actual_hours: number | null;
}

interface Props {
  members: Member[];
  goalTitles: Record<string, string>;
}

const PAGE_SIZE = 20;

export default function AllTasksTab({ members, goalTitles }: Props) {
  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [userFilter, setUserFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "completed">("all");
  const [page, setPage] = useState(1);

  useEffect(() => {
    (async () => {
      setLoading(true);
      const { data } = await supabase
        .from("focus_tasks" as any)
        .select("id, user_id, title, due_date, completed, completed_at, created_at, goal_id, estimated_hours, actual_hours")
        .order("created_at", { ascending: false })
        .limit(1000);
      setTasks(((data as any) || []) as TaskRow[]);
      setLoading(false);
    })();
  }, []);

  const activeMemberIds = useMemo(() => new Set(members.map((m) => m.id)), [members]);

  const nameMap = useMemo(
    () => Object.fromEntries(members.map((m) => [m.id, m.full_name])) as Record<string, string>,
    [members],
  );

  const filtered = useMemo(
    () =>
      tasks.filter(
        (t) =>
          activeMemberIds.has(t.user_id) &&
          (userFilter === "all" || t.user_id === userFilter) &&
          (statusFilter === "all" || (statusFilter === "completed" ? t.completed : !t.completed)),
      ),
    [tasks, activeMemberIds, userFilter, statusFilter],
  );

  useEffect(() => { setPage(1); }, [userFilter, statusFilter]);

  const stats = useMemo(() => {
    const done = filtered.filter((t) => t.completed);
    const est = filtered.reduce((s, t) => s + Number(t.estimated_hours || 0), 0);
    const act = done.reduce((s, t) => s + Number(t.actual_hours || 0), 0);
    return { total: filtered.length, done: done.length, active: filtered.length - done.length, est, act };
  }, [filtered]);

  // Per-member rollup
  const byMember = useMemo(() => {
    const map = new Map<string, { total: number; done: number; est: number; act: number }>();
    filtered.forEach((t) => {
      const e = map.get(t.user_id) || { total: 0, done: 0, est: 0, act: 0 };
      e.total += 1;
      e.est += Number(t.estimated_hours || 0);
      if (t.completed) { e.done += 1; e.act += Number(t.actual_hours || 0); }
      map.set(t.user_id, e);
    });
    return Array.from(map.entries())
      .map(([id, v]) => ({ id, name: nameMap[id] || "Unknown", ...v }))
      .sort((a, b) => b.total - a.total);
  }, [filtered, nameMap]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paged = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const statCards = [
    { label: "Total tasks", value: stats.total, icon: ListChecks },
    { label: "Completed", value: stats.done, icon: CheckCircle2 },
    { label: "Active", value: stats.active, icon: Circle },
    { label: "Est. hours", value: `${stats.est.toFixed(1)}h`, icon: Timer },
    { label: "Actual hours", value: `${stats.act.toFixed(1)}h`, icon: Clock },
  ];

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="flex gap-2 flex-wrap items-center">
        <Select value={userFilter} onValueChange={setUserFilter}>
          <SelectTrigger className="h-9 w-[190px] text-xs"><SelectValue placeholder="All members" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All members</SelectItem>
            {members.map((m) => <SelectItem key={m.id} value={m.id}>{m.full_name}</SelectItem>)}
          </SelectContent>
        </Select>
        <div className="flex rounded-full border border-border p-1">
          {(["all", "active", "completed"] as const).map((s) => (
            <button key={s} onClick={() => setStatusFilter(s)}
              className={cn("text-xs px-3 py-1 rounded-full capitalize transition-colors",
                statusFilter === s ? "bg-primary text-primary-foreground" : "text-muted-foreground")}>
              {s}
            </button>
          ))}
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {statCards.map((s) => (
          <div key={s.label} className="rounded-2xl border border-border bg-card p-4">
            <div className="flex items-center gap-2 text-muted-foreground">
              <s.icon className="h-3.5 w-3.5" />
              <span className="text-[11px]">{s.label}</span>
            </div>
            <p className="text-xl font-display font-bold text-foreground mt-1">{s.value}</p>
          </div>
        ))}
      </div>

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading tasks…</p>
      ) : (
        <>
          {/* Per member rollup */}
          {byMember.length > 1 && (
            <div className="rounded-2xl border border-border bg-card overflow-hidden">
              <p className="text-xs font-semibold text-foreground px-4 py-3 border-b border-border">By member</p>
              <div className="divide-y divide-border">
                {byMember.map((m) => {
                  const pct = m.total ? Math.round((m.done / m.total) * 100) : 0;
                  return (
                    <div key={m.id} className="px-4 py-3 flex items-center gap-3 flex-wrap">
                      <span className="text-sm text-foreground font-medium min-w-[140px] flex-1 truncate">{m.name}</span>
                      <div className="h-2 rounded-full bg-muted overflow-hidden w-full sm:w-40">
                        <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="text-[11px] text-muted-foreground w-20">{m.done}/{m.total} done</span>
                      <span className="text-[11px] text-muted-foreground">Est {m.est.toFixed(1)}h · Actual {m.act.toFixed(1)}h</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Task list */}
          {filtered.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border p-10 text-center">
              <ListChecks className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
              <p className="text-sm text-muted-foreground">No tasks match these filters.</p>
            </div>
          ) : (
            <div className="rounded-2xl border border-border bg-card divide-y divide-border overflow-hidden">
              {paged.map((t) => (
                <div key={t.id} className="p-4 flex items-start gap-3">
                  {t.completed
                    ? <CheckCircle2 className="h-4 w-4 text-success mt-0.5 shrink-0" />
                    : <Circle className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />}
                  <div className="min-w-0 flex-1">
                    <p className={cn("text-sm text-foreground break-words leading-snug", t.completed && "line-through text-muted-foreground")}>
                      {t.title}
                    </p>
                    <div className="flex items-center gap-2 mt-1.5 flex-wrap text-[11px] text-muted-foreground">
                      <span className="font-medium text-foreground/80">{nameMap[t.user_id] || "Unknown"}</span>
                      {t.goal_id && goalTitles[t.goal_id] && (
                        <span className="flex items-center gap-1 px-1.5 py-0.5 rounded-full border border-primary/25 text-primary bg-primary/10">
                          <Target className="h-3 w-3" /> {goalTitles[t.goal_id]}
                        </span>
                      )}
                      <span>Created {format(new Date(t.created_at), "MMM dd")}</span>
                      {t.due_date && <span>Due {format(new Date(t.due_date), "MMM dd")}</span>}
                      {t.completed && t.completed_at && <span>Done {format(new Date(t.completed_at), "MMM dd")}</span>}
                    </div>
                  </div>
                  <div className="text-right text-[11px] shrink-0">
                    {t.estimated_hours != null && <p className="text-muted-foreground">Est {fmtHours(t.estimated_hours)}</p>}
                    {t.completed && t.actual_hours != null && <p className="text-foreground font-medium">Actual {fmtHours(t.actual_hours)}</p>}
                  </div>
                </div>
              ))}
            </div>
          )}

          {filtered.length > PAGE_SIZE && (
            <div className="flex items-center justify-between pt-1">
              <p className="text-xs text-muted-foreground">
                Showing {(currentPage - 1) * PAGE_SIZE + 1}-{Math.min(currentPage * PAGE_SIZE, filtered.length)} of {filtered.length}
              </p>
              <div className="flex items-center gap-1">
                <Button variant="outline" size="sm" className="h-8" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Previous</Button>
                <span className="text-xs text-muted-foreground px-2">Page {currentPage} of {totalPages}</span>
                <Button variant="outline" size="sm" className="h-8" disabled={currentPage === totalPages} onClick={() => setPage(currentPage + 1)}>Next</Button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import {
  format, isPast, isToday, differenceInDays,
  startOfMonth, endOfMonth, eachDayOfInterval, startOfWeek, endOfWeek, isSameMonth, isSameDay, addMonths, subMonths,
} from "date-fns";
import { Target, CheckCircle2, Circle, Trophy, Clock, AlertCircle, ChevronLeft, ChevronRight, List, CalendarDays, LayoutGrid, ListChecks, Timer, CircleX } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { getGoalOutcome, outcomeStyles } from "@/lib/goalStatus";
import { fmtHours, invalidateMyAssignedGoals } from "@/lib/focusTasks";

interface Goal {
  id: string;
  title: string;
  description: string | null;
  due_date: string;
  priority: string;
  status: string;
  created_by: string;
  completed_at: string | null;
  project_id: string | null;
  consumed_hours: number | null;
  estimated_hours: number | null;
}

interface Project { id: string; name: string; color: string; }

const priorityStyles: Record<string, string> = {
  high: "bg-destructive/15 text-destructive border-destructive/30",
  medium: "bg-warning/15 text-warning border-warning/30",
  low: "bg-primary/15 text-primary border-primary/30",
};

const priorityDot: Record<string, string> = {
  high: "hsl(var(--destructive))",
  medium: "hsl(var(--warning))",
  low: "hsl(var(--primary))",
};

export default function MyGoals() {
  const { user } = useAuth();
  const [goals, setGoals] = useState<Goal[]>([]);
  const [creators, setCreators] = useState<Record<string, string>>({});
  const [projects, setProjects] = useState<Record<string, Project>>({});
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"all" | "active" | "completed" | "not_completed">("active");
  const [view, setView] = useState<"list" | "grid" | "calendar">("grid");
  const [calMonth, setCalMonth] = useState<Date>(new Date());
  const [selectedDay, setSelectedDay] = useState<Date | null>(null);
  const [page, setPage] = useState(1);
  const [expandedDesc, setExpandedDesc] = useState<Set<string>>(new Set());
  const [taskCounts, setTaskCounts] = useState<Record<string, number>>({});
  const [taskDialog, setTaskDialog] = useState<{
    open: boolean;
    goalId: string;
    title: string;
    tasks: { id: string; title: string; completed: boolean; completed_at: string | null; created_at: string; estimated_hours: number | null; actual_hours: number | null }[];
  }>({ open: false, goalId: "", title: "", tasks: [] });
  const PAGE_SIZE = 12;

  const toggleDesc = (id: string) => {
    setExpandedDesc((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const loadTaskCounts = async (goalIds: string[]) => {
    if (!goalIds.length) { setTaskCounts({}); return; }
    const { data } = await supabase
      .from("focus_tasks" as any)
      .select("goal_id")
      .in("goal_id", goalIds);
    const counts: Record<string, number> = {};
    (data || []).forEach((t: any) => {
      if (t.goal_id) counts[t.goal_id] = (counts[t.goal_id] || 0) + 1;
    });
    setTaskCounts(counts);
  };

  const openTaskDialog = async (g: Goal) => {
    const { data } = await supabase
      .from("focus_tasks" as any)
      .select("id, title, completed, completed_at, created_at, estimated_hours, actual_hours")
      .eq("goal_id", g.id)
      .order("completed", { ascending: true })
      .order("created_at", { ascending: false });
    setTaskDialog({
      open: true,
      goalId: g.id,
      title: g.title,
      tasks: ((data as any) || []) as any[],
    });
  };

  const load = async () => {
    if (!user) return;
    setLoading(true);
    const { data } = await supabase
      .from("goals")
      .select("id, title, description, due_date, priority, status, created_by, completed_at, project_id, consumed_hours, estimated_hours")
      .eq("assignee_id", user.id)
      .order("status", { ascending: true })
      .order("due_date", { ascending: true });
    const list = (data as Goal[]) || [];
    setGoals(list);
    loadTaskCounts(list.map((g) => g.id));

    const ids = Array.from(new Set(list.map((g) => g.created_by)));
    if (ids.length) {
      const { data: profs } = await supabase.from("profiles").select("id, full_name").in("id", ids);
      const map: Record<string, string> = {};
      (profs || []).forEach((p: any) => { map[p.id] = p.full_name; });
      setCreators(map);
    }

    const projIds = Array.from(new Set(list.map((g) => g.project_id).filter(Boolean) as string[]));
    if (projIds.length) {
      const { data: ps } = await supabase.from("projects").select("id, name, color").in("id", projIds);
      const map: Record<string, Project> = {};
      (ps || []).forEach((p: any) => { map[p.id] = p; });
      setProjects(map);
    }
    setLoading(false);
  };

  useEffect(() => { load(); }, [user]);

  const toggle = async (g: Goal) => {
    if (g.status === "completed" || g.status === "not_completed") {
      return;
    }
    if (g.status === "pending_approval") {
      await supabase.from("goals").update({
        status: "in_progress",
        completed_at: null,
      } as any).eq("id", g.id);
      if (user) invalidateMyAssignedGoals(user.id);
      load();
      return;
    }
    await supabase.from("goals").update({
      status: "pending_approval",
      completed_at: new Date().toISOString(),
    } as any).eq("id", g.id);
    if (user) invalidateMyAssignedGoals(user.id);
    load();
  };

  const filtered = goals.filter((g) => {
    if (filter === "all") return true;
    if (filter === "active") return g.status !== "completed" && g.status !== "not_completed";
    return g.status === filter;
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pagedFiltered = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  useEffect(() => { setPage(1); }, [filter, view]);

  const completed = goals.filter((g) => g.status === "completed").length;
  const notCompleted = goals.filter((g) => g.status === "not_completed").length;
  const total = goals.length;
  const pct = total === 0 ? 0 : Math.round((completed / total) * 100);
  const overdue = goals.filter((g) => g.status !== "completed" && g.status !== "not_completed" && isPast(new Date(g.due_date)) && !isToday(new Date(g.due_date))).length;

  // Calendar grid
  const calendarDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(calMonth), { weekStartsOn: 1 });
    const end = endOfWeek(endOfMonth(calMonth), { weekStartsOn: 1 });
    return eachDayOfInterval({ start, end });
  }, [calMonth]);

  const goalsByDate = useMemo(() => {
    const map: Record<string, Goal[]> = {};
    goals.forEach((g) => {
      const key = g.due_date;
      if (!map[key]) map[key] = [];
      map[key].push(g);
    });
    return map;
  }, [goals]);

  const selectedDayGoals = selectedDay ? goalsByDate[format(selectedDay, "yyyy-MM-dd")] || [] : [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-display font-bold text-foreground">My Goals</h1>
        <p className="text-xs sm:text-sm text-muted-foreground mt-1">Track and complete the goals assigned to you.</p>
      </div>

      {/* Hero overview */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="md:col-span-2 relative rounded-2xl overflow-hidden border border-border bg-card p-6 shadow-xl">
          <div className="absolute inset-0 opacity-30 pointer-events-none"
            style={{ background: "radial-gradient(circle at top right, hsl(var(--primary) / 0.3), transparent 60%)" }} />
          <div className="relative">
            <div className="flex items-center gap-3 mb-4">
              <div className="h-12 w-12 rounded-xl bg-primary/15 flex items-center justify-center">
                <Trophy className="h-6 w-6 text-primary" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Overall Completion</p>
                <p className="text-3xl font-display font-bold text-foreground">{pct}%</p>
              </div>
            </div>
            <div className="h-3 rounded-full bg-muted overflow-hidden">
              <div className="h-full rounded-full transition-all duration-700"
                style={{ width: `${pct}%`, background: "linear-gradient(90deg, hsl(var(--primary)), hsl(280 80% 65%))" }} />
            </div>
            <div className="flex gap-4 mt-4 text-xs text-muted-foreground">
              <span><b className="text-foreground">{completed}</b> completed</span>
              <span><b className="text-foreground">{total - completed - notCompleted}</b> in progress</span>
              {notCompleted > 0 && <span className="text-destructive font-semibold">{notCompleted} not completed</span>}
              {overdue > 0 && <span className="text-destructive font-semibold">{overdue} overdue</span>}
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-6 flex flex-col justify-center">
          <p className="text-sm text-muted-foreground mb-1">Total Goals</p>
          <p className="text-4xl font-display font-bold text-foreground">{total}</p>
          <p className="text-xs text-muted-foreground mt-2">Keep pushing forward, one goal at a time.</p>
        </div>
      </div>

      {/* View toggle */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        {view !== "calendar" ? (
          <div className="flex gap-2">
            {(["all", "active", "completed", "not_completed"] as const).map((f) => (
              <button key={f} onClick={() => setFilter(f)}
                className={cn("text-xs font-medium px-3 py-1.5 rounded-full border transition-colors capitalize",
                  filter === f ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:text-foreground")}>
                {f === "not_completed" ? "Not Completed" : f}
              </button>
            ))}
          </div>
        ) : <div />}
        <div className="flex rounded-full border border-border p-1">
          <button onClick={() => setView("list")}
            className={cn("text-xs px-3 py-1 rounded-full flex items-center gap-1.5", view === "list" ? "bg-primary text-primary-foreground" : "text-muted-foreground")}>
            <List className="h-3.5 w-3.5" /> List
          </button>
          <button onClick={() => setView("grid")}
            className={cn("text-xs px-3 py-1 rounded-full flex items-center gap-1.5", view === "grid" ? "bg-primary text-primary-foreground" : "text-muted-foreground")}>
            <LayoutGrid className="h-3.5 w-3.5" /> Grid
          </button>
          <button onClick={() => setView("calendar")}
            className={cn("text-xs px-3 py-1 rounded-full flex items-center gap-1.5", view === "calendar" ? "bg-primary text-primary-foreground" : "text-muted-foreground")}>
            <CalendarDays className="h-3.5 w-3.5" /> Calendar
          </button>
        </div>
      </div>

      {view === "calendar" ? (
        <div className="rounded-2xl border border-border bg-card p-4 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-display font-semibold text-foreground">{format(calMonth, "MMMM yyyy")}</h3>
            <div className="flex gap-1">
              <Button variant="ghost" size="sm" className="h-8 w-8 p-0" onClick={() => setCalMonth(subMonths(calMonth, 1))}><ChevronLeft className="h-4 w-4" /></Button>
              <Button variant="ghost" size="sm" className="h-8 px-2 text-xs" onClick={() => { setCalMonth(new Date()); setSelectedDay(new Date()); }}>Today</Button>
              <Button variant="ghost" size="sm" className="h-8 w-8 p-0" onClick={() => setCalMonth(addMonths(calMonth, 1))}><ChevronRight className="h-4 w-4" /></Button>
            </div>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-medium text-muted-foreground mb-2">
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d}>{d}</div>)}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {calendarDays.map((day) => {
              const key = format(day, "yyyy-MM-dd");
              const dayGoals = goalsByDate[key] || [];
              const inMonth = isSameMonth(day, calMonth);
              const today = isToday(day);
              const isSelected = selectedDay && isSameDay(day, selectedDay);
              const hasOverdue = dayGoals.some((g) => g.status !== "completed" && g.status !== "not_completed" && isPast(day) && !isToday(day));
              return (
                <button key={key} onClick={() => setSelectedDay(day)}
                  className={cn(
                    "min-h-[72px] sm:min-h-[88px] rounded-lg border p-1.5 flex flex-col items-stretch justify-start gap-1 transition-all relative text-left overflow-hidden",
                    inMonth ? "bg-background border-border hover:border-primary/40" : "bg-muted/30 border-transparent opacity-40",
                    today && "ring-1 ring-primary",
                    isSelected && "border-primary bg-primary/5",
                    hasOverdue && "border-destructive/40",
                  )}>
                  <span className={cn("text-[11px] font-semibold leading-none", today ? "text-primary" : "text-foreground")}>{format(day, "d")}</span>
                  {dayGoals.length > 0 && (
                    <div className="flex flex-col gap-0.5 mt-0.5">
                      {dayGoals.slice(0, 2).map((g) => {
                        const isDone = g.status === "completed";
                        const color = isDone ? "hsl(var(--success))" : priorityDot[g.priority];
                        return (
                          <div key={g.id}
                            className={cn("flex items-center gap-1 rounded px-1 py-0.5 text-[9px] sm:text-[10px] font-medium truncate border",
                              isDone && "line-through opacity-70")}
                            style={{ background: `${color}1f`, borderColor: `${color}55` }}
                            title={g.title}>
                            <span className="h-1.5 w-1.5 rounded-full shrink-0" style={{ background: color }} />
                            <span className="truncate text-foreground/90">{g.title}</span>
                          </div>
                        );
                      })}
                      {dayGoals.length > 2 && (
                        <span className="text-[9px] text-muted-foreground px-1">+{dayGoals.length - 2} more</span>
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Legend */}
          <div className="flex gap-3 mt-4 text-[10px] text-muted-foreground flex-wrap">
            <span className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-destructive" /> High</span>
            <span className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-warning" /> Medium</span>
            <span className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-primary" /> Low</span>
            <span className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-success" /> Done</span>
          </div>

          {/* Selected day list */}
          {selectedDay && (
            <div className="mt-6 border-t border-border pt-4">
              <p className="text-sm font-medium text-foreground mb-3">
                Due on {format(selectedDay, "EEEE, MMM dd")}
                <span className="text-muted-foreground font-normal ml-2">({selectedDayGoals.length})</span>
              </p>
              {selectedDayGoals.length === 0 ? (
                <p className="text-xs text-muted-foreground">Nothing due on this day.</p>
              ) : (
                <div className="space-y-2">
                  {selectedDayGoals.map((g) => {
                    const proj = g.project_id ? projects[g.project_id] : null;
                    return (
                      <div key={g.id} className="flex items-center gap-2 p-2 rounded-lg border border-border bg-background">
                        <button onClick={() => toggle(g)}>
                          {g.status === "completed" ? <CheckCircle2 className="h-4 w-4 text-success" />
                            : g.status === "not_completed" ? <CircleX className="h-4 w-4 text-destructive" />
                            : <Circle className="h-4 w-4 text-muted-foreground" />}
                        </button>
                        <span className={cn("text-xs flex-1 truncate", g.status === "completed" && "line-through text-muted-foreground")}>{g.title}</span>
                        {proj && <span className="text-[9px] px-1 py-0.5 rounded" style={{ background: `${proj.color}20`, color: proj.color }}>{proj.name}</span>}
                        <span className={cn("text-[9px] font-semibold px-1 rounded border", priorityStyles[g.priority])}>{g.priority[0].toUpperCase()}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      ) : loading ? (
        <p className="text-sm text-muted-foreground">Loading...</p>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-10 text-center">
          <Target className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
          <p className="text-sm text-muted-foreground">No goals here yet.</p>
        </div>
      ) : (
        <div className={cn(view === "grid" ? "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4" : "space-y-3")}>
          {pagedFiltered.map((g) => {
            const due = new Date(g.due_date);
            const isOverdue = g.status !== "completed" && g.status !== "not_completed" && isPast(due) && !isToday(due);
            const daysLeft = differenceInDays(due, new Date());
            const done = g.status === "completed";
            const proj = g.project_id ? projects[g.project_id] : null;
            return (
              <div key={g.id}
                className={cn("group relative rounded-2xl border bg-card/60 backdrop-blur-sm p-5 transition-all duration-300",
                  done ? "border-success/20 opacity-75" : isOverdue ? "border-destructive/20" : "border-border hover:border-primary/25 hover:bg-card")}>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <button onClick={() => toggle(g)} className="shrink-0 mt-0.5" title={g.status === "pending_approval" ? "Awaiting approval — click to reopen" : undefined}>
                      {done ? <CheckCircle2 className="h-4 w-4 text-success" />
                        : g.status === "not_completed" ? <CircleX className="h-4 w-4 text-destructive" />
                        : g.status === "pending_approval" ? <Clock className="h-4 w-4 text-warning" />
                        : <Circle className="h-4 w-4 text-muted-foreground hover:text-primary transition-colors" />}
                    </button>
                    <p className={cn("font-medium text-sm text-foreground leading-snug", done && "line-through text-muted-foreground")}>{g.title}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 mt-3 flex-wrap">
                  <span className={cn("text-[10px] font-semibold px-2 py-0.5 rounded-full border", priorityStyles[g.priority])}>
                    {g.priority}
                  </span>
                  {(() => {
                    const outcome = getGoalOutcome(g);
                    if (outcome === "active") return null;
                    const s = outcomeStyles[outcome];
                    return (
                      <span className={cn("text-[10px] font-semibold px-2 py-0.5 rounded-full border", s.className)}>
                        {s.label}
                      </span>
                    );
                  })()}
                  {proj && (
                    <span className="text-[10px] font-medium px-2 py-0.5 rounded-full border flex items-center gap-1"
                      style={{ borderColor: `${proj.color}30`, color: proj.color, background: `${proj.color}12` }}>
                      <span className="h-1.5 w-1.5 rounded-full" style={{ background: proj.color }} />
                      {proj.name}
                    </span>
                  )}
                </div>
                {g.description && (
                  <button
                    type="button"
                    onClick={() => toggleDesc(g.id)}
                    className="text-left w-full mt-3 group/desc"
                  >
                    <p className={cn(
                      "text-xs text-muted-foreground leading-relaxed transition-all",
                      view === "grid" && !expandedDesc.has(g.id) ? "line-clamp-2" : "line-clamp-none"
                    )}>
                      {g.description}
                    </p>
                    {view === "grid" && (
                      <span className="text-[10px] text-primary mt-1 inline-flex items-center gap-0.5 group-hover/desc:underline">
                        {expandedDesc.has(g.id) ? "Show less" : "Show more"}
                      </span>
                    )}
                  </button>
                )}
                <div className="mt-4 pt-3 border-t border-border/50 flex items-center justify-between">
                  <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {done ? `Completed ${g.completed_at ? format(new Date(g.completed_at), "MMM dd") : ""}` :
                        isOverdue ? <span className="text-destructive font-semibold flex items-center gap-1"><AlertCircle className="h-3 w-3" /> Overdue</span> :
                        daysLeft === 0 ? "Due today" :
                        daysLeft === 1 ? "Due tomorrow" :
                        `Due ${format(due, "MMM dd")}`}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => openTaskDialog(g)}
                      className={cn(
                        "inline-flex items-center gap-1 text-[11px] font-medium px-2 py-1 rounded-full border transition-colors",
                        taskCounts[g.id] ? "border-primary/30 bg-primary/10 text-primary hover:bg-primary/15" : "border-border text-muted-foreground hover:text-foreground"
                      )}
                      title={taskCounts[g.id] ? `${taskCounts[g.id]} task${taskCounts[g.id] === 1 ? "" : "s"}` : "No tasks"}
                    >
                      <ListChecks className="h-3 w-3" />
                      {taskCounts[g.id] || 0}
                    </button>
                    {(g.estimated_hours != null || (done && g.consumed_hours != null)) && (
                      <span className="flex items-center gap-1 text-[11px] font-medium text-foreground">
                        <Clock className="h-3 w-3 text-muted-foreground" />
                        {done
                          ? g.consumed_hours != null
                            ? `${g.consumed_hours}${g.estimated_hours != null ? ` / ${g.estimated_hours}` : ""}h`
                            : `${g.estimated_hours}h`
                          : `Est. ${g.estimated_hours}h`}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {view !== "calendar" && filtered.length > PAGE_SIZE && (
        <div className="flex items-center justify-between pt-2">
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

      {/* Task list dialog */}
      <Dialog open={taskDialog.open} onOpenChange={(o) => setTaskDialog((d) => ({ ...d, open: o }))}>
        <DialogContent className="sm:max-w-lg max-h-[80vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="leading-snug">Tasks for &quot;{taskDialog.title}&quot;</DialogTitle>
          </DialogHeader>
          <div className="flex-1 overflow-y-auto py-2 pr-1">
            {taskDialog.tasks.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-6">No tasks linked to this goal yet.</p>
            ) : (
              <div className="space-y-2">
                {taskDialog.tasks.map((t) => (
                  <div key={t.id} className="flex items-start gap-3 p-3 rounded-xl border border-border bg-card/60">
                    {t.completed ? (
                      <CheckCircle2 className="h-4 w-4 text-success shrink-0 mt-0.5" />
                    ) : (
                      <Circle className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                    )}
                    <div className="flex-1 min-w-0">
                      <p className={cn("text-sm font-medium", t.completed && "line-through text-muted-foreground")}>{t.title}</p>
                      <div className="flex items-center gap-3 mt-1 text-[11px] text-muted-foreground flex-wrap">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {t.completed ? "Completed" : "Created"} {format(new Date(t.completed ? t.completed_at : t.created_at), "MMM dd, yyyy")}
                        </span>
                        {(t.estimated_hours != null || t.actual_hours != null) && (
                          <span className="inline-flex items-center gap-1">
                            <Timer className="h-3 w-3" />
                            {t.actual_hours != null ? `${fmtHours(t.actual_hours)}` : "—"}
                            {t.estimated_hours != null ? <span>/ {fmtHours(t.estimated_hours)}</span> : null}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTaskDialog((d) => ({ ...d, open: false }))}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

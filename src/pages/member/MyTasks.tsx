import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { format, isPast, isToday, parseISO } from "date-fns";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import TaskCompleteDialog from "@/components/TaskCompleteDialog";
import {
  ListChecks, Plus, Check, Trash2, Calendar as CalendarIcon, Target, Timer, X,
} from "lucide-react";
import {
  FocusTask, GoalOption, fetchAssignedGoals, fetchTasks, fmtHours, isOpenGoal,
} from "@/lib/focusTasks";

type Filter = "active" | "completed" | "all";

export default function MyTasks() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [tasks, setTasks] = useState<FocusTask[]>([]);
  const [goals, setGoals] = useState<GoalOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>("active");
  const [goalFilter, setGoalFilter] = useState<string>("all");
  const [completing, setCompleting] = useState<FocusTask | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState("");
  const [due, setDue] = useState<Date | undefined>(undefined);
  const [goalId, setGoalId] = useState("");
  const [estimate, setEstimate] = useState("");
  const [saving, setSaving] = useState(false);

  const load = async () => {
    if (!user) return;
    setTasks(await fetchTasks(user.id));
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, [user]);

  useEffect(() => {
    if (!user) return;
    fetchAssignedGoals(user.id).then(setGoals);
  }, [user]);

  const goalMap = useMemo(() => {
    const m: Record<string, GoalOption> = {};
    goals.forEach((g) => (m[g.id] = g));
    return m;
  }, [goals]);

  const openGoals = useMemo(() => goals.filter(isOpenGoal), [goals]);

  const visible = useMemo(() => {
    return tasks.filter((t) => {
      if (filter === "active" && t.completed) return false;
      if (filter === "completed" && !t.completed) return false;
      if (goalFilter === "none" && t.goal_id) return false;
      if (goalFilter !== "all" && goalFilter !== "none" && t.goal_id !== goalFilter) return false;
      return true;
    });
  }, [tasks, filter, goalFilter]);

  const stats = useMemo(() => {
    const active = tasks.filter((t) => !t.completed).length;
    const done = tasks.filter((t) => t.completed).length;
    const est = tasks.reduce((s, t) => s + (Number(t.estimated_hours) || 0), 0);
    const actual = tasks.reduce((s, t) => s + (Number(t.actual_hours) || 0), 0);
    return { active, done, est, actual };
  }, [tasks]);

  const resetForm = () => {
    setTitle("");
    setDue(undefined);
    setGoalId("");
    setEstimate("");
    setShowForm(false);
  };

  const estNum = estimate.trim() === "" ? NaN : Number(estimate);
  const estValid = !Number.isNaN(estNum) && estNum > 0;

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !title.trim()) return;
    if (!estValid) {
      toast({ title: "Estimated hours required", description: "Enter how many hours you expect this task to take.", variant: "destructive" });
      return;
    }
    setSaving(true);
    const { error } = await supabase.from("focus_tasks" as any).insert({
      user_id: user.id,
      title: title.trim(),
      due_date: due ? format(due, "yyyy-MM-dd") : null,
      goal_id: goalId || null,
      estimated_hours: estNum,
    });

    setSaving(false);
    if (error) {
      toast({ title: "Couldn't add task", description: error.message, variant: "destructive" });
      return;
    }
    resetForm();
    load();
  };

  const reopen = async (t: FocusTask) => {
    const { error } = await supabase
      .from("focus_tasks" as any)
      .update({ completed: false, actual_hours: null })
      .eq("id", t.id);
    if (error) {
      toast({ title: "Couldn't update", description: error.message, variant: "destructive" });
      return;
    }
    load();
  };

  const confirmComplete = async (actual: number | null) => {
    if (!completing) return;
    const { error } = await supabase
      .from("focus_tasks" as any)
      .update({ completed: true, actual_hours: actual })
      .eq("id", completing.id);
    setCompleting(null);
    if (error) {
      toast({ title: "Couldn't update", description: error.message, variant: "destructive" });
      return;
    }
    load();
  };

  const remove = async (id: string) => {
    const { error } = await supabase.from("focus_tasks" as any).delete().eq("id", id);
    if (error) {
      toast({ title: "Couldn't delete", description: error.message, variant: "destructive" });
      return;
    }
    load();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-11 w-11 rounded-full bg-primary/15 text-primary flex items-center justify-center shrink-0">
            <ListChecks className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold font-display text-foreground">My Tasks</h1>
            <p className="text-sm text-muted-foreground">
              Every task you've created, with the goal it feeds and the hours it took.
            </p>
          </div>
        </div>
        {!showForm && (
          <Button onClick={() => setShowForm(true)} className="shrink-0">
            <Plus className="h-4 w-4 mr-1.5" /> New task
          </Button>
        )}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: "Active", value: stats.active },
          { label: "Completed", value: stats.done },
          { label: "Estimated", value: `${stats.est % 1 === 0 ? stats.est : stats.est.toFixed(1)}h` },
          { label: "Actual", value: `${stats.actual % 1 === 0 ? stats.actual : stats.actual.toFixed(1)}h` },
        ].map((s) => (
          <div key={s.label} className="card-3d-static rounded-xl p-4">
            <p className="text-xs text-muted-foreground">{s.label}</p>
            <p className="text-2xl font-bold font-display text-foreground mt-1">{s.value}</p>
          </div>
        ))}
      </div>

      {showForm && (
        <form onSubmit={add} className="card-3d-static rounded-xl p-4 space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="task-title">Task</Label>
            <Input
              id="task-title"
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="What are you working on?"
              maxLength={120}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="task-goal">Goal</Label>
              <select
                id="task-goal"
                value={goalId}
                onChange={(e) => setGoalId(e.target.value)}
                className="w-full h-10 text-sm px-3 rounded-md bg-background border border-input text-foreground outline-none"
              >
                <option value="">No goal (standalone)</option>
                {openGoals.map((g) => (
                  <option key={g.id} value={g.id}>{g.title}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="task-est">Estimated hours <span className="text-destructive">*</span></Label>
              <Input
                id="task-est"
                type="number"
                required
                min={0.5}
                step={0.5}
                inputMode="decimal"
                value={estimate}
                onChange={(e) => setEstimate(e.target.value)}
                placeholder="e.g. 4"
              />
            </div>

            <div className="space-y-1.5">
              <Label>Due date</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button type="button" variant="outline" className="w-full justify-start font-normal">
                    <CalendarIcon className="h-4 w-4 mr-2" />
                    {due ? format(due, "MMM d, yyyy") : "Pick a date"}
                    {due && (
                      <X
                        className="h-3.5 w-3.5 ml-auto hover:text-destructive"
                        onClick={(e) => {
                          e.stopPropagation();
                          e.preventDefault();
                          setDue(undefined);
                        }}
                      />
                    )}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0 pointer-events-auto" align="start">
                  <Calendar mode="single" selected={due} onSelect={setDue} initialFocus className="p-3 pointer-events-auto" />
                </PopoverContent>
              </Popover>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={resetForm}>Cancel</Button>
            <Button type="submit" disabled={!title.trim() || !estValid || saving}>{saving ? "Adding…" : "Add task"}</Button>
          </div>
        </form>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {(["active", "completed", "all"] as Filter[]).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={cn(
              "text-xs font-semibold px-3 py-1.5 rounded-full border transition-all capitalize",
              filter === f
                ? "gradient-primary text-primary-foreground border-transparent"
                : "bg-background/50 border-border text-muted-foreground hover:text-foreground"
            )}
          >
            {f}
          </button>
        ))}
        <select
          value={goalFilter}
          onChange={(e) => setGoalFilter(e.target.value)}
          className="ml-auto h-9 text-xs font-medium px-2.5 rounded-lg bg-background border border-border text-foreground outline-none max-w-[60%]"
        >
          <option value="all">All goals</option>
          <option value="none">No goal</option>
          {goals.map((g) => (
            <option key={g.id} value={g.id}>{g.title}</option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="space-y-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-16 rounded-xl bg-muted/40 animate-pulse" />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <div className="card-3d-static rounded-xl py-12 text-center">
          <p className="text-sm text-muted-foreground">Nothing here yet.</p>
          <p className="text-xs text-muted-foreground/70 mt-1">Create a task to get started.</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {visible.map((t) => {
            const dueDate = t.due_date ? parseISO(t.due_date) : null;
            const overdue = !t.completed && dueDate && isPast(dueDate) && !isToday(dueDate);
            const dueToday = !t.completed && dueDate && isToday(dueDate);
            const goal = t.goal_id ? goalMap[t.goal_id] : null;
            return (
              <li
                key={t.id}
                className={cn(
                  "group card-3d-static rounded-xl px-3 sm:px-4 py-3 flex items-start gap-3",
                  t.completed && "opacity-80"
                )}
              >
                <button
                  onClick={() => (t.completed ? reopen(t) : setCompleting(t))}
                  className={cn(
                    "h-5 w-5 mt-0.5 rounded-full border-2 flex items-center justify-center shrink-0 transition-all",
                    t.completed
                      ? "bg-success border-success text-success-foreground"
                      : "border-border hover:border-primary"
                  )}
                  aria-label={t.completed ? "Reopen task" : "Mark complete"}
                >
                  {t.completed && <Check className="h-3 w-3" strokeWidth={3} />}
                </button>

                <div className="flex-1 min-w-0">
                  <p
                    className={cn(
                      "text-sm font-medium break-words leading-snug",
                      t.completed ? "text-muted-foreground line-through" : "text-foreground"
                    )}
                  >
                    {t.title}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1">
                    <span className="text-[11px] text-primary flex items-center gap-1 min-w-0">
                      <Target className="h-3 w-3 shrink-0" />
                      <span className="truncate max-w-[180px]">{goal ? goal.title : "Standalone"}</span>
                    </span>
                    <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                      <Timer className="h-3 w-3" />
                      {t.estimated_hours != null ? `Est ${fmtHours(t.estimated_hours)}` : "No estimate"}
                      {t.actual_hours != null ? ` · Actual ${fmtHours(t.actual_hours)}` : ""}
                    </span>
                    {dueDate && (
                      <span
                        className={cn(
                          "text-[11px] flex items-center gap-1",
                          t.completed
                            ? "text-muted-foreground/70"
                            : overdue
                            ? "text-destructive"
                            : dueToday
                            ? "text-warning"
                            : "text-muted-foreground"
                        )}
                      >
                        <CalendarIcon className="h-3 w-3" />
                        {overdue ? "Overdue · " : dueToday ? "Today · " : ""}
                        {format(dueDate, "MMM d")}
                      </span>
                    )}
                    <span className="text-[11px] text-muted-foreground/70">
                      {t.completed && t.completed_at
                        ? `Completed ${format(parseISO(t.completed_at), "MMM d")}`
                        : `Created ${format(parseISO(t.created_at), "MMM d")}`}
                    </span>
                  </div>
                </div>

                <button
                  onClick={() => remove(t.id)}
                  className="sm:opacity-0 sm:group-hover:opacity-100 h-8 w-8 rounded-full flex items-center justify-center text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-all shrink-0"
                  aria-label="Delete task"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <TaskCompleteDialog
        task={completing}
        goalTitle={completing?.goal_id ? goalMap[completing.goal_id]?.title : null}
        onClose={() => setCompleting(null)}
        onConfirm={confirmComplete}
      />
    </div>
  );
}

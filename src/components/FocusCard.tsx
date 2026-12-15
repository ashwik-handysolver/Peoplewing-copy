import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { Rocket, Plus, Check, Trash2, Calendar as CalendarIcon, X, Target, Timer, ArrowRight } from "lucide-react";
import { format, isPast, isToday, parseISO } from "date-fns";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import TaskCompleteDialog from "@/components/TaskCompleteDialog";
import {
  FocusTask, GoalOption, fetchAssignedGoals, fetchTasks, fmtHours, isOpenGoal,
} from "@/lib/focusTasks";
import { getMyDashboardWidgets, invalidateDashboardWidgets, type DashboardWidgets } from "@/lib/dashboardData";

const MAX_TASKS = 5;

export default function FocusCard() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [tasks, setTasks] = useState<FocusTask[]>([]);
  const [goals, setGoals] = useState<GoalOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [due, setDue] = useState<Date | undefined>(undefined);
  const [goalId, setGoalId] = useState<string>("");
  const [estimate, setEstimate] = useState("");
  const [saving, setSaving] = useState(false);
  const [completing, setCompleting] = useState<FocusTask | null>(null);

  const load = async () => {
    if (!user) return;
    // Called after every edit: the combined widgets copy is now stale.
    invalidateDashboardWidgets(user.id);
    setTasks(await fetchTasks(user.id, MAX_TASKS));
    setLoading(false);
  };

  // First load: tasks and the goal picker's goals come from the dashboard's
  // combined widgets read. Later reloads (after an edit) read tasks directly.
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      let widgets: DashboardWidgets | null = null;
      try {
        widgets = await getMyDashboardWidgets(user.id);
      } catch {
        // Failed: show empty rather than re-asking per table.
        if (!cancelled) setLoading(false);
        return;
      }
      if (cancelled) return;
      if (widgets) {
        setTasks(widgets.focus_tasks as FocusTask[]);
        setLoading(false);
      } else {
        await load();
      }
      // Primed by the widgets read; its own request only before the migration.
      const g = await fetchAssignedGoals(user.id);
      if (!cancelled) setGoals(g);
    })();
    return () => { cancelled = true; };
  }, [user]);

  const goalMap = useMemo(() => {
    const m: Record<string, GoalOption> = {};
    goals.forEach((g) => (m[g.id] = g));
    return m;
  }, [goals]);

  const openGoals = useMemo(() => goals.filter(isOpenGoal), [goals]);

  const activeCount = tasks.filter((t) => !t.completed).length;
  const atLimit = activeCount >= MAX_TASKS;

  const resetForm = () => {
    setTitle("");
    setDue(undefined);
    setGoalId("");
    setEstimate("");
    setAdding(false);
  };

  const estNum = estimate.trim() === "" ? NaN : Number(estimate);
  const estValid = !Number.isNaN(estNum) && estNum > 0;

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !user) return;
    if (!estValid) {
      toast({ title: "Estimated hours required", description: "Add an estimate before saving the task.", variant: "destructive" });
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

  const toggleDone = async (t: FocusTask) => {
    if (!t.completed) {
      setCompleting(t);
      return;
    }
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
    <div className="card-3d-static rounded-xl p-5">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-full bg-primary/15 text-primary flex items-center justify-center">
            <Rocket className="h-5 w-5" />
          </div>
          <div>
            <span className="font-semibold font-display text-foreground">Focus</span>
            <p className="text-xs text-muted-foreground">
              {activeCount}/{MAX_TASKS} active · what you're shipping
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <Link
            to="/my-tasks"
            className="hidden sm:inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-primary px-2 py-1 rounded-lg"
          >
            My Tasks <ArrowRight className="h-3 w-3" />
          </Link>
          {!adding && (
            <button
              onClick={() => setAdding(true)}
              disabled={atLimit}
              className={cn(
                "h-8 w-8 rounded-full flex items-center justify-center transition-all",
                atLimit
                  ? "bg-muted text-muted-foreground/50 cursor-not-allowed"
                  : "bg-primary/10 text-primary hover:bg-primary hover:text-primary-foreground hover:scale-105"
              )}
              title={atLimit ? "5 active tasks max" : "Add task"}
            >
              <Plus className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {adding && (
        <form onSubmit={handleAdd} className="mb-3 rounded-xl border border-border bg-muted/30 p-3 space-y-2.5">
          <input
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="What's the next move?"
            maxLength={120}
            className="w-full bg-transparent text-sm font-medium text-foreground placeholder:text-muted-foreground outline-none"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <select
              value={goalId}
              onChange={(e) => setGoalId(e.target.value)}
              className="w-full text-xs font-medium px-2.5 py-2 rounded-lg bg-background border border-border text-foreground outline-none"
            >
              <option value="">No goal (standalone)</option>
              {openGoals.map((g) => (
                <option key={g.id} value={g.id}>{g.title}</option>
              ))}
            </select>
            <input
              type="number"
              required
              min={0.5}
              step={0.5}
              inputMode="decimal"
              value={estimate}
              onChange={(e) => setEstimate(e.target.value)}
              placeholder="Estimated hours *"
              className="w-full text-xs font-medium px-2.5 py-2 rounded-lg bg-background border border-border text-foreground placeholder:text-muted-foreground outline-none"
            />

          </div>

          <div className="flex items-center justify-between gap-2">
            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-lg bg-background border border-border text-muted-foreground hover:text-foreground"
                >
                  <CalendarIcon className="h-3.5 w-3.5" />
                  {due ? format(due, "MMM d") : "Due date"}
                  {due && (
                    <X
                      className="h-3 w-3 ml-0.5 hover:text-destructive"
                      onClick={(e) => {
                        e.stopPropagation();
                        e.preventDefault();
                        setDue(undefined);
                      }}
                    />
                  )}
                </button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0 pointer-events-auto" align="start">
                <Calendar mode="single" selected={due} onSelect={setDue} initialFocus className="p-3 pointer-events-auto" />
              </PopoverContent>
            </Popover>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-medium px-3 py-1.5 rounded-lg text-muted-foreground hover:text-foreground"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!title.trim() || !estValid || saving}
                className="text-xs font-semibold px-3 py-1.5 rounded-lg gradient-primary text-primary-foreground disabled:opacity-50"
              >
                {saving ? "Adding…" : "Add"}
              </button>
            </div>
          </div>
        </form>
      )}

      {loading ? (
        <div className="space-y-2">
          {[0, 1].map((i) => (
            <div key={i} className="h-12 rounded-xl bg-muted/40 animate-pulse" />
          ))}
        </div>
      ) : tasks.length === 0 ? (
        <div className="text-center py-6">
          <p className="text-sm text-muted-foreground">No focus tasks yet.</p>
          <p className="text-xs text-muted-foreground/70 mt-1">Add up to 5 things you want to ship.</p>
        </div>
      ) : (
        <ul className="space-y-1.5">
          {tasks.map((t) => {
            const dueDate = t.due_date ? parseISO(t.due_date) : null;
            const overdue = !t.completed && dueDate && isPast(dueDate) && !isToday(dueDate);
            const dueToday = !t.completed && dueDate && isToday(dueDate);
            const goal = t.goal_id ? goalMap[t.goal_id] : null;
            return (
              <li
                key={t.id}
                className={cn(
                  "group flex items-center gap-3 rounded-xl px-3 py-2.5 transition-all border",
                  t.completed
                    ? "bg-muted/30 border-transparent"
                    : "bg-background/50 border-border/50 hover:border-primary/30"
                )}
              >
                <button
                  onClick={() => toggleDone(t)}
                  className={cn(
                    "h-5 w-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-all",
                    t.completed
                      ? "bg-success border-success text-success-foreground"
                      : "border-border hover:border-primary"
                  )}
                  aria-label={t.completed ? "Mark active" : "Mark done"}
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
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-0.5">
                    {goal && (
                      <p className="text-[11px] text-primary flex items-center gap-1 min-w-0">
                        <Target className="h-2.5 w-2.5 shrink-0" />
                        <span className="truncate max-w-[140px]">{goal.title}</span>
                      </p>
                    )}
                    {(t.estimated_hours != null || t.actual_hours != null) && (
                      <p className="text-[11px] text-muted-foreground flex items-center gap-1">
                        <Timer className="h-2.5 w-2.5" />
                        {t.estimated_hours != null ? `Est ${fmtHours(t.estimated_hours)}` : "No estimate"}
                        {t.actual_hours != null ? ` · Actual ${fmtHours(t.actual_hours)}` : ""}
                      </p>
                    )}
                    {dueDate && (
                      <p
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
                        <CalendarIcon className="h-2.5 w-2.5" />
                        {overdue ? "Overdue · " : dueToday ? "Today · " : ""}
                        {format(dueDate, "MMM d")}
                      </p>
                    )}
                    <p className="text-[11px] text-muted-foreground/70 flex items-center gap-1">
                      <span className="text-[10px]">Created</span>
                      {format(parseISO(t.created_at), "MMM d")}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => remove(t.id)}
                  className="opacity-0 group-hover:opacity-100 h-7 w-7 rounded-full flex items-center justify-center text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-all"
                  aria-label="Delete"
                >
                  <Trash2 className="h-3.5 w-3.5" />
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

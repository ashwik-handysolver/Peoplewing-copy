import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { CheckCircle2, ListChecks } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { cached, invalidate } from "@/lib/sessionCache";
import { getMyDashboardWidgets, invalidateDashboardWidgets } from "@/lib/dashboardData";

interface Assignment {
  id: string;
  template_name: string;
}
interface Task {
  id: string;
  title: string;
  description: string | null;
  sort_order: number;
  is_completed: boolean;
}

export default function OnboardingChecklist() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [assignment, setAssignment] = useState<Assignment | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);

  // The open checklist and its tasks come from the dashboard's combined
  // widgets read; the per-table `load` is only used before that is deployed.
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    getMyDashboardWidgets(user.id).then((widgets) => {
      if (cancelled) return;
      if (!widgets) { void load(); return; }
      setAssignment(widgets.onboarding?.assignment ?? null);
      setTasks((widgets.onboarding?.tasks ?? []) as Task[]);
      setLoading(false);
    }, () => { /* failed: stays hidden, as when its reads failed before */ });
    return () => { cancelled = true; };
  }, [user]);

  const load = async () => {
    const assigns = await cached(
      `dashboard-onboarding-assignment:${user!.id}`,
      async () => {
        const { data } = await (supabase as any)
          .from("onboarding_assignments")
          .select("id, template_name")
          .eq("user_id", user!.id)
          .is("completed_at", null)
          .order("assigned_at", { ascending: false })
          .limit(1);
        return data || [];
      },
      2 * 60 * 1000,
    );

    const a = assigns?.[0];
    if (!a) { setAssignment(null); setLoading(false); return; }
    setAssignment(a);

    const ts = await cached(
      `dashboard-onboarding-tasks:${a.id}`,
      async () => {
        const { data } = await (supabase as any)
          .from("onboarding_assignment_tasks")
          .select("*")
          .eq("assignment_id", a.id)
          .order("sort_order", { ascending: true });
        return data || [];
      },
      2 * 60 * 1000,
    );
    setTasks(ts || []);
    setLoading(false);
  };

  const toggle = async (task: Task) => {
    const next = !task.is_completed;
    setTasks((prev) => prev.map((t) => t.id === task.id ? { ...t, is_completed: next } : t));
    const { error } = await (supabase as any)
      .from("onboarding_assignment_tasks")
      .update({ is_completed: next, completed_at: next ? new Date().toISOString() : null })
      .eq("id", task.id);
    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
      setTasks((prev) => prev.map((t) => t.id === task.id ? { ...t, is_completed: !next } : t));
      return;
    }
    if (assignment) invalidate(`dashboard-onboarding-tasks:${assignment.id}`);
    invalidateDashboardWidgets(user!.id);

    // If all complete, mark assignment complete and hide
    const updated = tasks.map((t) => t.id === task.id ? { ...t, is_completed: next } : t);
    if (updated.every((t) => t.is_completed) && assignment) {
      await (supabase as any)
        .from("onboarding_assignments")
        .update({ completed_at: new Date().toISOString() })
        .eq("id", assignment.id);
      invalidate(`dashboard-onboarding-assignment:${user!.id}`);
      toast({ title: "🎉 Onboarding complete!", description: "Great job — all tasks done." });
      setAssignment(null);
      setTasks([]);
    }
  };

  if (loading || !assignment || tasks.length === 0) return null;

  const completed = tasks.filter((t) => t.is_completed).length;
  const pct = Math.round((completed / tasks.length) * 100);

  return (
    <div className="glow-card rounded-2xl p-5 md:p-6">
      <div className="flex items-center justify-between mb-4 gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-10 w-10 rounded-lg gradient-primary flex items-center justify-center shrink-0">
            <ListChecks className="h-5 w-5 text-primary-foreground" />
          </div>
          <div className="min-w-0">
            <h2 className="text-lg font-semibold font-display text-foreground truncate">{assignment.template_name}</h2>
            <p className="text-xs text-muted-foreground">Onboarding checklist · {completed} of {tasks.length} complete</p>
          </div>
        </div>
        <div className="text-right shrink-0">
          <span className="text-2xl font-bold font-display text-primary">{pct}%</span>
        </div>
      </div>

      <Progress value={pct} className="mb-4 h-2" />

      <div className="space-y-2">
        {tasks.map((task) => (
          <label
            key={task.id}
            className={`flex items-start gap-3 rounded-lg p-3 border border-border bg-muted/30 cursor-pointer transition-colors hover:bg-muted/50 ${
              task.is_completed ? "opacity-60" : ""
            }`}
          >
            <Checkbox
              checked={task.is_completed}
              onCheckedChange={() => toggle(task)}
              className="mt-0.5"
            />
            <div className="min-w-0 flex-1">
              <p className={`text-sm font-medium text-foreground ${task.is_completed ? "line-through" : ""}`}>
                {task.title}
              </p>
              {task.description && (
                <p className="text-xs text-muted-foreground mt-0.5">{task.description}</p>
              )}
            </div>
            {task.is_completed && <CheckCircle2 className="h-4 w-4 text-success shrink-0 mt-0.5" />}
          </label>
        ))}
      </div>
    </div>
  );
}

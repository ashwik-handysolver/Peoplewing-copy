import { supabase } from "@/integrations/supabase/client";
import { cached, invalidate } from "@/lib/sessionCache";
import { invalidateDashboardWidgets } from "@/lib/dashboardData";

export interface FocusTask {
  id: string;
  title: string;
  due_date: string | null;
  completed: boolean;
  completed_at: string | null;
  created_at: string;
  goal_id: string | null;
  estimated_hours: number | null;
  actual_hours: number | null;
}

export interface GoalOption {
  id: string;
  title: string;
  status: string;
}

export const TASK_SELECT =
  "id, title, due_date, completed, completed_at, created_at, goal_id, estimated_hours, actual_hours";

/** Tasks for a user, active first then by due date. */
export const fetchTasks = async (userId: string, limit?: number) => {
  let q = supabase
    .from("focus_tasks" as any)
    .select(TASK_SELECT)
    .eq("user_id", userId)
    .order("completed", { ascending: true })
    .order("due_date", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: true });
  if (limit) q = q.limit(limit);
  const { data } = await q;
  return ((data as any) || []) as FocusTask[];
};

/** Goals assigned to the user that a task can be attached to. */
export const fetchAssignedGoals = async (userId: string) => {
  // A failed read leaves the goal picker empty, as before.
  const goals = await getMyAssignedGoals(userId).catch(() => [] as AssignedGoal[]);
  // Same order the dropdown used before: due date ascending, undated last.
  return [...goals].sort((a, b) => {
    if (a.due_date === b.due_date) return 0;
    if (a.due_date === null) return 1;
    if (b.due_date === null) return -1;
    return a.due_date < b.due_date ? -1 : 1;
  }) as GoalOption[];
};

export interface AssignedGoal extends GoalOption {
  due_date: string | null;
  priority: string | null;
  project_id: string | null;
  completed_at: string | null;
}

const assignedGoalsKey = (userId: string) => `dashboard-goals:${userId}`;

/**
 * One shared, short-lived read of the goals assigned to this member. The
 * dashboard's Goals widget and Focus card both need them on the same load.
 * Ordered by status then due date (the Goals widget's order).
 */
export function getMyAssignedGoals(userId: string): Promise<AssignedGoal[]> {
  return cached(
    assignedGoalsKey(userId),
    async () => {
      const { data, error } = await supabase
        .from("goals")
        .select("id,title,due_date,priority,status,project_id,completed_at")
        .eq("assignee_id", userId)
        .order("status", { ascending: true })
        .order("due_date", { ascending: true });
      // Never remember a failed read as "no goals".
      if (error) throw error;
      return ((data as any) || []) as AssignedGoal[];
    },
    60 * 1000,
  );
}

/** Call after changing one of this member's goals. */
export function invalidateMyAssignedGoals(userId: string) {
  invalidate(assignedGoalsKey(userId));
  // The dashboard's combined widgets copy carries goals too.
  invalidateDashboardWidgets(userId);
}

export const isOpenGoal = (g: GoalOption) => g.status !== "completed" && g.status !== "not_completed";

export const fmtHours = (h: number | null | undefined) => {
  if (h === null || h === undefined) return null;
  const n = Number(h);
  if (Number.isNaN(n)) return null;
  return `${Number.isInteger(n) ? n : n.toFixed(1)}h`;
};

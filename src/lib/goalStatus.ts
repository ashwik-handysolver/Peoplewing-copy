import { isPast, isToday, parseISO } from "date-fns";

export type GoalOutcome = "on_time" | "late" | "overdue" | "not_completed" | "active" | "completed_no_date" | "pending_approval";

export interface GoalLike {
  status: string;
  due_date: string;
  completed_at: string | null;
}

export function getGoalOutcome(g: GoalLike): GoalOutcome {
  const due = parseISO(g.due_date);
  if (g.status === "not_completed") return "not_completed";
  if (g.status === "pending_approval") return "pending_approval";
  if (g.status === "completed") {
    if (!g.completed_at) return "completed_no_date";
    const completedDate = new Date(g.completed_at);
    // Compare dates only — completing on the due date counts as on time
    const dueEnd = new Date(due);
    dueEnd.setHours(23, 59, 59, 999);
    return completedDate <= dueEnd ? "on_time" : "late";
  }
  if (isPast(due) && !isToday(due)) return "overdue";
  return "active";
}

export const outcomeStyles: Record<GoalOutcome, { label: string; className: string }> = {
  on_time: {
    label: "On Time",
    className: "bg-success/15 text-success border-success/30",
  },
  late: {
    label: "Late",
    className: "bg-warning/15 text-warning border-warning/30",
  },
  overdue: {
    label: "Overdue",
    className: "bg-destructive/15 text-destructive border-destructive/30",
  },
  not_completed: {
    label: "Not Completed",
    className: "bg-destructive/15 text-destructive border-destructive/30",
  },
  active: {
    label: "In Progress",
    className: "bg-primary/15 text-primary border-primary/30",
  },
  completed_no_date: {
    label: "Completed",
    className: "bg-success/15 text-success border-success/30",
  },
  pending_approval: {
    label: "Awaiting Approval",
    className: "bg-warning/15 text-warning border-warning/30",
  },
};

/**
 * Goal Completion Rate.
 * Score per judged goal:
 *   On Time  → 100
 *   Late     →  50
 *   Overdue  → -50
 * Active (not yet due) goals don't count yet.
 * Returns { rate (0-100), judged count, breakdown }.
 */
export function computeGCR(goals: GoalLike[]) {
  let score = 0;
  let judged = 0;
  let onTime = 0, late = 0, overdue = 0;
  for (const g of goals) {
    const o = getGoalOutcome(g);
    if (o === "on_time" || o === "completed_no_date") { score += 100; judged++; onTime++; }
    else if (o === "late") { score += 50; judged++; late++; }
    else if (o === "overdue" || o === "not_completed") { score += -50; judged++; overdue++; }
  }
  const raw = judged === 0 ? 0 : score / judged;
  const rate = Math.max(0, Math.min(100, Math.round(raw)));
  return { rate, judged, onTime, late, overdue };
}

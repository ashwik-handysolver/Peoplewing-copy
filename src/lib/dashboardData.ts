import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { cached, invalidate, prime } from "@/lib/sessionCache";
import { dashboardRequest } from "@/lib/dashboardRequest";
import { todayDateString } from "@/lib/energy";
import type { TodayAttendanceRow } from "@/lib/dashboardCore";

// Consolidated reads for the app shell and the member dashboard.
//
// The database is memory-constrained, so each request is expensive and any
// request can land in a multi-second stall. These loaders fetch in one round
// trip what used to take 4-9 requests, each through one read-only database
// function (see migration 20261125090000_dashboard_consolidated_reads.sql).
//
// Every loader returns `null` when its database function is not deployed yet
// (PostgREST PGRST202). Callers then use their previous per-table reads, so
// the app keeps working before the migration is applied.

const missing = new Set<string>();

type RpcClient = {
  rpc: (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: unknown }>;
};

async function rpcOrNull<T>(fn: string, args?: Record<string, unknown>): Promise<T | null> {
  if (missing.has(fn)) return null;
  const client = supabase as unknown as RpcClient;
  try {
    const { data } = await dashboardRequest(() => client.rpc(fn, args));
    return data as T;
  } catch (error) {
    if ((error as { code?: string })?.code === "PGRST202") {
      missing.add(fn);
      return null;
    }
    throw error;
  }
}

/* ---------------------------------------------------------------- shell -- */

export interface AppContext {
  profile: {
    full_name: string | null;
    avatar_url: string | null;
    is_active: boolean | null;
    can_create_goals: boolean | null;
    joined_at: string | null;
  } | null;
  roles: string[];
  today_attendance: TodayAttendanceRow[];
  energy_mood: string | null;
  wfh_allowance: { days_allowed: number; used_override: number | null; used_override_at: string | null } | null;
  unread_notifications: number;
}

function localDay() {
  const d = new Date();
  return {
    key: format(d, "yyyy-MM-dd"),
    start: new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0).toISOString(),
    end: new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999).toISOString(),
    year: d.getFullYear(),
  };
}

const CONTEXT_PREFIX = "app-context:";
// Short: it carries today's attendance. Longer-lived values (profile, roles)
// are kept by their own loaders, so this expiring costs nothing until one of
// them actually needs a fresh read.
const CONTEXT_TTL_MS = 30 * 1000;

/**
 * Everything the app shell and the dashboard's attendance card need about the
 * signed-in member, in one request: profile flags, roles, today's attendance,
 * today's mood, this year's WFH allowance and the unread-notification count.
 * Concurrent callers share one in-flight read.
 */
export function getAppContext(userId: string): Promise<AppContext | null> {
  const day = localDay();
  return cached(
    `${CONTEXT_PREFIX}${userId}:${day.key}`,
    () => rpcOrNull<AppContext>("get_my_app_context", {
      _day_start: day.start,
      _day_end: day.end,
      _energy_date: todayDateString(),
      _year: day.year,
    }),
    CONTEXT_TTL_MS,
  );
}

/** Drop the shared copy after a change to anything it carries (all users if no id). */
export function invalidateAppContext(userId?: string) {
  invalidate(userId ? `${CONTEXT_PREFIX}${userId}:` : CONTEXT_PREFIX);
}

/* -------------------------------------------------------------- leave ---- */

export interface LeaveSummary {
  leave_types: Record<string, unknown>[];
  recent: Record<string, unknown>[];
  approved: { leave_type: string; start_date: string; end_date: string; is_half_day: boolean | null; half_day_period: string | null }[];
  adjustments: { leave_type_id: string; days: number }[];
  wfh_count: number;
  wfh_count_after_override: number;
}

const LEAVE_PREFIX = "leave-summary:";

/** Leave balances inputs, recent requests and WFH usage for one year. */
export function getMyLeaveSummary(userId: string, year: number): Promise<LeaveSummary | null> {
  return cached(
    `${LEAVE_PREFIX}${userId}:${year}`,
    () => rpcOrNull<LeaveSummary>("get_my_leave_summary", { _year: year }),
    30 * 1000,
  );
}

/** Call after a leave request is created, withdrawn or deleted (all users if no id). */
export function invalidateLeaveSummary(userId?: string) {
  invalidate(userId ? `${LEAVE_PREFIX}${userId}:` : LEAVE_PREFIX);
}

/* ------------------------------------------------------------ widgets ---- */

export interface DashboardWidgets {
  goals: { id: string; title: string; due_date: string | null; priority: string | null; status: string; project_id: string | null; completed_at: string | null }[];
  projects: { id: string; name: string; color: string | null }[];
  reviews: {
    id: string;
    is_completed: boolean;
    subject_id: string | null;
    subject_name: string | null;
    review: { id: string; title: string; form_url: string; end_date: string; start_date: string; frequency: string; review_type: string } | null;
  }[];
  onboarding: {
    assignment: { id: string; template_name: string };
    tasks: { id: string; title: string; description: string | null; sort_order: number; is_completed: boolean }[];
  } | null;
  focus_tasks: {
    id: string; title: string; due_date: string | null; completed: boolean; completed_at: string | null;
    created_at: string; goal_id: string | null; estimated_hours: number | null; actual_hours: number | null;
  }[];
}

const WIDGETS_PREFIX = "dashboard-widgets:";

/**
 * Initial data for the dashboard's Goals, Pending Reviews, Onboarding and
 * Focus widgets in one request. The widgets mount together and share it.
 * After a widget changes its own data it re-reads just that data.
 */
export function getMyDashboardWidgets(userId: string): Promise<DashboardWidgets | null> {
  return cached(
    `${WIDGETS_PREFIX}${userId}`,
    async () => {
      const widgets = await rpcOrNull<DashboardWidgets>("get_my_dashboard_widgets");
      if (widgets) {
        // Hand the goals to the shared goals loader (Goals widget, Focus card
        // goal picker) and their projects to the Goals widget's project cache.
        prime(`dashboard-goals:${userId}`, widgets.goals, 60 * 1000);
        const projectIds = Array.from(new Set(widgets.goals.map((g) => g.project_id).filter(Boolean) as string[]));
        if (projectIds.length) prime(`dashboard-goal-projects:${projectIds.sort().join(",")}`, widgets.projects, 5 * 60 * 1000);
      }
      return widgets;
    },
    60 * 1000,
  );
}

export function invalidateDashboardWidgets(userId: string) {
  invalidate(`${WIDGETS_PREFIX}${userId}`);
}

/* ----------------------------------------------------------- calendar ---- */

export interface CalendarMonth {
  attendance: { clock_in: string; clock_out: string | null }[];
  birthdays: { id: string; full_name: string | null; birth_day: number }[];
}

/** The dashboard mini calendar's own attendance and birthdays for a month. */
export function getMyCalendarMonth(from: string, to: string, month: number): Promise<CalendarMonth | null> {
  return rpcOrNull<CalendarMonth>("get_my_calendar_month", { _from: from, _to: to, _month: month });
}

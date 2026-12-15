import { beforeEach, expect, it, vi } from "vitest";

const fx = vi.hoisted(() => ({
  calls: [] as string[],
  missingRpcs: new Set<string>(),
  goals: [] as { id: string; title: string; status: string; due_date: string | null; project_id?: string | null }[],
}));

const todayRow = { id: "att-1", clock_in: new Date().toISOString(), clock_out: null };

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (table: string) => {
      const query: any = {
        select: () => query, eq: () => query, gte: () => query, lte: () => query, order: () => query,
        in: () => query, limit: () => query, maybeSingle: () => query,
        then: (resolve: any, reject: any) => {
          fx.calls.push(table);
          const data = table === "goals" ? fx.goals
            : table === "profiles" ? [
              { id: "a", full_name: "Asha", date_of_birth: "1990-11-05" },
              { id: "b", full_name: "Ben", date_of_birth: "1991-03-02" },
              { id: "c", full_name: "Chen", date_of_birth: null },
            ]
            : [todayRow];
          return Promise.resolve({ data, error: null }).then(resolve, reject);
        },
      };
      return query;
    },
    rpc: (fn: string) => ({
      then: (resolve: any, reject: any) => {
        fx.calls.push(`rpc:${fn}`);
        if (fx.missingRpcs.has(fn)) {
          return Promise.resolve({ data: null, error: { code: "PGRST202", message: "Could not find the function" }, status: 404 }).then(resolve, reject);
        }
        const data = fn === "get_birthdays_in_month"
          ? [{ id: "a", full_name: "Asha", birth_day: 5 }]
          : fn === "get_my_app_context"
            ? {
              profile: { full_name: "Asha Rao", avatar_url: null, is_active: true, can_create_goals: false, joined_at: "2024-01-01" },
              roles: ["employee"], today_attendance: [todayRow], energy_mood: null, wfh_allowance: null, unread_notifications: 3,
            }
            : fn === "get_my_dashboard_widgets"
              ? { goals: fx.goals, projects: [], reviews: [], onboarding: null, focus_tasks: [] }
              : null;
        return Promise.resolve({ data, error: null }).then(resolve, reject);
      },
    }),
  },
}));

import { getTodayAttendance, invalidateTodayAttendance } from "@/lib/todayAttendance";
import { getBirthdaysInMonth, invalidateOrgCache } from "@/lib/orgDataCache";
import { fetchAssignedGoals, getMyAssignedGoals, invalidateMyAssignedGoals } from "@/lib/focusTasks";
import { getMyProfileBits, invalidateMyProfileBits } from "@/lib/myProfileBits";
import { getMyDashboardWidgets, invalidateAppContext, invalidateDashboardWidgets } from "@/lib/dashboardData";

let uid = 0;
let user = "u0";

beforeEach(() => {
  // A fresh user per test keeps the module-level caches from leaking between tests.
  user = `u${++uid}`;
  fx.calls = [];
  fx.missingRpcs = new Set();
  invalidateTodayAttendance(user);
  invalidateMyAssignedGoals(user);
  invalidateMyProfileBits(user);
  invalidateAppContext();
  invalidateDashboardWidgets(user);
  invalidateOrgCache("profiles");
});

it("serves profile flags and today's attendance from one shared app-context read", async () => {
  const [profile, shell, dashboard] = await Promise.all([
    getMyProfileBits(user), getTodayAttendance(user), getTodayAttendance(user),
  ]);
  expect(profile?.full_name).toBe("Asha Rao");
  expect(shell).toEqual([todayRow]);
  expect(dashboard).toEqual(shell);
  expect(fx.calls).toEqual(["rpc:get_my_app_context"]);
});

it("re-reads today's attendance directly from the table when clock-in asks for fresh data", async () => {
  await getTodayAttendance(user);
  await getTodayAttendance(user, true);
  expect(fx.calls).toEqual(["rpc:get_my_app_context", "attendance"]);
});

it("falls back to the per-table reads until the app-context function is deployed", async () => {
  fx.missingRpcs.add("get_my_app_context");
  const [a, b] = await Promise.all([getTodayAttendance(user), getTodayAttendance(user)]);
  expect(a).toEqual(b);
  expect(fx.calls.filter((c) => c === "attendance")).toHaveLength(1);
});

it("reads only the month's birthdays through the database function", async () => {
  expect(await getBirthdaysInMonth(11)).toEqual([{ id: "a", full_name: "Asha", birth_day: 5 }]);
  expect(fx.calls).toEqual(["rpc:get_birthdays_in_month"]);
});

it("falls back to the active profiles list until the birthdays migration is applied", async () => {
  fx.missingRpcs.add("get_birthdays_in_month");
  expect(await getBirthdaysInMonth(3)).toEqual([{ id: "b", full_name: "Ben", birth_day: 2 }]);
  expect(fx.calls).toEqual(["rpc:get_birthdays_in_month", "profiles"]);
});

it("hands the widgets read's goals to the Goals widget and Focus card without another request", async () => {
  fx.goals = [
    { id: "g1", title: "Undated", status: "a_status", due_date: null },
    { id: "g2", title: "Later", status: "a_status", due_date: "2026-12-20" },
    { id: "g3", title: "Sooner", status: "b_status", due_date: "2026-12-01" },
  ];
  await getMyDashboardWidgets(user);
  const [widget, focus] = await Promise.all([getMyAssignedGoals(user), fetchAssignedGoals(user)]);
  expect(fx.calls).toEqual(["rpc:get_my_dashboard_widgets"]);
  expect(widget.map((g) => g.id)).toEqual(["g1", "g2", "g3"]);
  expect(focus.map((g) => g.id)).toEqual(["g3", "g2", "g1"]);
});

it("shares one goals read between the Goals widget and the Focus card before the widgets function exists", async () => {
  fx.missingRpcs.add("get_my_dashboard_widgets");
  fx.goals = [{ id: "g1", title: "Only", status: "a_status", due_date: null }];
  expect(await getMyDashboardWidgets(user)).toBeNull();
  await Promise.all([getMyAssignedGoals(user), fetchAssignedGoals(user)]);
  expect(fx.calls.filter((c) => c === "goals")).toHaveLength(1);
});

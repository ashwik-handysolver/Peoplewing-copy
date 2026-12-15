import { act, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import HRDashboard from "@/pages/hr/HRDashboard";

const fixtures = vi.hoisted(() => ({ trend: Promise.resolve({ data: [], error: null }) as Promise<any>, calls: [] as string[] }));
vi.mock("@/lib/orgDataCache", () => ({
  getWorkTimeConfig: async () => ({ off_days: [0, 6] }),
  getHolidaysAll: async () => [],
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (table: string) => {
      let columns = "";
      const query: any = {
        select: (value: string) => { columns = value; return query; },
        eq: () => query, gte: () => query, lte: () => query, order: () => query, limit: () => query,
        then: (resolve: any, reject: any) => {
          fixtures.calls.push(`${table}:${columns}`);
          if (table === "attendance" && columns === "user_id, clock_in") return fixtures.trend.then(resolve, reject);
          return Promise.resolve({ data: [], count: table === "profiles" && columns === "id" ? 18 : 0, error: null }).then(resolve, reject);
        },
      };
      return query;
    },
  },
}));

it("keeps the successful HR summary when a secondary attendance trend stalls or fails", async () => {
  let finish: ((value: any) => void) | undefined;
  fixtures.trend = new Promise(resolve => { finish = resolve; });
  fixtures.calls = [];
  render(<HRDashboard />);
  await waitFor(() => expect(fixtures.calls).toContain("attendance:user_id, clock_in"));
  // Real summary from the successful core read, not a fake fallback.
  expect(screen.getByText("18")).toBeInTheDocument();
  await act(async () => { finish?.({ data: null, error: { status: 504 } }); });
  expect(screen.getByText("18")).toBeInTheDocument();
  expect(fixtures.calls.filter(call => call === "profiles:id")).toHaveLength(1);
});
import { describe, it, expect } from "vitest";
import { leadDays, leaveInsights } from "@/lib/leaveInsights";

const mk = (created: string, start: string, status = "approved") => ({ user_id: "u", created_at: created, start_date: start, status });

describe("leave insights", () => {
  it("measures lead time in whole days", () => {
    expect(leadDays(mk("2026-10-05T10:00:00", "2026-10-08"))).toBe(3);
    expect(leadDays(mk("2026-10-05T10:00:00", "2026-10-05"))).toBe(0);
  });
  it("averages lead days and finds weekday patterns, ignoring rejected", () => {
    const r = leaveInsights([
      mk("2026-10-05T09:00:00", "2026-10-09"), // applied Mon, taken Fri, 4 days
      mk("2026-10-12T09:00:00", "2026-10-12"), // applied Mon, taken Mon, 0 days
      mk("2026-10-14T09:00:00", "2026-10-20", "rejected"),
    ]);
    expect(r.count).toBe(2);
    expect(r.avgLead).toBe(2);
    expect(r.sameDay).toBe(1);
    expect(r.topApplied).toBe("Mon");
    expect(r.applied[0]).toBe(2);
    expect(r.taken[4]).toBe(1);
  });
});

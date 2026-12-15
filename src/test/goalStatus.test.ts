import { describe, expect, it } from "vitest";
import { computeGCR, getGoalOutcome } from "@/lib/goalStatus";

describe("goal status scoring", () => {
  it("treats Not Completed as a final overdue-equivalent outcome", () => {
    const goal = {
      status: "not_completed",
      due_date: "2099-12-31",
      completed_at: null,
    };

    expect(getGoalOutcome(goal)).toBe("not_completed");
    expect(computeGCR([goal])).toEqual({
      rate: 0,
      judged: 1,
      onTime: 0,
      late: 0,
      overdue: 1,
    });
  });
});
import { describe, expect, it } from "vitest";
import { offDayIndexSet, sumLeaveDaysByType } from "../lib/leaveAllocation";

const TYPE_IDS = { "earned leave": "lt-earned" };
const OFF = offDayIndexSet(["saturday", "sunday"]);

const row = (start: string, end = start, half = false, status = "approved") => ({
  leave_type: "Earned Leave",
  start_date: start,
  end_date: end,
  is_half_day: half,
  status,
});

describe("leave balance day counting", () => {
  it("counts an approved leave that falls outside a capped recent list", () => {
    // One approved day, older than the 10 most recent requests.
    const older = row("2026-02-13");
    // The 10 most recent requests, none of which consume leave.
    const recent = Array.from({ length: 10 }, (_, i) =>
      row(`2026-09-${String(i + 1).padStart(2, "0")}`, undefined, false, "rejected"),
    );

    // The capped list alone drops the approved leave: a member holding 8
    // earned leaves would be told they still have all 8.
    expect(sumLeaveDaysByType(recent, TYPE_IDS, OFF)).toEqual({});

    // The full approved year counts it, leaving 7.
    const used = sumLeaveDaysByType([older, ...recent], TYPE_IDS, OFF);
    expect(used).toEqual({ "lt-earned": 1 });
    expect(8 - (used["lt-earned"] || 0)).toBe(7);
  });

  it("skips off days inside a leave range", () => {
    // Fri 13th through Tue 17th: Sat and Sun are not leave days.
    expect(sumLeaveDaysByType([row("2026-02-13", "2026-02-17")], TYPE_IDS, OFF)).toEqual({
      "lt-earned": 3,
    });
  });

  it("counts half days as half, and nothing when they land on an off day", () => {
    expect(sumLeaveDaysByType([row("2026-02-13", "2026-02-13", true)], TYPE_IDS, OFF)).toEqual({
      "lt-earned": 0.5,
    });
    expect(sumLeaveDaysByType([row("2026-02-14", "2026-02-14", true)], TYPE_IDS, OFF)).toEqual({
      "lt-earned": 0,
    });
  });

  it("ignores requests that are not approved when the list carries a status", () => {
    expect(
      sumLeaveDaysByType([row("2026-02-13", "2026-02-13", false, "pending")], TYPE_IDS, OFF),
    ).toEqual({});
  });
});

import { describe, it, expect } from "vitest";
import { countLeaveDays, offDayIndexSet } from "@/lib/leaveAllocation";

const weekend = offDayIndexSet(["saturday", "sunday"]);

describe("leave day count shown on Leave Requests", () => {
  it("counts Mon-Fri as 5 days", () => {
    expect(countLeaveDays("2026-07-06", "2026-07-10", false, weekend, null)).toBe(5);
  });

  it("excludes weekend days inside the range", () => {
    // Mon 6 Jul .. Sun 12 Jul => 7 calendar days, only the 5 weekdays count
    expect(countLeaveDays("2026-07-06", "2026-07-12", false, weekend, null)).toBe(5);
  });

  it("excludes holidays inside the range", () => {
    const holidays = new Set(["2026-07-08"]);
    expect(countLeaveDays("2026-07-06", "2026-07-10", false, weekend, holidays)).toBe(4);
  });

  it("counts a half day as 0.5", () => {
    expect(countLeaveDays("2026-07-08", "2026-07-08", true, weekend, null)).toBe(0.5);
  });

  it("counts a half day on a weekend as 0", () => {
    expect(countLeaveDays("2026-07-11", "2026-07-11", true, weekend, null)).toBe(0);
  });

  it("counts a single working day as 1", () => {
    expect(countLeaveDays("2026-07-08", "2026-07-08", false, weekend, null)).toBe(1);
  });
});

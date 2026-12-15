import { describe, expect, it } from "vitest";
import {
  calculateLastWorkingDay,
  getNoticePeriodMetrics,
  isServingNotice,
} from "@/lib/noticePeriod";

describe("notice period tracking", () => {
  it("adds 30 calendar days to the resignation date", () => {
    expect(calculateLastWorkingDay("2026-11-18", 30)).toBe("2026-12-18");
  });

  it("calculates across a month boundary", () => {
    expect(calculateLastWorkingDay("2026-12-20", 15)).toBe("2027-01-04");
  });

  it("calculates a custom 45-day notice period", () => {
    expect(calculateLastWorkingDay("2026-11-18", 45)).toBe("2027-01-02");
  });

  it("rejects a missing or non-positive notice period", () => {
    expect(calculateLastWorkingDay("2026-11-18", 0)).toBe("");
    expect(calculateLastWorkingDay("", 30)).toBe("");
  });

  it("counts remaining calendar days and served progress", () => {
    expect(getNoticePeriodMetrics("2026-11-01", "2026-11-30", "2026-11-16")).toEqual({
      daysLeft: 14,
      progress: 52,
      totalDays: 29,
    });
  });

  it("marks the last working day as complete", () => {
    expect(getNoticePeriodMetrics("2026-11-01", "2026-11-30", "2026-11-30")).toEqual({
      daysLeft: 0,
      progress: 100,
      totalDays: 29,
    });
  });

  it("keeps overdue exits visible with a negative countdown", () => {
    expect(getNoticePeriodMetrics("2026-10-01", "2026-10-30", "2026-11-02").daysLeft).toBe(-3);
  });

  it("includes only active members with complete notice details", () => {
    expect(isServingNotice({
      is_active: true,
      resignation_date: "2026-11-01",
      last_working_day: "2026-11-30",
    })).toBe(true);
    expect(isServingNotice({
      is_active: false,
      resignation_date: "2026-11-01",
      last_working_day: "2026-11-30",
    })).toBe(false);
    expect(isServingNotice({ is_active: true, resignation_date: "2026-11-01" })).toBe(false);
  });
});

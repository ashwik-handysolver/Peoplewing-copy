import { describe, it, expect } from "vitest";
import { REPORT_PRESETS, reportRange } from "@/lib/attendanceReportRange";

/** whole calendar months covered by a window */
const monthSpan = (from: Date, to: Date) =>
  (to.getFullYear() * 12 + to.getMonth()) - (from.getFullYear() * 12 + from.getMonth());

const nov = new Date(2026, 10, 5, 9, 48); // Thu 5 Nov 2026

describe("attendance report period windows", () => {
  it("offers five presets", () => {
    expect(REPORT_PRESETS.map((p) => p.label)).toEqual([
      "Current Month",
      "Last Month",
      "Last 3 Months",
      "Last 6 Months",
      "Last 12 Months",
    ]);
  });

  it("current month runs from the 1st of this month to the 1st of next", () => {
    expect(reportRange("this", nov)).toEqual([new Date(2026, 10, 1), new Date(2026, 11, 1)]);
  });

  it("last month covers only the previous calendar month", () => {
    expect(reportRange("last", nov)).toEqual([new Date(2026, 9, 1), new Date(2026, 10, 1)]);
  });

  it("last 3 months covers three calendar months", () => {
    const [from, to] = reportRange("3m", nov);
    expect([from, to]).toEqual([new Date(2026, 8, 1), new Date(2026, 11, 1)]);
    expect(monthSpan(from, to)).toBe(3);
  });

  it("last 6 months covers six calendar months", () => {
    const [from, to] = reportRange("6m", nov);
    expect([from, to]).toEqual([new Date(2026, 5, 1), new Date(2026, 11, 1)]);
    expect(monthSpan(from, to)).toBe(6);
  });

  it("last 12 months covers twelve calendar months", () => {
    const [from, to] = reportRange("12m", nov);
    expect([from, to]).toEqual([new Date(2025, 11, 1), new Date(2026, 11, 1)]);
    expect(monthSpan(from, to)).toBe(12);
  });

  it("rolls the twelve month window across the year boundary", () => {
    const [from, to] = reportRange("12m", new Date(2026, 0, 15));
    expect([from, to]).toEqual([new Date(2025, 1, 1), new Date(2026, 1, 1)]);
    expect(monthSpan(from, to)).toBe(12);
  });
});

import { describe, expect, it } from "vitest";
import { calculateEarningProration, calculatePayrollDayTotals } from "@/lib/payrollLeave";
import {
  getActiveWorkingDates,
  getEmploymentWindowForMonth,
  isLastWorkingDayInMonth,
} from "@/lib/payrollEmployment";

describe("mid-month employment payroll proration", () => {
  it("pays a November 16 joiner for 11 active days without pre-joining absences", () => {
    const window = getEmploymentWindowForMonth("2026-11-01", "2026-11-30", {
      joined_at: "2026-11-16",
    });
    expect(window).toEqual({ startDate: "2026-11-16", endDate: "2026-11-30", isProrated: true });
    expect(getActiveWorkingDates(["2026-11-13", "2026-11-16", "2026-11-17"], window!)).toEqual([
      "2026-11-16",
      "2026-11-17",
    ]);

    const days = calculatePayrollDayTotals(11, 11, 0, 0, 22);
    expect(days.absentDays).toBe(0);
    expect(days.paidDays).toBe(11);
    expect(days.prorateFactor).toBe(11 / 22);
    expect(calculateEarningProration(22000, 11, 11, 22)).toEqual({
      payable: 11000,
      employmentLoss: 11000,
      attendanceLoss: 0,
    });
  });

  it("pays a November 10 exit for 8 active days without post-exit absences", () => {
    const window = getEmploymentWindowForMonth("2026-11-01", "2026-11-30", {
      last_working_day: "2026-11-10",
    });
    expect(window).toEqual({ startDate: "2026-11-01", endDate: "2026-11-10", isProrated: true });

    const days = calculatePayrollDayTotals(8, 8, 0, 0, 22);
    expect(days.absentDays).toBe(0);
    expect(days.prorateFactor).toBe(8 / 22);
    expect(calculateEarningProration(22000, 8, 8, 22)).toEqual({
      payable: 8000,
      employmentLoss: 14000,
      attendanceLoss: 0,
    });
  });

  it("keeps actual unpaid time inside the active window separate from service proration", () => {
    const days = calculatePayrollDayTotals(11, 10, 0, 1, 22);
    expect(days.absentDays).toBe(0);
    expect(calculateEarningProration(22000, 11, 10, 22)).toEqual({
      payable: 10000,
      employmentLoss: 11000,
      attendanceLoss: 1000,
    });
  });

  it("excludes employees whose service ended before the month or starts after it", () => {
    expect(getEmploymentWindowForMonth("2026-11-01", "2026-11-30", {
      joined_at: "2026-12-01",
    })).toBeNull();
    expect(getEmploymentWindowForMonth("2026-11-01", "2026-11-30", {
      last_working_day: "2026-10-31",
    })).toBeNull();
  });

  it("shows an inactive employee's final payslip only in the exit month", () => {
    expect(isLastWorkingDayInMonth("2026-11-10", "2026-11-01", "2026-11-30")).toBe(true);
    expect(isLastWorkingDayInMonth("2026-11-10", "2026-12-01", "2026-12-31")).toBe(false);
    expect(isLastWorkingDayInMonth(null, "2026-11-01", "2026-11-30")).toBe(false);
  });
});

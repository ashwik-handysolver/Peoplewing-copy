import { describe, expect, it } from "vitest";
import { calculatePayrollDayTotals, splitLossOfPay, splitPaidAndUnpaidLeaveDays } from "@/lib/payrollLeave";

describe("payroll leave classification", () => {
  it("deducts two LWP days without calling them absent or using paid leave", () => {
    const result = calculatePayrollDayTotals(22, 18, 2, 2);
    expect(result.paidLeaveDays).toBe(2);
    expect(result.unpaidLeaveDays).toBe(2);
    expect(result.absentDays).toBe(0);
    expect(result.paidDays).toBe(20);
    expect(result.prorateFactor).toBe(20 / 22);
  });

  it("keeps ordinary absence separate from paid leave", () => {
    const result = calculatePayrollDayTotals(22, 18, 2, 0);
    expect(result.paidLeaveDays).toBe(2);
    expect(result.unpaidLeaveDays).toBe(0);
    expect(result.absentDays).toBe(2);
    expect(result.paidDays).toBe(20);
    expect(result.prorateFactor).toBe(20 / 22);
  });

  it("does not double-count overlapping paid and unpaid requests", () => {
    const all = { "2026-11-10": 1, "2026-11-11": 1 };
    const paid = { "2026-11-10": 1, "2026-11-11": 0.5 };
    const unpaid = { "2026-11-10": 1, "2026-11-11": 1 };
    expect(splitPaidAndUnpaidLeaveDays(all, paid, unpaid)).toEqual({
      paidLeaveDays: 1,
      unpaidLeaveDays: 1,
    });
  });

  it("splits the salary loss between LWP and absence exactly once", () => {
    expect(splitLossOfPay(10000, 1, 1)).toEqual({ absentLoss: 5000, unpaidLeaveLoss: 5000 });
    expect(splitLossOfPay(10000, 0, 2)).toEqual({ absentLoss: 0, unpaidLeaveLoss: 10000 });
  });
});

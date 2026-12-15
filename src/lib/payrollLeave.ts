export interface PayrollDayTotals {
  paidLeaveDays: number;
  unpaidLeaveDays: number;
  absentDays: number;
  paidDays: number;
  prorateFactor: number;
}

/**
 * Paid leave preserves salary, approved unpaid leave reduces salary, and only
 * the remaining active-window working days are treated as unexplained absence.
 * workingDays is the employee's active window; totalWorkingDays is the whole
 * payroll month. The optional fifth argument keeps regular-month callers
 * unchanged while allowing mid-month service proration.
 */
export function calculatePayrollDayTotals(
  workingDays: number,
  presentDays: number,
  paidLeaveDays: number,
  unpaidLeaveDays: number,
  totalWorkingDays = workingDays,
): PayrollDayTotals {
  const total = Math.max(0, totalWorkingDays);
  const active = Math.min(Math.max(0, workingDays), total);
  const present = Math.max(0, presentDays);
  const paidLeave = Math.max(0, paidLeaveDays);
  const unpaidLeave = Math.max(0, unpaidLeaveDays);
  const paidDays = Math.min(active, present + paidLeave);

  return {
    paidLeaveDays: paidLeave,
    unpaidLeaveDays: unpaidLeave,
    absentDays: Math.max(0, active - present - paidLeave - unpaidLeave),
    paidDays,
    prorateFactor: total > 0 ? paidDays / total : 1,
  };
}

/**
 * Split an earning into the loss caused by dates outside employment and the
 * loss caused by unpaid time inside the active employment window.
 */
export function calculateEarningProration(
  amount: number,
  activeWorkingDays: number,
  paidDays: number,
  totalWorkingDays: number,
): { payable: number; employmentLoss: number; attendanceLoss: number } {
  const total = Math.max(0, totalWorkingDays);
  const employmentFactor = total > 0 ? Math.max(0, activeWorkingDays) / total : 1;
  const payableFactor = total > 0 ? Math.max(0, paidDays) / total : 1;
  const employmentPayable = Math.round(amount * employmentFactor);
  const payable = Math.round(amount * payableFactor);

  return {
    payable,
    employmentLoss: Math.max(0, amount - employmentPayable),
    attendanceLoss: Math.max(0, employmentPayable - payable),
  };
}

type LeaveDateMap = Record<string, number>;

/**
 * Combine overlapping requests without deducting the same date twice. When
 * paid and unpaid requests overlap equally, the paid request takes precedence.
 */
export function splitPaidAndUnpaidLeaveDays(
  allLeaveDates: LeaveDateMap,
  paidLeaveDates: LeaveDateMap,
  unpaidLeaveDates: LeaveDateMap,
): { paidLeaveDays: number; unpaidLeaveDays: number } {
  let paidLeaveDays = 0;
  let unpaidLeaveDays = 0;

  Object.keys(allLeaveDates).forEach((date) => {
    const paid = paidLeaveDates[date] || 0;
    const unpaid = unpaidLeaveDates[date] || 0;
    if (paid >= unpaid) paidLeaveDays += paid;
    else unpaidLeaveDays += unpaid;
  });

  return { paidLeaveDays, unpaidLeaveDays };
}

/** Split the already-calculated earnings loss into clear payslip lines. */
export function splitLossOfPay(
  totalLoss: number,
  absentDays: number,
  unpaidLeaveDays: number,
): { absentLoss: number; unpaidLeaveLoss: number } {
  const loss = Math.max(0, Math.round(totalLoss));
  const totalUnpaidDays = Math.max(0, absentDays) + Math.max(0, unpaidLeaveDays);
  if (loss === 0 || totalUnpaidDays === 0) return { absentLoss: 0, unpaidLeaveLoss: 0 };

  const unpaidLeaveLoss = absentDays <= 0
    ? loss
    : unpaidLeaveDays <= 0
      ? 0
      : Math.round(loss * (unpaidLeaveDays / totalUnpaidDays));

  return { absentLoss: loss - unpaidLeaveLoss, unpaidLeaveLoss };
}

interface WithdrawLeaveOptions {
  allowPast?: boolean;
  today?: Date;
}

function localDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/** Members may withdraw current/future approved leave; HR may also correct past leave. */
export function canWithdrawApprovedLeave(
  status: string,
  startDate: string,
  options: WithdrawLeaveOptions = {},
): boolean {
  if (status !== "approved") return false;
  if (options.allowPast) return true;
  return startDate.slice(0, 10) >= localDateKey(options.today ?? new Date());
}

/** Leave-type corrections are exposed only on the HR screen and only for approved rows. */
export function canEditApprovedLeaveType(status: string): boolean {
  return status === "approved";
}

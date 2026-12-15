export interface EmploymentDates {
  joined_at?: string | null;
  last_working_day?: string | null;
}

export interface EmploymentWindow {
  startDate: string;
  endDate: string;
  isProrated: boolean;
}

function datePart(value?: string | null): string | null {
  return value ? value.slice(0, 10) : null;
}

/**
 * Clip an employee's service dates to a payroll month using date-only strings.
 * A missing joining or exit date leaves that side of the month open.
 */
export function getEmploymentWindowForMonth(
  monthStart: string,
  monthEnd: string,
  employment: EmploymentDates,
): EmploymentWindow | null {
  const joinedAt = datePart(employment.joined_at);
  const lastWorkingDay = datePart(employment.last_working_day);
  const startDate = joinedAt && joinedAt > monthStart ? joinedAt : monthStart;
  const endDate = lastWorkingDay && lastWorkingDay < monthEnd ? lastWorkingDay : monthEnd;

  if (startDate > endDate) return null;

  return {
    startDate,
    endDate,
    isProrated: startDate !== monthStart || endDate !== monthEnd,
  };
}

export function isDateInEmploymentWindow(date: string, window: EmploymentWindow): boolean {
  return date >= window.startDate && date <= window.endDate;
}

export function getActiveWorkingDates(workingDates: string[], window: EmploymentWindow): string[] {
  return workingDates.filter((date) => isDateInEmploymentWindow(date, window));
}

/** Include an inactive employee's final payslip only in their exit month. */
export function isLastWorkingDayInMonth(
  lastWorkingDay: string | null | undefined,
  monthStart: string,
  monthEnd: string,
): boolean {
  const date = datePart(lastWorkingDay);
  return Boolean(date && date >= monthStart && date <= monthEnd);
}

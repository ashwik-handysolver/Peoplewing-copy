// Shared helper to compute the effective leave allocation for a user at a given date,
// honoring:
//   - Tenure-based tiers (highest matching tier wins; below the lowest, base max_days applies)
//   - Assignment frequency (yearly / half_yearly / quarterly / monthly)
//   - Distribution (fixed = whole period granted at start; pro_rata = accrues linearly)
//
// Returns the *cumulative* days allocated so far in the given year — this is what
// gets displayed as the user's current allowance.

export type Frequency = "monthly" | "quarterly" | "half_yearly" | "yearly";
export type Distribution = "fixed" | "pro_rata";
export interface TenureTier { min_years: number; days: number }

export interface LeaveTypeConfig {
  max_days: number;
  is_paid?: boolean;
  accrual_frequency?: Frequency | null;
  distribution?: Distribution | null;
  tenure_tiers?: TenureTier[] | null;
}

const PERIODS_PER_YEAR: Record<Frequency, number> = {
  yearly: 1,
  half_yearly: 2,
  quarterly: 4,
  monthly: 12,
};

/** Completed years between joined_at and ref (fractional). */
export function completedYears(joinedAt: string | null | undefined, ref: Date = new Date()): number {
  if (!joinedAt) return 0;
  const j = new Date(joinedAt);
  if (isNaN(j.getTime())) return 0;
  const ms = ref.getTime() - j.getTime();
  if (ms <= 0) return 0;
  return ms / (365.25 * 24 * 60 * 60 * 1000);
}

/** Resolve annual max days after applying tenure tiers. */
export function effectiveAnnualDays(lt: LeaveTypeConfig, joinedAt: string | null | undefined, ref: Date = new Date()): number {
  const base = lt.max_days || 0;
  const tiers = Array.isArray(lt.tenure_tiers) ? [...lt.tenure_tiers] : [];
  if (tiers.length === 0) return base;
  const years = completedYears(joinedAt, ref);
  const sorted = tiers
    .filter(t => Number.isFinite(t.min_years) && Number.isFinite(t.days))
    .sort((a, b) => b.min_years - a.min_years); // highest first
  const match = sorted.find(t => years >= t.min_years);
  return match ? match.days : base;
}

/**
 * Cumulative allocation from Jan 1 of the given year up to `ref`.
 * Fixed: adds full per-period amount at the start of each period.
 * Pro-rata: accrues linearly with days elapsed.
 */
export function cumulativeAllocation(
  lt: LeaveTypeConfig,
  joinedAt: string | null | undefined,
  ref: Date = new Date(),
): number {
  const annual = effectiveAnnualDays(lt, joinedAt, ref);
  if (annual <= 0) return 0;

  const freq: Frequency = (lt.accrual_frequency as Frequency) || "yearly";
  const dist: Distribution = (lt.distribution as Distribution) || "fixed";
  const perYear = PERIODS_PER_YEAR[freq] || 1;
  const perPeriod = annual / perYear;

  const year = ref.getFullYear();
  const yearStart = new Date(year, 0, 1);
  const yearEnd = new Date(year + 1, 0, 1);
  const totalDaysInYear = Math.round((yearEnd.getTime() - yearStart.getTime()) / 86400000);
  const daysElapsed = Math.max(0, Math.min(totalDaysInYear,
    Math.floor((ref.getTime() - yearStart.getTime()) / 86400000) + 1
  ));

  if (freq === "yearly") {
    return dist === "pro_rata"
      ? Math.round((annual * daysElapsed / totalDaysInYear) * 100) / 100
      : annual;
  }

  // Build period boundaries within the year
  const boundaries: Date[] = [];
  if (freq === "monthly") {
    for (let m = 0; m <= 12; m++) boundaries.push(new Date(year, m, 1));
  } else if (freq === "quarterly") {
    for (let q = 0; q <= 4; q++) boundaries.push(new Date(year, q * 3, 1));
  } else if (freq === "half_yearly") {
    for (let h = 0; h <= 2; h++) boundaries.push(new Date(year, h * 6, 1));
  }

  // Find current period index
  let idx = 0;
  for (let i = 0; i < boundaries.length - 1; i++) {
    if (ref >= boundaries[i] && ref < boundaries[i + 1]) { idx = i; break; }
    if (ref >= boundaries[boundaries.length - 1]) idx = boundaries.length - 2;
  }

  if (dist === "fixed") {
    // Full amount for every period whose start has passed (including current)
    return Math.round(perPeriod * (idx + 1) * 100) / 100;
  }

  // pro_rata: completed periods full + fractional current
  const periodStart = boundaries[idx];
  const periodEnd = boundaries[idx + 1];
  const periodDays = Math.round((periodEnd.getTime() - periodStart.getTime()) / 86400000);
  const elapsedInPeriod = Math.min(periodDays,
    Math.floor((ref.getTime() - periodStart.getTime()) / 86400000) + 1
  );
  const fractional = perPeriod * (elapsedInPeriod / periodDays);
  return Math.round((perPeriod * idx + fractional) * 100) / 100;
}

// ---------------------------------------------------------------------------
// Leave day counting — weekends (off days) and holidays must NEVER be deducted
// from a user's balance, even when they fall inside a leave range.
// ---------------------------------------------------------------------------

const DAY_NAME_INDEX: Record<string, number> = {
  sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6,
};

export function offDayIndexSet(offDays?: string[] | null): Set<number> {
  const list = offDays && offDays.length ? offDays : ["saturday", "sunday"];
  return new Set(list.map((d) => DAY_NAME_INDEX[String(d).toLowerCase()]).filter((n) => n !== undefined));
}

/** Parse a yyyy-MM-dd string as a local date (avoids UTC shifting). */
function parseLocal(d: string | Date): Date {
  if (d instanceof Date) return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const [y, m, day] = String(d).slice(0, 10).split("-").map(Number);
  return new Date(y, (m || 1) - 1, day || 1);
}

function toKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * Number of leave days actually consumed between two dates,
 * excluding configured off days and holidays.
 */
export function countLeaveDays(
  startDate: string | Date,
  endDate: string | Date,
  isHalfDay: boolean,
  offDays?: Set<number> | string[] | null,
  holidayDates?: Set<string> | null,
): number {
  const offSet = offDays instanceof Set ? offDays : offDayIndexSet(offDays as string[] | null | undefined);
  const start = parseLocal(startDate);
  const end = parseLocal(endDate || startDate);
  if (end < start) return 0;
  if (isHalfDay) {
    const isOff = offSet.has(start.getDay()) || !!holidayDates?.has(toKey(start));
    return isOff ? 0 : 0.5;
  }
  let count = 0;
  const d = new Date(start);
  while (d <= end) {
    if (!offSet.has(d.getDay()) && !holidayDates?.has(toKey(d))) count++;
    d.setDate(d.getDate() + 1);
  }
  return count;
}

/** A member's leave request, as stored in `leave_requests`. */
export interface LeaveUsageRow {
  leave_type?: string | null;
  start_date: string;
  end_date: string;
  is_half_day?: boolean | null;
  status?: string | null;
}

/**
 * Days consumed per leave type id, from a member's approved leave requests.
 *
 * `rows` must be the member's *complete* approved set for the leave year. A
 * list capped to the N most recent requests silently drops older approved
 * leaves and overstates the remaining balance.
 *
 * Rows that carry a `status` are filtered here; rows from an already
 * status-filtered query pass through untouched.
 */
export function sumLeaveDaysByType(
  rows: LeaveUsageRow[],
  typeIdByName: Record<string, string>,
  offDays?: Set<number> | string[] | null,
  holidayDates?: Set<string> | null,
): Record<string, number> {
  const used: Record<string, number> = {};
  rows
    .filter((l) => !l.status || l.status === "approved")
    .forEach((l) => {
      const typeId = typeIdByName[(l.leave_type || "").toLowerCase()];
      if (!typeId) return;
      const days = countLeaveDays(l.start_date, l.end_date, !!l.is_half_day, offDays, holidayDates);
      used[typeId] = (used[typeId] || 0) + days;
    });
  return used;
}


/**
 * Clamp a leave's dates to a single calendar year, so a leave crossing
 * Dec 31 / Jan 1 deducts only the days that fall inside that year.
 * Pair with an overlap query: start_date <= Dec 31 AND end_date >= Jan 1.
 */
export function clipLeaveToYear<T extends { start_date: string; end_date: string }>(row: T, year: number): T {
  const yStart = `${year}-01-01`;
  const yEnd = `${year}-12-31`;
  const s = String(row.start_date).slice(0, 10);
  const e = String(row.end_date || row.start_date).slice(0, 10);
  return { ...row, start_date: s < yStart ? yStart : s, end_date: e > yEnd ? yEnd : e };
}

/** Reason prefix that marks a carry-forward adjustment, used to prevent duplicate rollovers. */
export const carryForwardReason = (fromYear: number) => `Carry forward from ${fromYear}`;

/** Days to carry into next year: unused closing balance, never negative, optionally capped. */
export function carryForwardDays(closing: number, cap: number | null | undefined): number {
  let d = Math.max(0, closing);
  if (cap != null && cap >= 0) d = Math.min(d, cap);
  return Math.round(d * 100) / 100;
}

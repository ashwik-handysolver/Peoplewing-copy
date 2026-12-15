export interface LeaveRow { user_id: string; created_at: string; start_date: string; status: string }

export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

const dayNum = (ymd: string) => {
  const [y, m, d] = ymd.slice(0, 10).split("-").map(Number);
  return Date.UTC(y, m - 1, d) / 86400000;
};
// Local calendar date of a timestamp as YYYY-MM-DD
const localYmd = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
// Monday = 0 ... Sunday = 6
const weekdayIdx = (ymd: string) => (new Date(dayNum(ymd) * 86400000).getUTCDay() + 6) % 7;

/** Whole days between the day a leave was applied and the leave's first day (never negative). */
export function leadDays(l: LeaveRow): number {
  return Math.max(0, dayNum(l.start_date) - dayNum(localYmd(l.created_at)));
}

export const countsLeave = (l: LeaveRow) => l.status === "approved" || l.status === "pending";

export function leaveInsights(leaves: LeaveRow[]) {
  const valid = leaves.filter(countsLeave);
  const applied = [0, 0, 0, 0, 0, 0, 0];
  const taken = [0, 0, 0, 0, 0, 0, 0];
  let leadSum = 0;
  valid.forEach((l) => {
    applied[weekdayIdx(localYmd(l.created_at))]++;
    taken[weekdayIdx(l.start_date)]++;
    leadSum += leadDays(l);
  });
  const top = (arr: number[]) => (valid.length ? WEEKDAYS[arr.indexOf(Math.max(...arr))] : null);
  return {
    count: valid.length,
    avgLead: valid.length ? leadSum / valid.length : null,
    sameDay: valid.filter((l) => leadDays(l) === 0).length,
    applied, taken,
    topApplied: top(applied),
    topTaken: top(taken),
  };
}

export const fmtDays = (d: number | null) => (d == null ? "—" : `${d.toFixed(1)} day${d.toFixed(1) === "1.0" ? "" : "s"}`);

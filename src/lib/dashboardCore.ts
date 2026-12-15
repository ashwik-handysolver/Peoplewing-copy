// Keeps the member dashboard usable while the backend is slow.
//
// The dashboard never replaces itself with a full-page error. When the core
// reads (profile, today's attendance, company settings) fail, it shows the
// last known status from this tab and re-tries a few times, slowly, so a
// struggling database is not hit by a wave of instant retries.

const SNAPSHOT_PREFIX = "peoplewing-today-attendance:";

export interface TodayAttendanceRow {
  id: string;
  clock_in: string;
  clock_out: string | null;
  is_wfh?: boolean | null;
  distance_meters?: number | null;
}

const CORE_RETRY_DELAYS_MS = [20_000, 45_000, 90_000];

/** Delay before the next automatic core re-read, or null once attempts are used up. */
export function coreRetryDelay(attempt: number, random: () => number = Math.random): number | null {
  const base = CORE_RETRY_DELAYS_MS[attempt];
  if (base === undefined) return null;
  return base + Math.floor(random() * 5_000);
}

// Session storage only: personal attendance never outlives the tab.
const snapshotKey = (userId: string, day: string) => `${SNAPSHOT_PREFIX}${userId}:${day}`;

export function saveTodaySnapshot(userId: string, day: string, rows: TodayAttendanceRow[]): void {
  try {
    sessionStorage.setItem(snapshotKey(userId, day), JSON.stringify(rows));
  } catch { /* best effort */ }
}

export function readTodaySnapshot(userId: string, day: string): TodayAttendanceRow[] | null {
  try {
    const raw = sessionStorage.getItem(snapshotKey(userId, day));
    if (!raw) return null;
    const rows = JSON.parse(raw);
    return Array.isArray(rows) ? rows : null;
  } catch {
    return null;
  }
}

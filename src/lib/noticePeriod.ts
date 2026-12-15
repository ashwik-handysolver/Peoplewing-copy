export interface NoticePeriodProfile {
  is_active: boolean;
  resignation_date?: string | null;
  notice_period_days?: number | null;
  exit_reason?: string | null;
  last_working_day?: string | null;
}

export interface NoticePeriodMetrics {
  daysLeft: number;
  progress: number;
  totalDays: number;
}

export const EXIT_REASONS = [
  "Better Opportunity",
  "Relocation",
  "Higher Studies",
  "Personal",
  "Involuntary",
  "Other",
] as const;

const DAY_MS = 24 * 60 * 60 * 1000;

function utcDay(date: string): number {
  const [year, month, day] = date.split("-").map(Number);
  return Date.UTC(year, month - 1, day);
}

function toDateInputValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function calculateLastWorkingDay(resignationDate: string, noticePeriodDays: number): string {
  if (!resignationDate || !Number.isInteger(noticePeriodDays) || noticePeriodDays <= 0) return "";
  const result = new Date(utcDay(resignationDate) + noticePeriodDays * DAY_MS);
  const year = result.getUTCFullYear();
  const month = String(result.getUTCMonth() + 1).padStart(2, "0");
  const day = String(result.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getNoticePeriodMetrics(
  resignationDate: string,
  lastWorkingDay: string,
  today = toDateInputValue(new Date()),
): NoticePeriodMetrics {
  const daysLeft = Math.round((utcDay(lastWorkingDay) - utcDay(today)) / DAY_MS);
  const totalDays = Math.max(0, Math.round((utcDay(lastWorkingDay) - utcDay(resignationDate)) / DAY_MS));
  const elapsedDays = Math.round((utcDay(today) - utcDay(resignationDate)) / DAY_MS);
  const progress = totalDays === 0
    ? (daysLeft <= 0 ? 100 : 0)
    : Math.min(100, Math.max(0, Math.round((elapsedDays / totalDays) * 100)));

  return { daysLeft, progress, totalDays };
}

export function isServingNotice(member: NoticePeriodProfile): boolean {
  return member.is_active && Boolean(member.resignation_date && member.last_working_day);
}

export function formatNoticeDate(date: string): string {
  return new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export type ReportPreset = "this" | "last" | "3m" | "6m" | "12m";

export const REPORT_PRESETS: { key: ReportPreset; label: string }[] = [
  { key: "this", label: "Current Month" },
  { key: "last", label: "Last Month" },
  { key: "3m", label: "Last 3 Months" },
  { key: "6m", label: "Last 6 Months" },
  { key: "12m", label: "Last 12 Months" },
];

/**
 * [from, to) window for a preset. Windows always start on the 1st of a month and
 * end on the 1st of the month after the current one, so the current month is included.
 */
export function reportRange(p: ReportPreset, now: Date = new Date()): [Date, Date] {
  const y = now.getFullYear();
  const m = now.getMonth();
  if (p === "this") return [new Date(y, m, 1), new Date(y, m + 1, 1)];
  if (p === "last") return [new Date(y, m - 1, 1), new Date(y, m, 1)];
  const back = p === "3m" ? 2 : p === "6m" ? 5 : 11;
  return [new Date(y, m - back, 1), new Date(y, m + 1, 1)];
}

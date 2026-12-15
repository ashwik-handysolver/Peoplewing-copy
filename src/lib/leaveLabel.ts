/**
 * Returns a display label for a leave type, avoiding duplicated "Leave" words
 * when the leave type name already ends with "leave" (e.g. "Earned Leave").
 */
export function leaveTypeLabel(name?: string | null): string {
  const value = (name ?? "").trim();
  if (!value) return "Leave";
  return /leave\s*$/i.test(value) ? value : `${value} Leave`;
}

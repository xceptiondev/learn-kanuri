/** Calendar days in the phone's own time zone, as YYYY-MM-DD (what a learner calls "today"). */
export function dayKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Adds whole days to a YYYY-MM-DD key (noon avoids daylight-saving edges). */
export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number);
  const date = new Date(y!, (m ?? 1) - 1, d ?? 1, 12);
  date.setDate(date.getDate() + n);
  return dayKey(date);
}

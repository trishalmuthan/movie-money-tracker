/**
 * Today's date as YYYY-MM-DD in the viewer's own time zone.
 * (Date.toISOString() is UTC, which turns a late-evening visit into "tomorrow".)
 */
export function todayIso(): string {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

/** The years some dates fall in, newest first: ["2026", "2025"]. */
export const yearsOf = (dates: Iterable<string>): string[] =>
  [...new Set([...dates].map((day) => day.slice(0, 4)))].toSorted().toReversed()

/** Whether `year` is the one we're in, so its figures are "so far". */
export function isCurrentYear(year: number): boolean {
  return String(year) === todayIso().slice(0, 4)
}

/** "2026-02-15" as a local date. (new Date("2026-02-15") is UTC midnight: the 14th in the US.) */
function localDate(iso: string): Date {
  const [year, month, day = 1] = iso.split('-').map(Number)
  return new Date(year, month - 1, day)
}

/** Whole days from one date to another; negative when it's earlier. */
export function daysBetween(from: string, to: string): number {
  // Rounded, since a day the clocks change isn't 24 hours.
  return Math.round((localDate(to).getTime() - localDate(from).getTime()) / 86_400_000)
}

/** "2026-02-15" → "Feb 15" */
export function shortDate(iso: string): string {
  return localDate(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

/** "2026-01" → "2025-12" */
export function monthBefore(yearMonth: string): string {
  const [year, month] = yearMonth.split('-').map(Number)
  return month === 1 ? `${year - 1}-12` : `${year}-${String(month - 1).padStart(2, '0')}`
}

/** "2026-02" → "February 2026" */
export function monthLabel(yearMonth: string): string {
  return localDate(yearMonth).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
}

/** "2026-01-01" → "Jan 1, 2026" */
export function longDate(iso: string): string {
  return localDate(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

/** 22 → "22nd", for billing days ("billed on the 22nd"). */
export function ordinal(day: number): string {
  const teens = day % 100 >= 11 && day % 100 <= 13
  const suffix = teens ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[day % 10] ?? 'th'
  return `${day}${suffix}`
}

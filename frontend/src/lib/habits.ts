import type { FilmSeen } from '../api/films'
import { guestsOf } from './guests'

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

const DAY_MS = 86_400_000
const ENOUGH_FOR_A_HABIT = 5

export type Habits = {
  visits: number
  /** Visits on each weekday, Sunday first. */
  weekdays: number[]
  /** Most visits first. */
  theaters: { chainId: number; visits: number; usual: number | null; first: string; last: string }[]
  /** Visits alone, with one guest, with two, and with three or more. */
  parties: [alone: number, one: number, two: number, more: number]
  /** Guests over all those visits: ones you paid for, and ones who paid their own way. */
  guests: { paidFor: number; ownWay: number }
  /** Average days from one visit to the next; null before there are two. */
  every: number | null
  longestGap: { days: number; from: string; to: string } | null
}

/** How you go to the theater: in one year ("2026"), or ever. */
export function habitsOf(films: FilmSeen[], year: string | null): Habits {
  const log = films
    .flatMap((film) => film.log)
    .filter((visit) => year === null || visit.date.startsWith(`${year}-`))
    .toSorted((a, b) => a.date.localeCompare(b.date))
  const chains = [...new Set(log.map((visit) => visit.chain_id))]
  const parties: Habits['parties'] = [0, 0, 0, 0]
  for (const visit of log) parties[Math.min(guestsOf(visit), 3)]++
  const gaps = log.slice(1).map((visit, i) => ({
    days: dayNumber(visit.date) - dayNumber(log[i].date),
    from: log[i].date,
    to: visit.date,
  }))
  return {
    visits: log.length,
    weekdays: countWeekdays(log.map((visit) => visit.date)),
    theaters: chains
      .map((chainId) => {
        const dates = log.filter((visit) => visit.chain_id === chainId).map((visit) => visit.date)
        const usual = usualDay(countWeekdays(dates))
        return { chainId, visits: dates.length, usual, first: dates[0], last: dates.at(-1)! }
      })
      .toSorted((a, b) => b.visits - a.visits),
    parties,
    guests: {
      paidFor: log.reduce((total, visit) => total + visit.guest_count, 0),
      ownWay: log.reduce((total, visit) => total + visit.joined_count, 0),
    },
    every: gaps.length > 0 ? gaps.reduce((total, gap) => total + gap.days, 0) / gaps.length : null,
    longestGap: gaps.toSorted((a, b) => b.days - a.days)[0] ?? null,
  }
}

export function countWeekdays(dates: string[]): number[] {
  const counts = WEEKDAYS.map(() => 0)
  for (const date of dates) counts[(dayNumber(date) + 4) % 7]++ // day 0 was a Thursday
  return counts
}

/** The weekday that clearly leads, or null when it's a tie or too soon to say. */
export function usualDay(counts: number[]): number | null {
  const most = Math.max(...counts)
  const total = counts.reduce((a, b) => a + b, 0)
  if (total < ENOUGH_FOR_A_HABIT || counts.filter((count) => count === most).length > 1) return null
  return counts.indexOf(most)
}

/** Whole days since 1970. A bare date is read as UTC, so clock changes can't shift it. */
const dayNumber = (iso: string) => Date.parse(iso) / DAY_MS

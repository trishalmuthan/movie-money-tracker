import type { ComingFilm } from '../api/comingSoon'
import type { PlanMonth } from '../api/breakEven'
import { daysBetween, longDate, shortDate } from './dates'

const STILL_SHOWING = 45 // days after opening that a film is probably still in theaters

/** "in 12 days", "Tomorrow", "Out now": how long until you can see it. */
export function countdown(released: string | null, today: string): string {
  if (released === null) return 'No date yet'
  const days = daysBetween(today, released)
  if (days === 1) return 'Tomorrow'
  if (days > 1) return `In ${days} days`
  if (days === 0) return 'Opens today'
  return -days <= STILL_SHOWING ? 'Out now' : `Out since ${longDate(released)}`
}

/** Whether it's likely in theaters on `today`. */
export function isOut(film: ComingFilm, today: string): boolean {
  if (film.release_date === null) return false
  const days = daysBetween(film.release_date, today)
  return days >= 0 && days <= STILL_SHOWING
}

/** What on your list would pay off a subscription this month, or null when there's nothing to suggest. */
export function payoffPlan(wanted: ComingFilm[], plans: PlanMonth[], today: string): string | null {
  const [plan] = plans
    .filter((month) => month.ongoing && month.more_needed > 0)
    .toSorted((a, b) => a.more_needed - b.more_needed)
  if (!plan) return null
  const picks = wanted
    .filter(
      (film) =>
        isOut(film, today) ||
        (film.release_date !== null &&
          film.release_date > today &&
          film.release_date.slice(0, 7) === today.slice(0, 7)),
    )
    .slice(0, plan.more_needed)
  if (picks.length === 0) return null
  const names = picks.map((film) =>
    isOut(film, today) ? film.title : `${film.title} from ${shortDate(film.release_date!)}`,
  )
  const short = plan.more_needed - picks.length
  if (short > 0) names.push(short === 1 ? 'one more film' : `${short} more films`)
  return `See ${listed(names)}, and ${plan.chain_name} pays for itself this month.`
}

const listed = (names: string[]) => new Intl.ListFormat('en-US', { type: 'conjunction' }).format(names)

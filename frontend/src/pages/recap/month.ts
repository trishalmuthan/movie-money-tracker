import type { PlanMonth } from '../../api/breakEven'
import type { Dashboard, YearFigures } from '../../api/dashboard'
import type { FilmSeen } from '../../api/films'
import { buddiesOf, outingsOf } from '../../lib/buddies'
import { monthBefore } from '../../lib/dates'
import { guestsOf } from '../../lib/guests'

export type MonthRecap = {
  month: string
  /** Films seen that month in the order you first saw them. */
  films: FilmSeen[]
  visits: number
  minutes: number
  spent: number
  /** Visits the month before, or null if your history doesn't go back that far. */
  before: number | null
  /** The last earlier month with at least as many visits, or null if this is your busiest yet. */
  asBusy: string | null
  plan: PlanMonth | undefined
  /** Visits someone came along on, and whoever came most, unless nobody stands out. */
  together: number
  buddy: { name: string; visits: number } | undefined
}

/** Everything the slides of a month say, or null when you didn't go. */
export function buildMonth(
  month: string,
  dashboard: Dashboard,
  films: FilmSeen[],
  plans: PlanMonth[],
): MonthRecap | null {
  const months = dashboard.years.flatMap((year: YearFigures) => year.months)
  const figures = months.find((m) => m.month === month)
  const inMonth = films
    .map((film) => ({ ...film, log: film.log.filter((visit) => visit.date.startsWith(`${month}-`)) }))
    .filter((film) => film.log.length > 0)
  const outings = outingsOf(inMonth).toReversed()
  if (!figures || outings.length === 0) return null
  const [first, second] = buddiesOf(inMonth)
  const busy = months
    .filter((m) => m.month < month && m.movies >= outings.length)
    .map((m) => m.month)
    .toSorted()
  return {
    month,
    films: [...new Set(outings.map((o) => o.film))],
    visits: outings.length,
    minutes: outings.reduce((total, { film }) => total + (film.runtime ?? 0), 0),
    spent: figures.spent,
    before: months.find((m) => m.month === monthBefore(month))?.movies ?? null,
    asBusy: busy.at(-1) ?? null,
    plan: plans
      .filter((plan) => plan.month === month)
      .toSorted((a, b) => b.worth - b.fee - (a.worth - a.fee))[0],
    together: outings.filter(({ visit }) => guestsOf(visit) > 0).length,
    buddy:
      first && first.outings.length > (second?.outings.length ?? 0)
        ? { name: first.name, visits: first.outings.length }
        : undefined,
  }
}

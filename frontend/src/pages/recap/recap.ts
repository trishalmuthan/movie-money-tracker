import type { Chain } from '../../api/chains'
import type { PlanMonth } from '../../api/breakEven'
import type { YearFigures } from '../../api/dashboard'
import type { Facts, FilmSeen } from '../../api/films'

type Visit = FilmSeen['log'][number]

export type Recap = {
  year: number
  figures: YearFigures
  /** Films seen that year in the order you first saw them. */
  films: FilmSeen[]
  minutes: number
  longest: Facts['longest']
  /** Where you went, most visits first. */
  theaters: { name: string; visits: number }[]
  /** The subscription month whose tickets beat its fee by the most. */
  bestMonth: PlanMonth | undefined
  /** The outing that cost the most, guests included. */
  priciest: { film: FilmSeen; visit: Visit } | undefined
  /** More than one when months tie; empty when too many do to be worth saying. */
  busiest: { months: string[]; movies: number; films: FilmSeen[] }
  genres: Facts['genres']
}

const MOST_TIED = 2

/** Everything the slides of a year say, from what the app already knows. */
export function buildRecap(
  figures: YearFigures,
  films: FilmSeen[],
  plans: PlanMonth[],
  facts: Facts,
  chains: Pick<Chain, 'id' | 'name'>[],
): Recap {
  const { year } = figures
  const outings = films
    .flatMap((film) => film.log.map((visit) => ({ film, visit })))
    .filter(({ visit }) => visit.date.startsWith(`${year}-`))
    .toSorted((a, b) => a.visit.date.localeCompare(b.visit.date) || a.visit.id - b.visit.id)
  const seenIn = (months: string[]) => [
    ...new Set(
      outings.filter(({ visit }) => months.includes(visit.date.slice(0, 7))).map((o) => o.film),
    ),
  ]
  const busiest = leaders(figures.months, (month) => month.movies)
  const busiestMonths = busiest.map((month) => month.month)
  const [priciest] = outings
    .filter(({ visit }) => visit.amount > 0)
    .toSorted((a, b) => b.visit.amount - a.visit.amount)
  const [bestMonth] = plans
    .filter((plan) => plan.month.startsWith(`${year}-`) && plan.worth >= plan.fee)
    .toSorted((a, b) => b.worth - b.fee - (a.worth - a.fee))
  return {
    year,
    figures,
    films: [...new Set(outings.map((o) => o.film))],
    minutes: facts.minutes,
    longest: facts.longest,
    theaters: chains
      .map(({ id, name }) => ({
        name,
        visits: outings.filter(({ visit }) => visit.chain_id === id).length,
      }))
      .filter((theater) => theater.visits > 0)
      .toSorted((a, b) => b.visits - a.visits),
    bestMonth,
    priciest,
    busiest: {
      months: busiestMonths,
      movies: busiest[0]?.movies ?? 0,
      films: seenIn(busiestMonths),
    },
    genres: leaders(facts.genres, (genre) => genre.movies),
  }
}

/** Those with the highest score, unless one is no feat or too many share it. */
function leaders<T>(items: T[], score: (item: T) => number): T[] {
  const best = Math.max(0, ...items.map(score))
  const top = items.filter((item) => score(item) === best)
  return best >= 2 && top.length <= MOST_TIED ? top : []
}

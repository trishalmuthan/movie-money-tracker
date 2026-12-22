import type { PlanMonth } from '../api/breakEven'
import type { FilmSeen } from '../api/films'

export type Badge = {
  id: string
  name: string
  /** What earns it. */
  how: string
  /** The few characters on the coin. */
  mark: string
  have: number
  need: number
  /** The day it was earned, or just the month for subscription ones. Null until then. */
  earned: string | null
}

type Seen = { date: string; film: FilmSeen; guests: number }
type Progress = Pick<Badge, 'have' | 'earned'>

/** Every badge, worked out from what's been logged, so there's nothing to keep in step. */
export function badgesFor(films: FilmSeen[], months: PlanMonth[]): Badge[] {
  const seen: Seen[] = films
    .flatMap((film) => film.log.map((v) => ({ date: v.date, film, guests: v.guest_count, id: v.id })))
    .toSorted((a, b) => a.date.localeCompare(b.date) || a.id - b.id)

  /** `score` is how far along you are after each visit; the badge is earned when it hits `need`. */
  function badge(
    id: string,
    mark: string,
    name: string,
    how: string,
    need: number,
    score: () => (visit: Seen) => number,
  ): Badge {
    return { id, mark, name, how, need, ...furthest(seen, need, score()) }
  }

  const sameDay = () => tally((v) => v.date)
  const sameMonth = () => tally((v) => v.date.slice(0, 7))
  const genres = () => {
    const found = new Set<string>()
    return ({ film }: Seen) => {
      for (const genre of film.genres) found.add(genre)
      return found.size
    }
  }
  const count = () => {
    let n = 0
    return () => ++n
  }
  const hours = () => {
    let minutes = 0
    return ({ film }: Seen) => Math.floor((minutes += film.runtime ?? 0) / 60)
  }

  return [
    badge('first', '1st', 'Opening night', 'Log your first theater visit', 1, count),
    badge('movies-25', '25', 'Regular', 'Go to the theater 25 times', 25, count),
    badge('movies-50', '50', 'Season ticket', 'Go to the theater 50 times', 50, count),
    badge('movies-100', '100', 'Centurion', 'Go to the theater 100 times', 100, count),
    badge('movies-250', '250', 'Part of the furniture', 'Go to the theater 250 times', 250, count),
    badge('double', '2', 'Double feature', 'Make two visits in one day', 2, sameDay),
    badge('triple', '3', 'Triple feature', 'Make three visits in one day', 3, sameDay),
    badge('six', '6', 'Six in a month', 'Make six visits in one month', 6, sameMonth),
    badge('ten', '10', 'Ten in a month', 'Make ten visits in one month', 10, sameMonth),
    badge('weeks', '4wk', 'Every week', 'Go to the theater four weeks in a row', 4, weeksInARow),
    badge('weeks-10', '10wk', 'Standing date', 'Go to the theater ten weeks in a row', 10, weeksInARow),
    badge('hours-24', '24h', 'All day long', 'Spend 24 hours in a theater seat', 24, hours),
    badge('hours-100', '100h', '100 hours in the dark', 'Spend 100 hours in a theater seat', 100, hours),
    badge('hours-250', '250h', 'Nocturnal', 'Spend 250 hours in a theater seat', 250, hours),
    badge('marathon', '3h', 'Marathon', 'Stay in your seat for 3 hours or more', 180, () => (v) => v.film.runtime ?? 0),
    badge('encore', '×2', 'Encore', 'Go back for the same film', 2, () =>
      tally((v) => `${v.film.tmdb_id ?? v.film.title}`),
    ),
    badge('party', '+4', 'Party of five', 'Bring four guests on one visit', 4, () => (v) => v.guests),
    badge('host', '+20', 'Good host', 'Bring guests 20 times in all', 20, () => {
      let guests = 0
      return (v) => (guests += v.guests)
    }),
    badge('genres', '10', 'Bit of everything', 'See 10 genres on the big screen', 10, genres),
    badge('genres-16', '16', 'Omnivore', 'See 16 genres on the big screen', 16, genres),
    badge('classic', '20y', 'Time traveler', 'Catch a film 20 or more years old on the big screen', 20, () => (v) =>
      v.film.year === null ? 0 : Number(v.date.slice(0, 4)) - v.film.year,
    ),
    { id: 'paid', mark: '$', name: 'Paid for itself', how: 'Get your money back from a subscription month', need: 1, ...paidInARow(months, 1) },
    { id: 'paid-3', mark: '$$$', name: 'On a roll', how: 'Get your money back three months in a row', need: 3, ...paidInARow(months, 3) },
    { id: 'paid-6', mark: '6mo', name: 'Half a year free', how: 'Get your money back six months in a row', need: 6, ...paidInARow(months, 6) },
  ]
}

/** Most recently earned first. */
export const earnedOf = (badges: Badge[]) =>
  badges.filter((b) => b.earned !== null).toSorted((a, b) => b.earned!.localeCompare(a.earned!))

/** Closest to being earned first. */
export const toCome = (badges: Badge[]) =>
  badges.filter((b) => b.earned === null).toSorted((a, b) => b.have / b.need - a.have / a.need)

function furthest(seen: Seen[], need: number, score: (visit: Seen) => number): Progress {
  let have = 0
  for (const visit of seen) {
    have = Math.max(have, score(visit))
    if (have >= need) return { have: need, earned: visit.date }
  }
  return { have, earned: null }
}

/** How many visits so far share this one's key. */
function tally(key: (visit: Seen) => string) {
  const counts = new Map<string, number>()
  return (visit: Seen) => {
    const n = (counts.get(key(visit)) ?? 0) + 1
    counts.set(key(visit), n)
    return n
  }
}

function weeksInARow() {
  let last = -Infinity
  let run = 0
  return ({ date }: Seen) => {
    const days = Date.parse(date) / 86_400_000
    const week = Math.floor((days + 3) / 7) // weeks start on Monday; day 0 was a Thursday
    if (week !== last) run = week === last + 1 ? run + 1 : 1
    last = week
    return run
  }
}

/** The longest run of calendar months in which some subscription paid off. */
function paidInARow(months: PlanMonth[], need: number): Progress {
  const paid = [...new Set(months.filter((m) => m.more_needed === 0).map((m) => m.month))].toSorted()
  let have = 0
  let run = 0
  let last = -Infinity
  for (const month of paid) {
    const [year, number] = month.split('-').map(Number)
    const index = year * 12 + number
    run = index === last + 1 ? run + 1 : 1
    last = index
    have = Math.max(have, run)
    if (have >= need) return { have: need, earned: month }
  }
  return { have, earned: null }
}

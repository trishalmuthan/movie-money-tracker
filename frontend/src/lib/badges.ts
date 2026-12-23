import type { PlanMonth } from '../api/breakEven'
import type { FilmSeen } from '../api/films'
import { todayIso } from './dates'
import { guestsOf } from './guests'
import { plural } from './plural'

export type Badge = {
  id: string
  name: string
  /** What earns it. */
  how: string
  /** The few characters on the coin. */
  mark: string
  /** The furthest you've got: a running total, or your best ever for one that starts over. */
  have: number
  need: number
  /** That, in words: "59 of 100 visits", "Best so far: 8 weeks in a row". */
  standing: string
  /** Where you are today, for one that starts over. Your best can't be added to; this can. */
  now: { count: number; text: string } | null
  /** The day it was earned, or just the month for subscription ones. Null until then. */
  earned: string | null
  /** How many times you've done it, or null for a running total, which you only reach once. */
  times: number | null
}

type Seen = {
  date: string
  film: FilmSeen
  /** Everyone who came along. */
  guests: number
  /** The ones whose tickets you paid for. */
  hosted: number
}
type Progress = Pick<Badge, 'have' | 'earned' | 'times'>

/** Whether a visit completes the badge once more, from the score it brought and the one before. */
type Again = (score: number, need: number, before: number) => boolean
type Rules = { words: (n: number) => string; now?: Badge['now']; again?: Again }

/** Any visit that's enough by itself. */
const eachVisit: Again = (score, need) => score >= need
/** Once per day, month or film, on the visit that makes it. */
const eachGroup: Again = (score, need) => score === need
/** Every full set within a streak: eight weeks in a row is four in a row, twice. */
const eachSet: Again = (score, need, before) => score !== before && score % need === 0

/** Every badge, worked out from what's been logged, so there's nothing to keep in step. */
export function badgesFor(films: FilmSeen[], months: PlanMonth[], today = todayIso()): Badge[] {
  const seen: Seen[] = films
    .flatMap((film) => film.log.map((v) => ({ date: v.date, film, guests: guestsOf(v), hosted: v.guest_count, id: v.id })))
    .toSorted((a, b) => a.date.localeCompare(b.date) || a.id - b.id)

  /** `score` is how far along you are after each visit; the badge is earned when it hits `need`. */
  function badge(
    id: string,
    mark: string,
    name: string,
    how: string,
    need: number,
    score: () => (visit: Seen) => number,
    { words, now = null, again }: Rules,
  ): Badge {
    const progress = furthest(seen, need, score(), again)
    return { id, mark, name, how, need, ...progress, standing: words(progress.have), now }
  }

  function paidBadge(id: string, mark: string, name: string, how: string, need: number): Badge {
    const { now, ...progress } = paidInARow(months, need, today)
    const standing = `Best so far: ${plural(progress.have, 'month')} in a row`
    return { id, mark, name, how, need, ...progress, standing, now: streak(now, 'month') }
  }

  const total = (need: number, what: string): Rules => ({ words: (n) => `${n} of ${need} ${what}` })
  const best = (again: Again, what: string, after = '', now: Badge['now'] = null): Rules => ({
    words: (n) => `Best so far: ${plural(n, what)}${after}`,
    now,
    again,
  })
  const thisMonth = seen.filter((v) => v.date.slice(0, 7) === today.slice(0, 7)).length
  const monthNow = { count: thisMonth, text: `This month: ${plural(thisMonth, 'visit')}` }
  const weeksNow = streak(currentWeeks(seen, today), 'week')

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
    badge('first', '1st', 'Opening night', 'Log your first theater visit', 1, count, total(1, 'visits')),
    badge('movies-25', '25', 'Regular', 'Go to the theater 25 times', 25, count, total(25, 'visits')),
    badge('movies-50', '50', 'Season ticket', 'Go to the theater 50 times', 50, count, total(50, 'visits')),
    badge('movies-100', '100', 'Centurion', 'Go to the theater 100 times', 100, count, total(100, 'visits')),
    badge('movies-250', '250', 'Part of the furniture', 'Go to the theater 250 times', 250, count, total(250, 'visits')),
    badge('double', '2', 'Double feature', 'Make two visits in one day', 2, sameDay, best(eachGroup, 'visit', ' in one day')),
    badge('triple', '3', 'Triple feature', 'Make three visits in one day', 3, sameDay, best(eachGroup, 'visit', ' in one day')),
    badge('six', '6', 'Six in a month', 'Make six visits in one month', 6, sameMonth, best(eachGroup, 'visit', ' in one month', monthNow)),
    badge('ten', '10', 'Ten in a month', 'Make ten visits in one month', 10, sameMonth, best(eachGroup, 'visit', ' in one month', monthNow)),
    badge('weeks', '4wk', 'Every week', 'Go to the theater four weeks in a row', 4, weeksInARow, best(eachSet, 'week', ' in a row', weeksNow)),
    badge('weeks-10', '10wk', 'Standing date', 'Go to the theater ten weeks in a row', 10, weeksInARow, best(eachSet, 'week', ' in a row', weeksNow)),
    badge('hours-24', '24h', 'All day long', 'Spend 24 hours in a theater seat', 24, hours, total(24, 'hours')),
    badge('hours-100', '100h', '100 hours in the dark', 'Spend 100 hours in a theater seat', 100, hours, total(100, 'hours')),
    badge('hours-250', '250h', 'Nocturnal', 'Spend 250 hours in a theater seat', 250, hours, total(250, 'hours')),
    badge('marathon', '3h', 'Marathon', 'Stay in your seat for 3 hours or more', 180, () => (v) => v.film.runtime ?? 0, best(eachVisit, 'minute')),
    badge('encore', '×2', 'Encore', 'Go back for the same film', 2, () =>
      tally((v) => `${v.film.tmdb_id ?? v.film.title}`), best(eachGroup, 'visit', ' to one film')),
    badge('party', '+4', 'Party of five', 'Bring four guests on one visit', 4, () => (v) => v.guests, best(eachVisit, 'guest', ' on one visit')),
    badge('host', '+20', 'Good host', 'Pay for 20 guest tickets in all', 20, () => {
      let tickets = 0
      return (v) => (tickets += v.hosted)
    }, total(20, 'guest tickets')),
    badge('genres', '10', 'Bit of everything', 'See 10 genres on the big screen', 10, genres, total(10, 'genres')),
    badge('genres-16', '16', 'Omnivore', 'See 16 genres on the big screen', 16, genres, total(16, 'genres')),
    badge('classic', '20y', 'Time traveler', 'Catch a film 20 or more years old on the big screen', 20, () => (v) =>
      v.film.year === null ? 0 : Number(v.date.slice(0, 4)) - v.film.year, best(eachVisit, 'year', ' old')),
    paidBadge('paid', '$', 'Paid for itself', 'Get your money back from a subscription month', 1),
    paidBadge('paid-3', '$$$', 'On a roll', 'Get your money back three months in a row', 3),
    paidBadge('paid-6', '6mo', 'Half a year free', 'Get your money back six months in a row', 6),
  ]
}

/** Most recently earned first. */
export const earnedOf = (badges: Badge[]) =>
  badges.filter((b) => b.earned !== null).toSorted((a, b) => b.earned!.localeCompare(a.earned!))

/** How much of it counts today: a streak you've lost doesn't. */
export const headway = (badge: Badge) => badge.now?.count ?? badge.have

/** Closest to being earned from here first. */
export const toCome = (badges: Badge[]) =>
  badges
    .filter((b) => b.earned === null)
    .toSorted((a, b) => headway(b) / b.need - headway(a) / a.need)

const streak = (count: number, what: string) => ({
  count,
  text: `Right now: ${count === 0 ? 'no streak' : plural(count, what)}`,
})

function furthest(
  seen: Seen[],
  need: number,
  score: (visit: Seen) => number,
  again?: Again,
): Progress {
  let have = 0
  let before = 0
  let earned: string | null = null
  let times = 0
  for (const visit of seen) {
    const now = score(visit)
    have = Math.max(have, now)
    if (now >= need) earned ??= visit.date
    if (again?.(now, need, before)) times++
    before = now
  }
  return { have: Math.min(have, need), earned, times: again ? times : null }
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

/** A number for the week a day is in, one more each week. */
const weekOf = (date: string) =>
  Math.floor((Date.parse(date) / 86_400_000 + 3) / 7) // weeks start on Monday; day 0 was a Thursday

/** Weeks in a row up to today. This week still has time, so missing it so far doesn't end a streak. */
function currentWeeks(seen: Seen[], today: string): number {
  const last = seen.at(-1)
  if (!last || weekOf(last.date) < weekOf(today) - 1) return 0
  const score = weeksInARow()
  return seen.map(score).at(-1)!
}

function weeksInARow() {
  let last = -Infinity
  let run = 0
  return ({ date }: Seen) => {
    const week = weekOf(date)
    if (week !== last) run = week === last + 1 ? run + 1 : 1
    last = week
    return run
  }
}

const monthIndex = (month: string) => {
  const [year, number] = month.split('-').map(Number)
  return year * 12 + number
}

/** Runs of calendar months in which some subscription paid off: the longest, and the current one. */
function paidInARow(months: PlanMonth[], need: number, today: string): Progress & { now: number } {
  const paid = [...new Set(months.filter((m) => m.more_needed === 0).map((m) => m.month))].toSorted()
  let have = 0
  let earned: string | null = null
  let times = 0
  let run = 0
  let last = -Infinity
  for (const month of paid) {
    const index = monthIndex(month)
    run = index === last + 1 ? run + 1 : 1
    last = index
    have = Math.max(have, run)
    if (have >= need) earned ??= month
    if (run % need === 0) times++
  }
  // This month may yet pay off, so it doesn't end a run that reached last month.
  const alive = last >= monthIndex(today.slice(0, 7)) - 1
  return { have: Math.min(have, need), earned, times, now: alive ? run : 0 }
}

import type { PlanMonth } from '../api/breakEven'
import type { FilmSeen } from '../api/films'
import { todayIso } from './dates'
import { guestsOf } from './guests'
import { plural } from './plural'

/** What a badge is for, in the order the page offers them. */
export const KINDS = ['Visits', 'Streaks', 'Time', 'Company', 'Films', 'Money'] as const
export type Kind = (typeof KINDS)[number]

export type Badge = {
  id: string
  kind: Kind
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
  visit: FilmSeen['log'][number]
  film: FilmSeen
  /** Everyone who came along. */
  guests: number
}
/** A badge before it's put under a kind. */
type Unsorted = Omit<Badge, 'kind'>
type Progress = Pick<Badge, 'have' | 'earned' | 'times'>

/** Whether a visit completes the badge once more, from the score it brought and the one before. */
type Again = (score: number, need: number, before: number) => boolean
type Rules = { words: (n: number) => string; now?: Badge['now']; again?: Again }

/** Any visit that's enough by itself. */
const eachVisit: Again = (score, need) => score >= need
/** Once per day, month or film, on the visit that makes it. */
const eachGroup: Again = (score, need) => score === need
/** Each time it gets there from below, for a score that can stay there a while. */
const eachArrival: Again = (score, need, before) => score >= need && before < need
/** Every full set within a streak: eight weeks in a row is four in a row, twice. */
const eachSet: Again = (score, need, before) => score !== before && score % need === 0

/** Every badge, worked out from what's been logged, so there's nothing to keep in step. */
export function badgesFor(films: FilmSeen[], months: PlanMonth[], today = todayIso()): Badge[] {
  const seen: Seen[] = films
    .flatMap((film) => film.log.map((visit) => ({ date: visit.date, visit, film, guests: guestsOf(visit) })))
    .toSorted((a, b) => a.date.localeCompare(b.date) || a.visit.id - b.visit.id)

  /** `score` is how far along you are after each visit; the badge is earned when it hits `need`. */
  function badge(
    id: string,
    mark: string,
    name: string,
    how: string,
    need: number,
    score: () => (visit: Seen) => number,
    { words, now = null, again }: Rules,
  ): Unsorted {
    const progress = furthest(seen, need, score(), again)
    return { id, mark, name, how, need, ...progress, standing: words(progress.have), now }
  }

  function paidBadge(id: string, mark: string, name: string, how: string, need: number): Unsorted {
    const { now, ...progress } = paidInARow(months, need, today)
    const standing = `Best so far: ${plural(progress.have, 'month')} in a row`
    return { id, mark, name, how, need, ...progress, standing, now: streak(now, 'month') }
  }

  const paid = paidMonths(months)
  function paidTotal(id: string, mark: string, name: string, how: string, need: number): Unsorted {
    const have = Math.min(paid.length, need)
    return {
      id, mark, name, how, need, have, standing: `${have} of ${need} months`, now: null, earned: paid[need - 1] ?? null, times: null,
    }
  }
  const twice = [...new Set(months.filter((m) => m.fee > 0 && m.worth >= 2 * m.fee).map((m) => m.month))].toSorted()
  const twiceOver: Unsorted = {
    id: 'twice', mark: '2×$', name: 'Twice over', how: 'Get double your money back from a subscription month',
    need: 1, have: Math.min(twice.length, 1), standing: twice.length === 0 ? 'Not yet' : 'Done', now: null, earned: twice[0] ?? null, times: twice.length,
  }

  const total = (need: number, what: string): Rules => ({ words: (n) => `${n} of ${need} ${what}` })
  const best = (again: Again, what: string, after = '', now: Badge['now'] = null): Rules => ({
    words: (n) => `Best so far: ${plural(n, what)}${after}`,
    now,
    again,
  })
  const thisMonth = seen.filter((v) => v.date.slice(0, 7) === today.slice(0, 7)).length
  const monthNow = { count: thisMonth, text: `This month: ${plural(thisMonth, 'visit')}` }
  const thisYear = seen.filter((v) => v.date.slice(0, 4) === today.slice(0, 4)).length
  const yearNow = { count: thisYear, text: `This year: ${plural(thisYear, 'visit')}` }
  const weeksNow = streak(currentRun(seen, today, weekOf), 'week')
  const monthsNow = streak(currentRun(seen, today, monthOf), 'month')
  const onTheDay: Rules = { words: (n) => (n === 0 ? 'Not yet' : 'Done'), again: eachVisit }

  const sameDay = () => tally((v) => v.date)
  const sameWeek = () => tally((v) => `${weekOf(v.date)}`)
  const sameMonth = () => tally((v) => v.date.slice(0, 7))
  const sameYear = () => tally((v) => v.date.slice(0, 4))
  const sameFilm = () => tally((v) => `${v.film.tmdb_id ?? v.film.title}`)
  const genres = () => different((v) => v.film.genres)
  const count = () => sum(() => 1)
  const weeksInARow = () => inARow(weekOf)
  const monthsInARow = () => inARow(monthOf)
  const daysInARow = () => inARow(dayOf)
  /** One for a visit like this, so any such visit earns it. */
  const any = (is: (visit: Seen) => boolean) => () => (v: Seen) => Number(is(v))
  const on = (...days: string[]) => any((v) => days.includes(v.date.slice(5)))
  const age = () => (v: Seen) => (v.film.year === null ? 0 : Number(v.date.slice(0, 4)) - v.film.year)
  const length = () => (v: Seen) => v.film.runtime ?? 0
  const hours = () => {
    const minutes = sum(length())
    return (v: Seen) => Math.floor(minutes(v) / 60)
  }

  const byKind: Record<Kind, Unsorted[]> = {
    Visits: [
      badge('first', '1st', 'Opening night', 'Log your first theater visit', 1, count, total(1, 'visits')),
      badge('movies-10', '10', 'Warming up', 'Go to the theater 10 times', 10, count, total(10, 'visits')),
      badge('movies-25', '25', 'Regular', 'Go to the theater 25 times', 25, count, total(25, 'visits')),
      badge('movies-50', '50', 'Season ticket', 'Go to the theater 50 times', 50, count, total(50, 'visits')),
      badge('movies-100', '100', 'Centurion', 'Go to the theater 100 times', 100, count, total(100, 'visits')),
      badge('movies-150', '150', 'Front row fixture', 'Go to the theater 150 times', 150, count, total(150, 'visits')),
      badge('movies-250', '250', 'Part of the furniture', 'Go to the theater 250 times', 250, count, total(250, 'visits')),
      badge('movies-500', '500', 'Name on the seat', 'Go to the theater 500 times', 500, count, total(500, 'visits')),
      badge('double', '2', 'Double feature', 'Make two visits in one day', 2, sameDay, best(eachGroup, 'visit', ' in one day')),
      badge('triple', '3', 'Triple feature', 'Make three visits in one day', 3, sameDay, best(eachGroup, 'visit', ' in one day')),
      badge('week-3', '3/wk', 'Busy week', 'Make three visits in one week', 3, sameWeek, best(eachGroup, 'visit', ' in one week')),
      badge('week-5', '5/wk', 'Basically live here', 'Make five visits in one week', 5, sameWeek, best(eachGroup, 'visit', ' in one week')),
      badge('six', '6', 'Six in a month', 'Make six visits in one month', 6, sameMonth, best(eachGroup, 'visit', ' in one month', monthNow)),
      badge('ten', '10', 'Ten in a month', 'Make ten visits in one month', 10, sameMonth, best(eachGroup, 'visit', ' in one month', monthNow)),
      badge('year-25', '25/y', 'Good year', 'Make 25 visits in one year', 25, sameYear, best(eachGroup, 'visit', ' in one year', yearNow)),
      badge('year-52', '52/y', 'One for every week', 'Make 52 visits in one year', 52, sameYear, best(eachGroup, 'visit', ' in one year', yearNow)),
      badge('chains', '2×', 'Second home', 'Go to theaters from two chains', 2, () => different((v) => [v.visit.chain_id]), total(2, 'chains')),
      badge('home', '50×', 'Brand loyal', 'Go to one chain 50 times', 50, () => tally((v) => `${v.visit.chain_id}`), best(eachGroup, 'visit', ' to one chain')),
    ],
    Streaks: [
      badge('days-2', '2d', 'Back to back', 'Go to the theater two days in a row', 2, daysInARow, best(eachSet, 'day', ' in a row')),
      badge('days-3', '3d', 'Three-day run', 'Go to the theater three days in a row', 3, daysInARow, best(eachSet, 'day', ' in a row')),
      badge('weeks', '4wk', 'Every week', 'Go to the theater four weeks in a row', 4, weeksInARow, best(eachSet, 'week', ' in a row', weeksNow)),
      badge('weeks-10', '10wk', 'Standing date', 'Go to the theater ten weeks in a row', 10, weeksInARow, best(eachSet, 'week', ' in a row', weeksNow)),
      badge('months-6', '6mo', 'Never miss a month', 'Go to the theater six months in a row', 6, monthsInARow, best(eachSet, 'month', ' in a row', monthsNow)),
      badge('months-12', '12mo', 'All year round', 'Go to the theater 12 months in a row', 12, monthsInARow, best(eachSet, 'month', ' in a row', monthsNow)),
    ],
    Time: [
      badge('hours-24', '24h', 'All day long', 'Spend 24 hours in a theater seat', 24, hours, total(24, 'hours')),
      badge('hours-100', '100h', '100 hours in the dark', 'Spend 100 hours in a theater seat', 100, hours, total(100, 'hours')),
      badge('hours-250', '250h', 'Nocturnal', 'Spend 250 hours in a theater seat', 250, hours, total(250, 'hours')),
      badge('hours-500', '500h', 'What sunlight?', 'Spend 500 hours in a theater seat', 500, hours, total(500, 'hours')),
      badge('marathon', '3h', 'Marathon', 'Stay in your seat for 3 hours or more', 180, length, best(eachVisit, 'minute')),
      badge('day-5h', '5h', 'Long sitting', 'Spend 5 hours in a theater seat in one day', 300, () => tally((v) => v.date, length()), best(eachArrival, 'minute', ' in one day')),
      badge('short', '<90', 'In and out', 'See a film under 90 minutes', 1, any((v) => v.film.runtime !== null && v.film.runtime < 90), onTheDay),
      badge('weekdays', '7/7', 'Any day will do', 'Go on every day of the week', 7, () => different((v) => [weekday(v.date)]), total(7, 'days')),
      badge('tuesdays', 'Tue', 'Tuesday regular', 'Go to the theater on 25 Tuesdays', 25, () => different((v) => (weekday(v.date) === TUESDAY ? [v.date] : [])), total(25, 'Tuesdays')),
      badge('weekend', 'S+S', 'Full weekend', 'Go on a Saturday and the Sunday after', 2, weekendDays, best(eachArrival, 'day', ' of a weekend')),
      badge('off-peak', '50', 'Beat the crowds', 'Go 50 times from Monday to Thursday', 50, () => sum((v) => Number(weekday(v.date) < FRIDAY)), total(50, 'visits')),
      badge('calendar', '12', 'Full calendar', 'Go in every month from January to December, in any year', 12, () => different((v) => [v.date.slice(5, 7)]), total(12, 'months')),
      badge('new-year', '1/1', 'First thing', "Go to the theater on New Year's Day", 1, on('01-01'), onTheDay),
      badge('valentine', '2/14', 'Date night', "Go to the theater on Valentine's Day", 1, on('02-14'), onTheDay),
      badge('friday-13', 'F13', 'Feeling lucky', 'Go to the theater on a Friday the 13th', 1, any((v) => weekday(v.date) === FRIDAY && v.date.endsWith('-13')), onTheDay),
      badge('halloween', '10/31', 'Trick or treat', 'Go to the theater on Halloween', 1, on('10-31'), onTheDay),
      badge('christmas', '12/25', 'Home for the holidays', 'Go to the theater on Christmas Eve or Christmas Day', 1, on('12-24', '12-25'), onTheDay),
    ],
    Company: [
      badge('plus-one', '+1', 'Plus one', 'Bring someone with you', 1, any((v) => v.guests > 0), onTheDay),
      badge('party', '+4', 'Party of five', 'Bring four guests on one visit', 4, () => (v) => v.guests, best(eachVisit, 'guest', ' on one visit')),
      badge('party-7', '+7', 'Whole row', 'Bring seven guests on one visit', 7, () => (v) => v.guests, best(eachVisit, 'guest', ' on one visit')),
      badge('company', '25', 'Better together', 'Go with company 25 times', 25, () => sum((v) => Number(v.guests > 0)), total(25, 'visits')),
      badge('solo', 'solo', 'Party of one', 'Go by yourself 25 times', 25, () => sum((v) => Number(v.guests === 0)), total(25, 'visits')),
      badge('host', '+20', 'Good host', 'Pay for 20 guest tickets in all', 20, () => sum((v) => v.visit.guest_count), total(20, 'guest tickets')),
      badge('host-50', '+50', 'Patron of the arts', 'Pay for 50 guest tickets in all', 50, () => sum((v) => v.visit.guest_count), total(50, 'guest tickets')),
      badge('dutch', '½', 'Going Dutch', 'Go 10 times with someone who paid their own way', 10, () => sum((v) => Number(v.visit.joined_count > 0)), total(10, 'visits')),
    ],
    Films: [
      badge('encore', '×2', 'Encore', 'Go back for the same film', 2, sameFilm, best(eachGroup, 'visit', ' to one film')),
      badge('encore-3', '×3', "Third time's the charm", 'See the same film in a theater three times', 3, sameFilm, best(eachGroup, 'visit', ' to one film')),
      badge('genres', '10', 'Bit of everything', 'See 10 genres on the big screen', 10, genres, total(10, 'genres')),
      badge('genres-16', '16', 'Omnivore', 'See 16 genres on the big screen', 16, genres, total(16, 'genres')),
      badge('classic', '20y', 'Time traveler', 'Catch a film 20 or more years old on the big screen', 20, age, best(eachVisit, 'year', ' old')),
      badge('classic-50', '50y', 'Golden oldie', 'Catch a film 50 or more years old on the big screen', 50, age, best(eachVisit, 'year', ' old')),
      badge('decades', '4×10', 'Through the ages', 'See films from four different decades on the big screen', 4, () => different((v) => (v.film.year === null ? [] : [Math.floor(v.film.year / 10)])), total(4, 'decades')),
      badge('fright', 'boo', 'Fright night', 'See a horror film in October', 1, any((v) => v.date.slice(5, 7) === '10' && v.film.genres.includes('Horror')), onTheDay),
    ],
    Money: [
      paidBadge('paid', '$', 'Paid for itself', 'Get your money back from a subscription month', 1),
      paidBadge('paid-3', '$$$', 'On a roll', 'Get your money back three months in a row', 3),
      paidBadge('paid-6', '6×$', 'Half a year free', 'Get your money back six months in a row', 6),
      paidBadge('paid-12', '12×$', 'A year on the house', 'Get your money back 12 months in a row', 12),
      paidTotal('paid-10', '10$', 'Good investment', 'Get your money back in 10 months in all', 10),
      paidTotal('paid-25', '25$', 'Blue chip', 'Get your money back in 25 months in all', 25),
      twiceOver,
      badge('nothing', '$0', 'Hands in pockets', 'Make 50 visits with nothing to pay at the door', 50, () => sum((v) => Number(v.visit.amount === 0)), total(50, 'visits')),
    ],
  }
  return KINDS.flatMap((kind) => byKind[kind].map((made) => ({ ...made, kind })))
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

/** How many visits so far share this one's key, or what they add up to. */
function tally(key: (visit: Seen) => string, amount: (visit: Seen) => number = () => 1) {
  const totals = new Map<string, number>()
  return (visit: Seen) => {
    const n = (totals.get(key(visit)) ?? 0) + amount(visit)
    totals.set(key(visit), n)
    return n
  }
}

const sum = (amount: (visit: Seen) => number) => tally(() => '', amount)

/** How many different things there have been so far. */
function different(things: (visit: Seen) => (string | number)[]) {
  const found = new Set<string | number>()
  return (visit: Seen) => {
    for (const thing of things(visit)) found.add(thing)
    return found.size
  }
}

/** How many of this weekend's two days you've been on; none for a weekday. */
function weekendDays() {
  const days = new Map<number, Set<string>>()
  return ({ date }: Seen) => {
    if (weekday(date) < SATURDAY) return 0
    const been = days.get(weekOf(date)) ?? new Set()
    days.set(weekOf(date), been.add(date))
    return been.size
  }
}

// Days, weeks and months as numbers, one more for each that passes.
const dayOf = (date: string) => Date.parse(date) / 86_400_000
const weekOf = (date: string) => Math.floor((dayOf(date) + 3) / 7) // from Monday; day 0 was a Thursday
const monthOf = (date: string) => monthIndex(date.slice(0, 7))

/** 0 for Monday to 6 for Sunday. */
const weekday = (date: string) => (dayOf(date) + 3) % 7
const TUESDAY = 1
const FRIDAY = 4
const SATURDAY = 5

/** The run up to today. The current week or month still has time, so missing it doesn't end one. */
function currentRun(seen: Seen[], today: string, period: (date: string) => number): number {
  const last = seen.at(-1)
  if (!last || period(last.date) < period(today) - 1) return 0
  return seen.map(inARow(period)).at(-1)!
}

/** How many periods in a row there's been a visit in, up to this one. */
function inARow(period: (date: string) => number) {
  let last = -Infinity
  let run = 0
  return ({ date }: Seen) => {
    const now = period(date)
    if (now !== last) run = now === last + 1 ? run + 1 : 1
    last = now
    return run
  }
}

const monthIndex = (month: string) => {
  const [year, number] = month.split('-').map(Number)
  return year * 12 + number
}

/** The months in which some subscription paid off, oldest first. */
const paidMonths = (months: PlanMonth[]) =>
  [...new Set(months.filter((m) => m.more_needed === 0).map((m) => m.month))].toSorted()

/** Runs of calendar months in which some subscription paid off: the longest, and the current one. */
function paidInARow(months: PlanMonth[], need: number, today: string): Progress & { now: number } {
  const paid = paidMonths(months)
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

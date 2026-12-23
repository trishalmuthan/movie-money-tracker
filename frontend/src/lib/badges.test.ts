import { describe, expect, it } from 'vitest'
import type { PlanMonth } from '../api/breakEven'
import type { FilmSeen } from '../api/films'
import { badgesFor, earnedOf, toCome } from './badges'

let id = 0
function film(title: string, dates: string[], extra: Partial<FilmSeen> = {}, guests = 0): FilmSeen {
  const log = dates.map((date) => ({
    id: ++id, date, chain_id: 1, guest_count: guests, joined_count: 0, amount: 0, payment_source: 'free' as const, note: null, buddies: [],
  }))
  return {
    tmdb_id: null, title, year: 2026, poster_url: null, runtime: 100, genres: [], visits: log.length,
    my_cost: 0, guests: 0, last_seen: dates[0], log, ...extra,
  }
}
const month = (name: string, more_needed: number) => ({ month: name, chain_id: 1, more_needed }) as PlanMonth
const get = (films: FilmSeen[], badge: string, months: PlanMonth[] = []) =>
  badgesFor(films, months).find((b) => b.id === badge)

describe('badgesFor', () => {
  it('has nothing earned before the first movie', () => {
    expect(earnedOf(badgesFor([], []))).toEqual([])
  })

  it('dates a badge by the visit that earned it, whatever order films come in', () => {
    const films = [film('B', ['2026-03-05']), film('A', ['2026-03-05', '2026-01-02'])]
    expect(get(films, 'first')).toMatchObject({ earned: '2026-01-02' })
    expect(get(films, 'double')).toMatchObject({ earned: '2026-03-05' })
    expect(get(films, 'encore')).toMatchObject({ earned: '2026-03-05' })
    expect(get(films, 'movies-25')).toMatchObject({ earned: null, have: 3, need: 25 })
  })

  it('counts weeks from Monday, across a new year, and starts over after a gap', () => {
    // Sunday, Monday, then the next two weeks.
    const run = ['2025-12-21', '2025-12-22', '2025-12-31', '2026-01-05']
    expect(get([film('A', run)], 'weeks')).toMatchObject({ earned: '2026-01-05' })
    expect(get([film('A', ['2026-01-05', '2026-01-06', '2026-01-12', '2026-01-26'])], 'weeks')).toMatchObject({
      earned: null, have: 2,
    })
  })

  it('counts six only within one calendar month', () => {
    const days = ['2026-01-29', '2026-01-30', '2026-01-31', '2026-02-01', '2026-02-02', '2026-02-03']
    expect(get([film('A', days)], 'six')).toMatchObject({ earned: null, have: 3 })
  })

  it('goes by length, age, guests and genres, and copes with unknowns', () => {
    const old = film('Old', ['2026-05-01'], { year: 2006, runtime: 181, genres: ['Drama'] }, 4)
    const unknown = film('?', ['2026-04-01'], { year: null, runtime: null })
    for (const badge of ['classic', 'marathon', 'party']) {
      expect(get([unknown, old], badge)).toMatchObject({ earned: '2026-05-01' })
      expect(get([unknown], badge)).toMatchObject({ earned: null, have: 0 })
    }
    expect(get([unknown, old], 'genres')).toMatchObject({ have: 1 })
    expect(get([unknown, old], 'hours-24')).toMatchObject({ have: 3 })
  })

  it('needs paid-off months next to each other for a roll', () => {
    const gap = [month('2026-02', 0), month('2026-01', 2), month('2025-12', 0), month('2025-11', 0)]
    expect(get([], 'paid', gap)).toMatchObject({ earned: '2025-11' })
    expect(get([], 'paid-3', gap)).toMatchObject({ earned: null, have: 2 })
    const roll = [month('2026-01', 0), month('2025-12', 0), month('2025-11', 0)]
    expect(get([], 'paid-3', roll)).toMatchObject({ earned: '2026-01' })
  })

  it('counts how often you have done one, but not running totals', () => {
    const mondays = ['05', '12', '19', '26'].map((d) => `2026-01-${d}`)
    const more = ['02', '09', '16', '23'].map((d) => `2026-02-${d}`)
    // A second visit in a week that completes a set doesn't complete it again.
    const eight = film('A', [...mondays, '2026-01-27', ...more], {}, 4)
    expect(get([eight], 'weeks')).toMatchObject({ earned: '2026-01-26', times: 2 })
    expect(get([eight], 'party')).toMatchObject({ times: 9 })
    expect(get([eight], 'encore')).toMatchObject({ times: 1 }) // one film, however often
    expect(get([eight], 'first')).toMatchObject({ times: null })
    const days = film('B', ['2026-03-01', '2026-03-01', '2026-03-01', '2026-03-08', '2026-03-08'])
    expect(get([days], 'double')).toMatchObject({ times: 2 })
    const paid = ['2025-09', '2025-10', '2025-11', '2025-12'].map((m) => month(m, 0))
    expect(get([], 'paid', paid)).toMatchObject({ times: 4 })
    expect(get([], 'paid-3', paid)).toMatchObject({ earned: '2025-11', times: 1 })
  })

  it('has more than 50, each with its own id, name and coin that fits', () => {
    const badges = badgesFor([], [])
    expect(badges.length).toBeGreaterThanOrEqual(50)
    for (const part of ['id', 'name', 'how'] as const) expect(new Set(badges.map((b) => b[part])).size).toBe(badges.length)
    expect(badges.filter((b) => b.mark.length > 5)).toEqual([])
  })

  it('knows days of the week, weekends and days in a row', () => {
    // Saturday, Sunday twice, Monday; then the next Saturday alone.
    const films = [film('A', ['2026-01-03', '2026-01-04', '2026-01-04', '2026-01-05', '2026-01-10'])]
    expect(get(films, 'weekend')).toMatchObject({ earned: '2026-01-04', times: 1 })
    expect(get(films, 'weekdays')).toMatchObject({ have: 3 })
    expect(get(films, 'off-peak')).toMatchObject({ have: 1 })
    expect(get(films, 'days-3')).toMatchObject({ earned: '2026-01-05', times: 1 })
    expect(get([film('A', ['2026-01-06', '2026-01-06', '2026-01-13'])], 'tuesdays')).toMatchObject({ have: 2 })
    // A Sunday and the Saturday after aren't one weekend.
    expect(get([film('A', ['2026-01-04', '2026-01-10'])], 'weekend')).toMatchObject({ earned: null, have: 1 })
  })

  it('counts months in a row across a new year', () => {
    const films = [film('A', ['2025-08-31', '2025-09-01', '2025-10-31', '2025-11-02', '2025-12-02', '2026-01-02'])]
    expect(get(films, 'months-6')).toMatchObject({ earned: '2026-01-02', times: 1 })
    expect(get(films, 'calendar')).toMatchObject({ have: 6 })
  })

  it('knows special days, and says so plainly before you go', () => {
    const days = ['2026-12-24', '2026-12-25', '2026-02-13', '2026-10-31', '2026-01-01']
    const films = [film('A', days, { genres: ['Horror'], runtime: 89 })]
    expect(get(films, 'christmas')).toMatchObject({ earned: '2026-12-24', times: 2, standing: 'Done' })
    for (const badge of ['friday-13', 'halloween', 'new-year', 'fright', 'short']) expect(get(films, badge)?.earned).not.toBeNull()
    expect(get(films, 'valentine')).toMatchObject({ earned: null, standing: 'Not yet' })
    expect(get([film('?', days, { runtime: null })], 'short')).toMatchObject({ earned: null })
  })

  it('adds up a long day once', () => {
    const films = [film('A', ['2026-01-03', '2026-01-03', '2026-01-03', '2026-01-03'], { runtime: 150 })]
    expect(get(films, 'day-5h')).toMatchObject({ earned: '2026-01-03', times: 1 })
  })

  it('tells guests you paid for from company, and going alone', () => {
    const friends = film('A', ['2026-01-03'], {}, 2)
    const dutch = film('B', ['2026-01-04'])
    dutch.log[0].joined_count = 1
    const films = [friends, dutch, film('C', ['2026-01-05'])]
    expect(get(films, 'company')).toMatchObject({ have: 2 })
    expect(get(films, 'dutch')).toMatchObject({ have: 1 })
    expect(get(films, 'solo')).toMatchObject({ have: 1 })
    expect(get(films, 'host-50')).toMatchObject({ have: 2 })
  })

  it('adds up paid-off months with gaps, and spots ones worth double', () => {
    const months = Array.from({ length: 12 }, (_, i) => `2025-${String(i + 1).padStart(2, '0')}`)
    const plans = months.map((name, i) => ({ ...month(name, i === 5 ? 1 : 0), fee: 1000, worth: i === 7 ? 2000 : 1999 }))
    expect(get([], 'paid-10', plans)).toMatchObject({ earned: '2025-11', have: 10, times: null })
    expect(get([], 'twice', plans)).toMatchObject({ earned: '2025-08', times: 1 })
    expect(get([], 'twice')).toMatchObject({ earned: null, standing: 'Not yet' })
  })

  it('keeps a weekly streak going until a whole week is missed', () => {
    const films = [film('A', ['2026-01-05', '2026-01-12', '2026-01-19'])] // three Mondays
    const now = (today: string) => badgesFor(films, [], today).find((b) => b.id === 'weeks')!
    expect(now('2026-01-25').now).toEqual({ count: 3, text: 'Right now: 3 weeks' })
    expect(now('2026-02-01').now).toMatchObject({ count: 3 }) // the Sunday after, still time
    expect(now('2026-02-02')).toMatchObject({
      have: 3, standing: 'Best so far: 3 weeks in a row', now: { count: 0, text: 'Right now: no streak' },
    })
  })

  it('counts this month apart from your best month', () => {
    const films = [film('A', ['2026-01-05', '2026-01-06', '2026-02-01'])]
    expect(badgesFor(films, [], '2026-02-03').find((b) => b.id === 'ten')).toMatchObject({
      standing: 'Best so far: 2 visits in one month', now: { count: 1, text: 'This month: 1 visit' },
    })
  })

  it('knows the run of paid-off months you are on', () => {
    const paid = [month('2025-10', 0), month('2025-11', 0), month('2026-01', 0), month('2026-02', 1)]
    const roll = (today: string) => badgesFor([], paid, today).find((b) => b.id === 'paid-3')!
    expect(roll('2026-02-10')).toMatchObject({ have: 2, earned: null, now: { count: 1 } })
    expect(roll('2026-03-01').now).toMatchObject({ count: 0 })
  })

  it('ranks a lost streak by where you are, not your best', () => {
    const lost = film('A', ['2026-01-05', '2026-01-12', '2026-01-19'], { runtime: null })
    const next = toCome(badgesFor([lost], [], '2026-06-01'))
    expect(next.findIndex((b) => b.id === 'weeks')).toBeGreaterThan(next.findIndex((b) => b.id === 'movies-25'))
  })

  it('puts the closest ones first', () => {
    const next = toCome(badgesFor([film('A', ['2026-01-02'], { runtime: 170 })], []))
    expect(next[0].id).toBe('marathon')
  })
})

import { describe, expect, it } from 'vitest'
import type { PlanMonth } from '../api/breakEven'
import type { FilmSeen } from '../api/films'
import { badgesFor, earnedOf, toCome } from './badges'

let id = 0
function film(title: string, dates: string[], extra: Partial<FilmSeen> = {}, guests = 0): FilmSeen {
  const log = dates.map((date) => ({
    id: ++id, date, chain_id: 1, guest_count: guests, amount: 0, payment_source: 'free' as const, note: null,
  }))
  return {
    tmdb_id: null, title, year: 2026, poster_url: null, runtime: 100, genres: [], visits: log.length,
    my_cost: 0, guest_tickets: 0, last_seen: dates[0], log, ...extra,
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

  it('puts the closest ones first', () => {
    const next = toCome(badgesFor([film('A', ['2026-01-02'], { runtime: 170 })], []))
    expect(next[0].id).toBe('marathon')
  })
})

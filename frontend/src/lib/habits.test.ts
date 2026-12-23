import { describe, expect, it } from 'vitest'
import type { FilmSeen } from '../api/films'
import { countWeekdays, habitsOf, usualDay } from './habits'

let id = 0
const film = (...log: [date: string, chain: number, guests: number, joined?: number][]) =>
  ({
    title: 'A',
    log: log.map(([date, chain_id, guest_count, joined_count = 0]) => ({ id: ++id, date, chain_id, guest_count, joined_count })),
  }) as FilmSeen

describe('habitsOf', () => {
  it('puts visits from different films in order before measuring gaps', () => {
    const films = [film(['2026-01-20', 1, 0], ['2026-01-01', 2, 0, 1]), film(['2026-01-05', 1, 5], ['2026-01-05', 1, 2])]
    const habits = habitsOf(films, null)
    expect(habits.longestGap).toEqual({ days: 15, from: '2026-01-05', to: '2026-01-20' })
    expect(habits.every).toBeCloseTo(19 / 3)
    expect(habits.parties).toEqual([1, 1, 1, 1])
    expect(habits.guests).toEqual({ paidFor: 7, ownWay: 1 })
    expect(habits.theaters).toEqual([
      { chainId: 1, visits: 3, usual: null, first: '2026-01-05', last: '2026-01-20' },
      { chainId: 2, visits: 1, usual: null, first: '2026-01-01', last: '2026-01-01' },
    ])
  })

  it('keeps to one year, and copes with one visit', () => {
    const habits = habitsOf([film(['2025-12-31', 1, 0], ['2026-01-05', 1, 0])], '2026')
    expect(habits).toMatchObject({ visits: 1, every: null, longestGap: null })
  })
})

describe('usualDay', () => {
  it('knows the weekday, across a clock change', () => {
    expect(countWeekdays(['2026-03-08', '2026-03-10', '2026-11-01'])).toEqual([2, 0, 1, 0, 0, 0, 0])
  })

  it('needs enough visits and a clear leader', () => {
    expect(usualDay([0, 0, 4, 0, 0, 0, 0])).toBeNull()
    expect(usualDay([0, 3, 3, 0, 0, 0, 0])).toBeNull()
    expect(usualDay([0, 1, 4, 0, 0, 0, 0])).toBe(2)
  })
})

import { describe, expect, it } from 'vitest'
import type { FilmSeen } from '../api/films'
import { buddiesOf, everyone, unnamedOf } from './buddies'

let id = 0
const film = (title: string, visits: [string, number, string[]][]): FilmSeen => ({
  tmdb_id: null, title, year: null, poster_url: null, runtime: null, genres: [], visits: visits.length, my_cost: 0,
  guests: 0, last_seen: visits[0][0],
  log: visits.map(([date, guest_count, buddies]) => ({
    id: ++id, date, chain_id: 1, guest_count, joined_count: 0, amount: 0, payment_source: 'free', note: null, buddies,
  })),
})

const FILMS = [
  film('Harbor', [['2026-03-02', 1, ['Sam']], ['2026-01-02', 2, ['Alex', 'Sam']]]),
  film('Moons', [['2026-02-02', 1, []], ['2026-01-05', 0, []]]),
  film('Comet', [['2026-04-02', 1, ['Alex', 'Kit', 'Sam']]]),
]

describe('buddiesOf', () => {
  it('puts whoever came most first, with their latest visit first', () => {
    const buddies = buddiesOf(FILMS)
    expect(buddies.map((b) => [b.name, b.outings.length])).toEqual([['Sam', 3], ['Alex', 2], ['Kit', 1]])
    expect(buddies[0].outings.map((o) => o.film.title)).toEqual(['Comet', 'Harbor', 'Harbor'])
  })
})

it('unnamedOf finds visits with company and no names', () => {
  expect(unnamedOf(FILMS).map((o) => o.visit.date)).toEqual(['2026-02-02'])
})

it('everyone splits names at commas and drops repeats', () => {
  expect(everyone({ picked: ['Sam'], typed: ' Alex,sam, , Kit ' })).toEqual(['Sam', 'Alex', 'Kit'])
  expect(everyone({ picked: ['Sam'], typed: '  ' })).toEqual(['Sam'])
})

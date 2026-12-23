import { describe, expect, it } from 'vitest'
import type { FilmSeen } from '../api/films'
import { buildRounds, ROUNDS } from './quiz'

/** The same "random" numbers every run. */
function seeded(seed: number) {
  let state = seed
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648
    return state / 2147483648
  }
}

const CHAINS = [
  { id: 1, name: 'Rialto', standard_ticket_price: 1300 },
  { id: 2, name: 'Orpheum', standard_ticket_price: 1300 },
]
let id = 0
const film = (n: number, buddies: string[] = []): FilmSeen => ({
  tmdb_id: null, title: `Film ${n}`, year: null, poster_url: null, runtime: null, genres: [], visits: 1, my_cost: 0,
  guests: 0, last_seen: '',
  log: [{
    id: ++id, date: `2026-${String((n % 12) + 1).padStart(2, '0')}-10`, chain_id: (n % 2) + 1,
    guest_count: buddies.length, joined_count: 0, amount: 0, payment_source: 'free', note: null, buddies,
  }],
})
const FILMS = [...Array(20)].map((_, n) => film(n, n % 4 === 0 ? [n % 8 === 0 ? 'Sam' : 'Alex'] : []))

/** What the right option should be, worked out from the visit itself. */
function truth(round: ReturnType<typeof buildRounds>[number]): string {
  if (!round.film) {
    return round.options.map((o) => o.film!).toSorted((a, b) => a.log[0].date.localeCompare(b.log[0].date))[0].title
  }
  const [visit] = round.film.log
  if (round.question.startsWith('When')) {
    return new Date(2026, Number(visit.date.slice(5, 7)) - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
  }
  if (round.question.startsWith('Where')) return CHAINS.find((c) => c.id === visit.chain_id)!.name
  if (round.question.startsWith('Who')) return visit.buddies[0]
  return visit.guest_count > 0 ? 'Someone came along' : 'I went alone'
}

describe('buildRounds', () => {
  it('asks true questions, with one right answer and no film twice', () => {
    const asked = new Set<string>()
    for (let seed = 1; seed <= 200; seed++) {
      const rounds = buildRounds(FILMS, CHAINS, seeded(seed))
      expect(rounds).toHaveLength(ROUNDS)
      const films = rounds.flatMap((r) => (r.film ? [r.film] : r.options.map((o) => o.film!))).map((f) => f.title)
      expect(new Set(films).size).toBe(films.length)
      for (const round of rounds) {
        const labels = round.options.map((o) => o.label)
        expect(new Set(labels).size).toBe(labels.length)
        expect(labels.length).toBeGreaterThan(1)
        expect(labels[round.answer]).toBe(truth(round))
        asked.add(round.question.split(' ')[0])
      }
    }
    expect([...asked].toSorted()).toEqual(['Did', 'When', 'Where', 'Which', 'Who'])
  })

  it('never offers someone else who really came', () => {
    const films = [film(0, ['Sam', 'Alex']), ...[1, 2, 3].map((n) => film(n, ['Kit']))]
    for (let seed = 1; seed <= 50; seed++) {
      const who = buildRounds(films, CHAINS, seeded(seed)).find((r) => r.question === 'Who came to Film 0 with you?')
      const labels = who?.options.map((o) => o.label) ?? []
      expect(labels.includes('Sam') && labels.includes('Alex')).toBe(false)
    }
  })

  it('has little to ask about a short history', () => {
    expect(buildRounds([], CHAINS)).toEqual([])
    expect(buildRounds([film(1)], CHAINS, seeded(1)).length).toBeLessThan(2)
  })
})

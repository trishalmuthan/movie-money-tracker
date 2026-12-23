import { describe, expect, it } from 'vitest'
import type { PlanMonth } from '../api/breakEven'
import { countdown, payoffPlan } from './coming'

const TODAY = '2026-12-10'
const film = (title: string, release_date: string | null) => ({ tmdb_id: 1, title, release_date, poster_url: null })
const plan = (more_needed: number, ongoing = true) => ({ more_needed, ongoing, chain_name: 'Rialto' }) as PlanMonth

describe('countdown', () => {
  it.each([
    ['2026-12-25', 'In 15 days'],
    ['2027-01-01', 'In 22 days'],
    ['2026-12-11', 'Tomorrow'],
    ['2026-12-10', 'Opens today'],
    ['2026-11-20', 'Out now'],
    ['2026-02-01', 'Out since Feb 1, 2026'],
    [null, 'No date yet'],
  ])('%s is %s', (date, text) => expect(countdown(date, TODAY)).toBe(text))
})

describe('payoffPlan', () => {
  const out = film('Night Harbor', '2026-12-01')
  const soon = film('Tin Comet', '2026-12-25')
  const later = film('Paper Moons', '2027-01-08')

  it('names films out now or opening this month, as many as you need', () => {
    expect(payoffPlan([out, soon, later], [plan(2)], TODAY)).toBe(
      'See Night Harbor and Tin Comet from Dec 25, and Rialto pays for itself this month.',
    )
    expect(payoffPlan([out, soon], [plan(1)], TODAY)).toBe('See Night Harbor, and Rialto pays for itself this month.')
  })

  it('says when your list is not enough', () => {
    expect(payoffPlan([soon, later], [plan(3)], TODAY)).toBe(
      'See Tin Comet from Dec 25 and 2 more films, and Rialto pays for itself this month.',
    )
  })

  it('has nothing to say without a film to see or a fee to pay off', () => {
    expect(payoffPlan([later, film('Old', '2026-01-01'), film('?', null)], [plan(2)], TODAY)).toBeNull()
    expect(payoffPlan([out], [plan(0), plan(2, false)], TODAY)).toBeNull()
  })
})

import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PlanMonth } from '../../api/breakEven'
import type { Facts, FilmSeen } from '../../api/films'
import { routes } from '../../app/router'
import { DASHBOARD } from '../../test/dashboard'
import { mockApi } from '../../test/mockApi'
import { renderRoutes } from '../../test/renderRoutes'
import { fitGrid } from './collage'
import { buildMonth } from './month'
import { buildRecap } from './recap'

const visit = { chain_id: 1, guest_count: 0, joined_count: 0, amount: 0, payment_source: 'free' as const, note: null, buddies: [] }
const film = (title: string, log: FilmSeen['log']): FilmSeen => ({
  tmdb_id: null, title, year: null, poster_url: null, runtime: null, genres: [], visits: log.length,
  my_cost: 0, guests: 0, last_seen: log[0].date, log,
})
const HARBOR = film('Night Harbor', [
  { ...visit, id: 5, date: '2026-02-20' },
  { ...visit, id: 2, date: '2026-01-10', amount: 1800, guest_count: 2, payment_source: 'bank' },
])
const MOONS = film('Paper Moons', [{ ...visit, id: 4, date: '2026-02-03' }])
const OLD = film('Old Reel', [{ ...visit, id: 1, date: '2025-11-02', amount: 9900, payment_source: 'bank' }])

const months = [['2026-01', 1], ['2026-02', 2]] as const
const YEAR = {
  ...DASHBOARD.years[0],
  movies: 3,
  months: months.map(([month, movies]) => ({ ...DASHBOARD.years[0].months[0], month, movies })),
}
const plan = (month: string, worth: number): PlanMonth => ({
  month, worth, chain_id: 1, chain_name: 'Rialto', fee: 2000, ticket_price: 1500, movies: 2,
  more_needed: 0, ongoing: false,
})
const PLANS = [plan('2026-02', 3000), plan('2026-01', 1500), plan('2025-11', 9000)]
const FACTS: Facts = {
  movies: 3, timed_movies: 3, minutes: 345, cost_per_hour: 300,
  longest: { title: 'Paper Moons', minutes: 165 },
  genres: [{ name: 'Drama', movies: 3 }, { name: 'War', movies: 1 }],
}

const CHAINS = [{ id: 2, name: 'Bijou' }, { id: 1, name: 'Rialto' }, { id: 3, name: 'Never' }]

describe('buildRecap', () => {
  it('picks the highlights of that year only', () => {
    const recap = buildRecap(YEAR, [HARBOR, MOONS, OLD], PLANS, FACTS, CHAINS)
    expect(recap.films).toEqual([HARBOR, MOONS])
    expect(recap.priciest?.visit.id).toBe(2)
    expect(recap.theaters).toEqual([{ name: 'Rialto', visits: 3 }])
    expect(recap.bestMonth?.month).toBe('2026-02')
    expect(recap.busiest).toEqual({ months: ['2026-02'], movies: 2, films: [MOONS, HARBOR] })
    expect(recap.genres).toEqual([{ name: 'Drama', movies: 3 }])
  })

  it('ranks theaters by visits', () => {
    const away = film('Away', [{ ...visit, id: 9, date: '2026-02-09', chain_id: 2 }])
    const recap = buildRecap(YEAR, [away, HARBOR, MOONS, OLD], PLANS, FACTS, CHAINS)
    expect(recap.theaters).toEqual([{ name: 'Rialto', visits: 3 }, { name: 'Bijou', visits: 1 }])
  })

  it('claims nothing it cannot back up', () => {
    const flat = { ...YEAR, months: YEAR.months.map((m) => ({ ...m, movies: 1 })) }
    const recap = buildRecap(flat, [MOONS], [plan('2026-01', 1500)], { ...FACTS, genres: [] }, CHAINS)
    expect(recap.priciest).toBeUndefined()
    expect(recap.bestMonth).toBeUndefined()
    expect(recap.busiest.months).toEqual([])
    expect(recap.genres).toEqual([])
  })
})

describe('buildMonth', () => {
  const data = { ...DASHBOARD, years: [YEAR, DASHBOARD.years[1]] }

  it('covers that month only, and looks back across a new year', () => {
    const together = film('Night Harbor', [
      { ...visit, id: 5, date: '2026-01-20', buddies: ['Sam'], joined_count: 1 },
      { ...visit, id: 2, date: '2026-01-10', buddies: ['Sam', 'Alex'], joined_count: 2 },
    ])
    const recap = buildMonth('2026-01', data, [{ ...together, runtime: 100 }, MOONS, OLD], PLANS)!
    expect(recap).toMatchObject({
      visits: 2, minutes: 200, before: 0, asBusy: null, together: 2, buddy: { name: 'Sam', visits: 2 },
    })
    expect(recap.films.map((f) => f.title)).toEqual(['Night Harbor'])
    expect(recap.plan).toBe(PLANS[1])
  })

  it('names no buddy when two tie, and knows the last month as busy', () => {
    const pair = film('Moons', [{ ...visit, id: 4, date: '2026-01-03', buddies: ['Alex', 'Sam'], joined_count: 2 }])
    expect(buildMonth('2026-01', data, [pair], [])).toMatchObject({ buddy: undefined, asBusy: '2025-11', plan: undefined })
  })

  it('is empty for a month you did not go', () => {
    expect(buildMonth('2025-12', data, [HARBOR, MOONS, OLD], PLANS)).toBeNull()
    expect(buildMonth('2019-01', data, [HARBOR], PLANS)).toBeNull()
  })
})

describe('fitGrid', () => {
  it.each([1, 2, 7, 32, 90])('fits %i posters in the space', (count) => {
    const grid = fitGrid(count, 960, 1010, 12)
    expect(grid.columns * grid.rows).toBeGreaterThanOrEqual(count)
    expect(grid.columns * grid.width + (grid.columns - 1) * 12).toBeLessThanOrEqual(960)
    expect(grid.rows * grid.height + (grid.rows - 1) * 12).toBeLessThanOrEqual(1010)
    expect(grid.width).toBeGreaterThan(50)
  })
})

describe('RecapPage', () => {
  // The route loads it on demand, which is slow the first time on a busy machine.
  beforeAll(() => import('./RecapPage'))

  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    mockApi({
      'GET /api/v1/dashboard': () => ({ ...DASHBOARD, years: [YEAR] }),
      'GET /api/v1/films': () => [HARBOR, MOONS, OLD],
      'GET /api/v1/break-even': () => PLANS,
      'GET /api/v1/facts': () => FACTS,
      'GET /api/v1/chains': () => CHAINS,
    })
  })
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('plays through to the picture by button and keyboard', async () => {
    renderRoutes(routes, '/recap/2026')
    const user = userEvent.setup()
    expect(await screen.findByRole('heading', { name: 'Your 2026 at the theater' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getByText(/That's 6 hours in the dark\. Your longest sit was Paper Moons, at 2h 45m\./)).toBeInTheDocument()
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('heading', { name: 'Rialto' })).toBeInTheDocument()
    expect(screen.getByText('You went nowhere else.')).toBeInTheDocument()
    await user.keyboard('{ArrowRight}{ArrowRight}')
    expect(screen.getByRole('heading', { name: 'February' })).toBeInTheDocument()
    expect(screen.getByText('2 visits worth $30.00, for a $20.00 fee at Rialto.')).toBeInTheDocument()
    await user.keyboard('{ArrowLeft}')
    expect(screen.getByRole('heading', { name: /You spent/ })).toBeInTheDocument()
    await user.keyboard('{ArrowRight>9/}')
    expect(screen.getByRole('img', { name: 'Posters of the 2 films you saw in 2026' })).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Save as an image' })).toBeEnabled()
    expect(screen.queryByRole('button', { name: 'Next' })).not.toBeInTheDocument()
  })

  it('says so when a year has no visits', async () => {
    renderRoutes(routes, '/recap/2019')
    expect(await screen.findByText('You have no visits logged for 2019.')).toBeInTheDocument()
  })

  it('plays a month', async () => {
    renderRoutes(routes, '/recap/2026-02')
    const user = userEvent.setup()
    expect(await screen.findByRole('heading', { name: 'Your February at the theater' })).toBeInTheDocument()
    await user.keyboard('{ArrowRight}')
    expect(screen.getByText('Your busiest month yet.')).toBeInTheDocument()
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('heading', { name: 'Rialto paid for itself' })).toBeInTheDocument()
    await user.keyboard('{ArrowRight>9/}')
    expect(screen.getByRole('img', { name: 'Posters of the 2 films you saw in February 2026' })).toBeInTheDocument()
  })

  it('says so when a month has no visits', async () => {
    renderRoutes(routes, '/recap/2019-01')
    expect(await screen.findByText('You have no visits logged for that month.')).toBeInTheDocument()
  })
})

import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PlanMonth } from '../../api/breakEven'
import type { Dashboard } from '../../api/dashboard'
import { DASHBOARD, EMPTY_DASHBOARD } from '../../test/dashboard'
import { mockApi } from '../../test/mockApi'
import { renderRoutes } from '../../test/renderRoutes'
import { DashboardPage } from './DashboardPage'

const entry = { chain_id: 1, effective_cost: 0, is_overridden: false, from_sheet: false, poster_url: null }
const poster_url = '/api/v1/films/posters/101'
const ACTIVITY = [
  { ...entry, kind: 'visit', id: 3, date: '2026-02-03', description: 'The Lantern Road', amount: 0, payment_source: 'free' },
  { ...entry, kind: 'visit', id: 2, date: '2026-01-25', description: 'Paper Moons (+2 guests)', amount: 1800, payment_source: 'bank', poster_url },
  { ...entry, kind: 'fee', id: 2, date: '2026-01-20', description: 'Rialto subscription', amount: 1000, payment_source: 'gift_card' },
  { ...entry, kind: 'credit', id: 1, date: '2025-12-05', description: 'Refund', amount: -400, payment_source: 'bank' },
  { ...entry, kind: 'visit', id: 1, date: '2025-11-25', description: 'Night Harbor (+1 guest)', amount: 0, payment_source: 'free' },
  { ...entry, kind: 'gift_card', id: 1, date: '2025-11-10', description: 'Rialto gift card', amount: 4000, payment_source: null },
]

function show(data: Dashboard = DASHBOARD, path = '/', planMonths: PlanMonth[] = []) {
  mockApi({ 'GET /api/v1/films': () => [], 'GET /api/v1/break-even': () => planMonths,
 'GET /api/v1/films/in-theaters': () => ({ films: [], unavailable: 'no_key' }),
    'GET /api/v1/budgets/:year': ({ params }) => ({ year: Number(params.year), amount: null, spent: 0, estimate: null }),
    'GET /api/v1/dashboard': () => data, 'GET /api/v1/activity': () => ACTIVITY })
  return renderRoutes([{ path: '/', element: <DashboardPage /> }], path)
}

/** The value shown under a figure's label. */
async function figure(label: string) {
  const term = await screen.findByText(label, { selector: 'dt' })
  return within(term.parentElement!)
}

const headline = () => screen.findByRole('heading', { level: 1, name: /visit/i })
const month = (name: RegExp) => screen.findByRole('button', { name })
const bars = (column: HTMLElement) =>
  [...column.querySelectorAll<HTMLElement>('[data-part]')].map((bar) => bar.dataset.part)

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 9, 15) })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('Dashboard', () => {
  it('opens on the latest year with what a visit costs you', async () => {
    show()
    expect(await headline()).toHaveTextContent('You pay $7.00 a visit instead of $15.00')
    expect((await figure('Spent in 2026 so far')).getByText('$18.00')).toBeInTheDocument()
    expect((await figure('Tickets')).getByText('$18.00')).toBeInTheDocument()
    expect((await figure('Gift cards')).getByText('$0.00')).toBeInTheDocument()
  })

  it('compares with the year before', async () => {
    show()
    const movies = await figure('Theater visits')
    expect(movies.getByText('2')).toBeInTheDocument()
    expect(movies.getByText('1 in 2025')).toBeInTheDocument()
    expect((await figure('Cost per ticket, with guests')).getByText('$23.00 in 2025')).toBeInTheDocument()
    expect((await figure('Saved vs. full price')).getByText('$12.00')).toBeInTheDocument()
    expect((await figure('Gift card discounts')).getByText('$10.00 in 2025')).toBeInTheDocument()
    expect(screen.getByText('Your 2025 history starts in November.')).toBeInTheDocument()
  })

  it('shows another year, or all time, and keeps the choice in the URL', async () => {
    const router = show()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('radio', { name: '2025' }))
    expect(await headline()).toHaveTextContent('You paid $10.00 a visit instead of $15.00')
    expect((await figure('Spent in 2025')).getByText('$46.00')).toBeInTheDocument()
    expect(screen.getByText('Less $4.00 refunded')).toBeInTheDocument()
    expect(router.state.location.search).toBe('?year=2025')
    await user.click(screen.getByRole('radio', { name: 'All time' }))
    expect((await figure('Spent, all time')).getByText('$64.00')).toBeInTheDocument()
    expect(router.state.location.search).toBe('?year=all')
    expect(screen.getAllByRole('button', { pressed: false })).toHaveLength(3) // every other month, both years
  })

  it('falls back to the latest year when the URL names one without entries', async () => {
    show(DASHBOARD, '/?year=1999')
    expect(await screen.findByRole('radio', { name: '2026' })).toBeChecked()
  })

  it('says so when full price would have been cheaper', async () => {
    const [year] = DASHBOARD.years
    show({ ...DASHBOARD, years: [{ ...year, cost_per_movie: 1900, saved_vs_full_price: -800 }] })
    expect(await headline()).toHaveTextContent('You pay $19.00 a visit, more than the $15.00 full price')
    const saved = await figure('Saved vs. full price')
    expect(saved.getByText('-$8.00')).toBeInTheDocument()
    expect(saved.getByText('Full-price tickets would have cost less')).toBeInTheDocument()
  })

  it('has no cost per visit before the first visit', async () => {
    const [year] = DASHBOARD.years
    const none = { movies: 0, tickets: 0, cost_per_movie: null, full_price_per_movie: null, cost_per_ticket: null }
    show({ ...DASHBOARD, years: [{ ...year, ...none, months: [{ ...year.months[0], movies: 0 }] }] })
    expect(await headline()).toHaveTextContent('No visits in 2026 yet')
    expect((await figure('Cost per ticket, with guests')).getByText('—')).toBeInTheDocument()
  })

  it('shows how to start when nothing is logged', async () => {
    show(EMPTY_DASHBOARD)
    expect(await screen.findByRole('link', { name: 'Log a visit' })).toHaveAttribute('href', '/?log=movie')
    expect(screen.getByRole('link', { name: 'Add a gift card' })).toHaveAttribute('href', '/?log=gift-card')
    expect(screen.getByRole('link', { name: 'Import your sheet' })).toHaveAttribute('href', '/import')
    expect(screen.queryByText('Theater visits')).not.toBeInTheDocument()
  })

  it('sends old filtered Activity links to Activity', async () => {
    const router = show(DASHBOARD, '/?kind=visit&month=2026-02')
    expect(await screen.findByRole('heading', { name: 'Activity page' })).toBeInTheDocument()
    expect(router.state.location.search).toBe('?kind=visit&month=2026-02')
  })
})

describe('Months', () => {
  it('stacks a poster for each movie over what the month cost', async () => {
    show()
    const january = await month(/^January 2026/)
    expect(january).toHaveAccessibleName('January 2026: 1 visit, $18.00 spent. Tickets $18.00')
    await waitFor(() => expect(january.querySelector('img')).toHaveAttribute('src', poster_url))
    expect(bars(january)).toEqual(['tickets'])
  })

  it('handles a month with only a refund, and one that cost nothing', async () => {
    show(DASHBOARD, '/?year=2025')
    const december = await month(/^December 2025/)
    expect(december).toHaveAccessibleName('December 2025: No visits, -$4.00 spent. Refunds -$4.00')
    expect(bars(december)).toEqual([])
    expect(bars(await month(/^November 2025/))).toEqual(['gift_cards', 'subscription'])
  })

  it('picks out a month on the chart when you choose it under the subscription', async () => {
    const scrolled = vi.fn()
    Element.prototype.scrollIntoView = scrolled // jsdom has no layout, so no scrolling either
    show(DASHBOARD, '/', [{
      month: '2026-01', chain_id: 1, chain_name: 'Rialto', fee: 1000, ticket_price: 1500, movies: 1, worth: 1500, more_needed: 0, ongoing: false,
    }])
    const user = userEvent.setup()
    const column = await month(/^January 2026: /)
    expect(column).toHaveAttribute('aria-pressed', 'false')
    await user.click(await month(/^January 2026, Rialto/))
    expect(column).toHaveAttribute('aria-pressed', 'true')
    expect(await month(/^January 2026, Rialto/)).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('heading', { name: 'January 2026' })).toBeInTheDocument()
    expect(scrolled.mock.contexts).toEqual([column])
  })

  it("opens on the latest month with a movie and shows what's in the one you pick", async () => {
    show()
    const user = userEvent.setup()
    const february = within(await screen.findByRole('region', { name: 'February 2026' }))
    expect(await february.findByText('The Lantern Road')).toBeInTheDocument()
    expect(february.getByText('No money left your bank this month.')).toBeInTheDocument()

    await user.click(await month(/^January 2026/))
    const january = within(screen.getByRole('region', { name: 'January 2026' }))
    expect(january.getAllByRole('link', { name: 'Paper Moons (+2 guests)' }).map((l) => l.getAttribute('href'))).toEqual(['/?film=2', '/?edit=visit-2'])
    // The fee a gift card covered didn't leave the bank, so it isn't listed.
    expect(january.queryByText('Rialto subscription')).not.toBeInTheDocument()
    expect(await month(/^January 2026/)).toHaveAttribute('aria-pressed', 'true')
  })
})

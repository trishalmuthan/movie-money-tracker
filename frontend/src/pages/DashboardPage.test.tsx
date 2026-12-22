import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Dashboard } from '../api/dashboard'
import { DASHBOARD, EMPTY_DASHBOARD } from '../test/dashboard'
import { mockApi } from '../test/mockApi'
import { renderRoutes } from '../test/renderRoutes'
import { DashboardPage } from './DashboardPage'

function show(data: Dashboard = DASHBOARD, path = '/') {
  mockApi({ 'GET /api/v1/dashboard': () => data })
  return renderRoutes([{ path: '/', element: <DashboardPage /> }], path)
}

/** The value shown under a figure's label. */
async function figure(label: string) {
  const term = await screen.findByText(label, { selector: 'dt' })
  return within(term.parentElement!)
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 9, 15) })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('Dashboard', () => {
  it('opens on the latest year', async () => {
    show()
    expect((await figure('Spent in 2026 so far')).getByText('$18.00')).toBeInTheDocument()
    expect((await figure('Movies')).getByText('2')).toBeInTheDocument()
    expect((await figure('Cost per movie')).getByText('$7.00')).toBeInTheDocument()
    expect((await figure('Cost per ticket')).getByText('$4.50')).toBeInTheDocument()
    expect((await figure('Saved vs. full price')).getByText('$12.00')).toBeInTheDocument()
    expect((await figure('Gift card discounts')).getByText('$0.00')).toBeInTheDocument()
  })

  it('shows another year, or all time, and keeps the choice in the URL', async () => {
    const router = show()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('radio', { name: '2025' }))
    expect((await figure('Spent in 2025')).getByText('$46.00')).toBeInTheDocument()
    expect((await figure('Cost per ticket')).getByText('$23.00')).toBeInTheDocument()
    expect(router.state.location.search).toBe('?year=2025')
    await user.click(screen.getByRole('radio', { name: 'All time' }))
    expect((await figure('Spent, all time')).getByText('$64.00')).toBeInTheDocument()
    expect(router.state.location.search).toBe('?year=all')
  })

  it('opens on the year in the URL', async () => {
    show(DASHBOARD, '/?year=2025')
    expect(await screen.findByRole('radio', { name: '2025' })).toBeChecked()
    expect((await figure('Spent in 2025')).getByText('$46.00')).toBeInTheDocument()
  })

  it('falls back to the latest year when the URL names one without entries', async () => {
    show(DASHBOARD, '/?year=1999')
    expect(await screen.findByRole('radio', { name: '2026' })).toBeChecked()
  })

  it('still shows last year in January, before anything is logged', async () => {
    vi.setSystemTime(new Date(2027, 0, 1))
    show()
    expect((await figure('Spent in 2026')).getByText('$18.00')).toBeInTheDocument()
  })

  it('shows a dash for costs that need a movie, and says when full price was cheaper', async () => {
    const [year] = DASHBOARD.years
    const quiet = { ...year, movies: 0, tickets: 0, cost_per_movie: null, cost_per_ticket: null, saved_vs_full_price: -800 }
    show({ ...DASHBOARD, years: [quiet] })
    expect((await figure('Cost per movie')).getByText('—')).toBeInTheDocument()
    expect((await figure('Cost per ticket')).getByText('—')).toBeInTheDocument()
    const saved = await figure('Saved vs. full price')
    expect(saved.getByText('-$8.00')).toBeInTheDocument()
    expect(saved.getByText(/Full-price tickets would have cost less/)).toBeInTheDocument()
  })

  it('shows how to start when nothing is logged', async () => {
    show(EMPTY_DASHBOARD)
    expect(await screen.findByRole('link', { name: 'Log a visit' })).toHaveAttribute('href', '/visits/new')
    expect(screen.getByRole('link', { name: 'Add a gift card' })).toHaveAttribute('href', '/gift-cards/new')
    expect(screen.getByRole('link', { name: 'Import your sheet' })).toHaveAttribute('href', '/import')
    expect(screen.queryByText('Cost per movie')).not.toBeInTheDocument()
  })

  it('sends old filtered Activity links to Activity', async () => {
    const router = show(DASHBOARD, '/?kind=visit&month=2026-02')
    expect(await screen.findByRole('heading', { name: 'Activity page' })).toBeInTheDocument()
    expect(router.state.location.search).toBe('?kind=visit&month=2026-02')
  })
})

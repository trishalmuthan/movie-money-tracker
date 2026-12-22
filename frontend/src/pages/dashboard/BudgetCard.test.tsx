import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Budget } from '../../api/budgets'
import { mockApi } from '../../test/mockApi'
import { renderRoutes } from '../../test/renderRoutes'
import { BudgetCard } from './BudgetCard'

function show(year: number, initial: Partial<Budget>) {
  const budgets: Record<string, Budget> = {
    [year]: { year, amount: null, spent: 40000, estimate: 48000, ...initial },
  }
  const api = mockApi({
    'GET /api/v1/budgets/:year': ({ params }) =>
      budgets[params.year] ?? { year: Number(params.year), amount: null, spent: 0, estimate: null },
    'PUT /api/v1/budgets/:year': ({ params, body }) =>
      (budgets[params.year] = {
        ...(budgets[params.year] ?? { year: Number(params.year), spent: 0, estimate: null }),
        amount: (body as { amount: number }).amount,
      }),
    'DELETE /api/v1/budgets/:year': ({ params }) => {
      budgets[params.year].amount = null
      return { status: 204 }
    },
  })
  renderRoutes([{ path: '/', element: <BudgetCard year={year} /> }], '/')
  return api
}

beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 9, 15) }))
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('BudgetCard', () => {
  it('sets, changes and removes a budget', async () => {
    const api = show(2026, {})
    const user = userEvent.setup()
    expect(await screen.findByText("At this pace you'll spend about $480 this year.")).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Set a budget' }))
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByText('Enter an amount like 500')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Most you want to spend in 2026'), '500')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('$100.00 left')).toBeInTheDocument()
    expect(screen.getByText("You're on pace, heading for about $480 by December 31.")).toBeInTheDocument()
    expect(api.calls.find((c) => c.method === 'PUT')?.body).toEqual({ amount: 50000 })

    await user.click(screen.getByRole('button', { name: 'Change budget' }))
    await user.click(screen.getByRole('button', { name: 'Remove' }))
    expect(await screen.findByRole('button', { name: 'Set a budget' })).toBeInTheDocument()
  })

  it.each([
    [{ amount: 45000 }, '$50.00 left', "You're heading for about $480 by December 31, $30 over."],
    [{ amount: 30000 }, '$100.00 over', "You've gone past this year's budget."],
    [{ amount: 45000, estimate: null }, '$50.00 left', "It's too early in the year to tell where you're heading."],
  ])('says where the year is heading: %o', async (budget, left, outlook) => {
    show(2026, budget)
    expect(await screen.findByText(left)).toBeInTheDocument()
    expect(screen.getByText(outlook)).toBeInTheDocument()
  })

  it('shows how a finished year ended', async () => {
    show(2025, { amount: 45000, estimate: null })
    expect(await screen.findByText('$50.00 under')).toBeInTheDocument()
    expect(screen.queryByText(/heading/)).not.toBeInTheDocument()
  })

  it('lets you plan next year in December', async () => {
    vi.setSystemTime(new Date(2026, 11, 22))
    show(2026, { amount: 50000 })
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Plan 2027' }))
    await user.type(screen.getByLabelText('Most you want to spend in 2027'), '450')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByRole('button', { name: '2027: $450.00. Change' })).toBeInTheDocument()
  })
})

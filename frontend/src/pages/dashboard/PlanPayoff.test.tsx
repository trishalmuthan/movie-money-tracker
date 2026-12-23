import { screen, within } from '@testing-library/react'
import confetti from 'canvas-confetti'
import { useQueryClient } from '@tanstack/react-query'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { PlanMonth } from '../../api/breakEven'
import { Celebrations } from '../../components/Celebrations'
import { mockApi } from '../../test/mockApi'
import { renderRoutes } from '../../test/renderRoutes'
import { PlanPayoff } from './PlanPayoff'

vi.mock('canvas-confetti', () => ({ default: vi.fn() }))

const month = (name: string, movies: number, more: number, ongoing = false): PlanMonth => ({
  month: name, chain_id: 1, chain_name: 'Rialto', fee: 2999, ticket_price: 1300,
  movies, worth: movies * 1300, more_needed: more, ongoing,
})
const MONTHS = [month('2026-12', 1, 2, true), month('2026-11', 4, 0), month('2026-10', 1, 2), month('2025-12', 3, 0)]

function show(year: number | null, months = MONTHS) {
  mockApi({ 'GET /api/v1/films': () => [], 'GET /api/v1/break-even': () => months })
  renderRoutes([{ path: '/', element: <PlanPayoff year={year} picked={undefined} onPick={() => {}} /> }], '/')
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.mocked(confetti).mockClear()
})

describe('PlanPayoff', () => {
  it('says how many more visits this month needs, and how earlier months went', async () => {
    show(2026)
    expect(await screen.findByText('2 more visits and Rialto pays for itself this month')).toBeInTheDocument()
    expect(screen.getByText('1 visit, worth $13.00 against the $29.99 fee')).toBeInTheDocument()
    expect(screen.getByText('Paid off in 1 of 2 months before this')).toBeInTheDocument()
    const past = within(screen.getByRole('list')).getAllByRole('button')
    expect(past.map((item) => item.title)).toEqual([
      'October 2026, Rialto: 1 visit, 2 short',
      'November 2026, Rialto: 4 visits, paid off',
    ])
  })

  it('says so once it has paid off', async () => {
    show(2026, [month('2026-12', 3, 0, true)])
    expect(await screen.findByText('Rialto has paid for itself this month')).toBeInTheDocument()
  })

  it('sums up a finished year', async () => {
    show(2025)
    expect(await screen.findByRole('heading', { name: 'Your subscription paid off in 1 of 1 month' })).toBeInTheDocument()
  })
})

describe('Celebrations', () => {
  function Refetch() {
    const client = useQueryClient()
    return <button onClick={() => void client.invalidateQueries()}>Refresh</button>
  }

  it('celebrates the visit that pays it off, once, and never on opening the app', async () => {
    let now = month('2026-12', 3, 0, true)
    mockApi({ 'GET /api/v1/films': () => [], 'GET /api/v1/break-even': () => [now] })
    renderRoutes([{ path: '/', element: <><Celebrations /><PlanPayoff year={null} picked={undefined} onPick={() => {}} /><Refetch /></> }], '/')
    const user = userEvent.setup()
    await screen.findByText('Rialto has paid for itself this month')
    expect(confetti).not.toHaveBeenCalled()

    now = month('2026-12', 2, 1, true)
    await user.click(screen.getByRole('button', { name: 'Refresh' }))
    await screen.findByText('1 more visit and Rialto pays for itself this month')
    now = month('2026-12', 3, 0, true)
    await user.click(screen.getByRole('button', { name: 'Refresh' }))
    expect(await screen.findByText('Rialto just paid for itself this month!')).toBeInTheDocument()
    now = month('2026-12', 4, 0, true)
    await user.click(screen.getByRole('button', { name: 'Refresh' }))
    await screen.findByText('4 visits, worth $52.00 against the $29.99 fee')
    expect(confetti).toHaveBeenCalledTimes(1)
  })
})

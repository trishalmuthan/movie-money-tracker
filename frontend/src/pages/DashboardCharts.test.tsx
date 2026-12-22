import { screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DASHBOARD } from '../test/dashboard'
import { mockApi } from '../test/mockApi'
import { renderRoutes } from '../test/renderRoutes'
import { DashboardPage } from './DashboardPage'

function show(path: string) {
  mockApi({ 'GET /api/v1/dashboard': () => DASHBOARD })
  renderRoutes([{ path: '/', element: <DashboardPage /> }], path)
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 9, 15) })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const segments = (row: HTMLElement) =>
  [...row.querySelectorAll<HTMLElement>('[data-part]')].map((s) => [s.dataset.part, s.style.width])

describe('Spending by month', () => {
  it('says what each month cost and where it went, and links to it', async () => {
    show('/?year=2025')
    const months = within(await screen.findByRole('region', { name: 'By month' }))
    const november = months.getByRole('link', { name: /November 2025/ })
    expect(november).toHaveAttribute('href', '/activity?month=2025-11')
    expect(within(november).getByText('$50.00')).toBeInTheDocument()
    expect(within(november).getByText('1 movie. Gift cards $40.00, subscription $10.00')).toBeInTheDocument()
    expect(segments(november)).toEqual([
      ['gift_cards', '80%'],
      ['subscription', '20%'],
    ])
  })

  it('shows a month where refunds outweigh spending, without a bar', async () => {
    show('/?year=2025')
    const december = await screen.findByRole('link', { name: /December 2025/ })
    expect(within(december).getByText('-$4.00')).toBeInTheDocument()
    expect(within(december).getByText('No movies. Refunds -$4.00')).toBeInTheDocument()
    expect(segments(december)).toEqual([])
  })

  it('counts your tickets and guests’ together, and handles a month that cost nothing', async () => {
    show('/?year=2026')
    const january = await screen.findByRole('link', { name: /January 2026/ })
    expect(within(january).getByText('1 movie. Tickets $18.00')).toBeInTheDocument()
    expect(segments(january)).toEqual([['tickets', '100%']])
    const february = screen.getByRole('link', { name: /February 2026/ })
    expect(within(february).getByText('$0.00')).toBeInTheDocument()
    expect(segments(february)).toEqual([])
  })

  it('is left out for all time', async () => {
    show('/?year=all')
    await screen.findByRole('table')
    expect(screen.queryByRole('region', { name: 'By month' })).not.toBeInTheDocument()
  })
})

describe('Year by year', () => {
  it('compares every category across years', async () => {
    show('/?year=all')
    const table = await screen.findByRole('table', { name: 'Year by year' })
    const rows = within(table)
      .getAllByRole('row')
      .map((row) => [...row.children].map((cell) => cell.textContent))
    expect(rows).toEqual([
      ['', '2026 so far', '2025'],
      ['Gift cards', '$0.00', '$40.00'],
      ['Subscription', '$0.00', '$10.00'],
      ['My tickets', '$6.00', '$0.00'],
      ['Guest tickets', '$12.00', '$0.00'],
      ['Refunds', '$0.00', '-$4.00'],
      ['Spent', '$18.00', '$46.00'],
      ['Movies', '2', '1'],
      ['Cost per movie', '$7.00', '$10.00'],
    ])
  })
})

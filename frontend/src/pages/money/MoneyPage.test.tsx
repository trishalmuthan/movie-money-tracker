import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ActivityEntry } from '../../lib/activity'
import { mockApi } from '../../test/mockApi'
import { renderRoutes } from '../../test/renderRoutes'
import { ActivityRedirect, MoneyPage } from './MoneyPage'

const entry = (e: Partial<ActivityEntry> & Pick<ActivityEntry, 'kind' | 'id' | 'date' | 'amount'>): ActivityEntry => ({
  chain_id: 1,
  description: 'Entry',
  payment_source: null,
  effective_cost: null,
  is_overridden: false,
  from_sheet: false,
  poster_url: null,
  ...e,
})

// Newest first, as GET /activity returns it.
const ENTRIES = [
  entry({ kind: 'credit', id: 2, date: '2026-04-02', description: 'Back on the card', amount: -300, payment_source: 'gift_card' }),
  entry({ kind: 'fee', id: 2, date: '2026-03-22', description: 'Regal subscription', amount: 0, payment_source: 'bank', is_overridden: true }),
  entry({ kind: 'visit', id: 4, date: '2026-03-10', description: 'Free Movie', amount: 0, payment_source: 'free' }),
  entry({ kind: 'credit', id: 1, date: '2026-02-20', description: 'Broken seat', amount: -717, payment_source: 'bank' }),
  entry({ kind: 'visit', id: 2, date: '2026-02-16', chain_id: 2, description: 'Small Film', amount: 500, payment_source: 'bank' }),
  entry({ kind: 'visit', id: 1, date: '2026-02-15', description: 'Big Film (+3 guests)', amount: 2600, payment_source: 'gift_card' }),
  entry({ kind: 'fee', id: 1, date: '2026-01-22', description: 'Regal subscription', amount: 599, payment_source: 'bank' }),
  entry({ kind: 'gift_card', id: 1, date: '2026-01-01', description: 'Regal gift card ($50.00 value)', amount: 3500 }),
  entry({ kind: 'gift_card', id: 9, date: '2025-11-27', description: 'Older gift card', amount: 4000 }),
]

function show(path = '/money', entries = ENTRIES) {
  let current = [...entries]
  const api = mockApi({
    'GET /api/v1/chains': () => [
      { id: 1, name: 'Regal', standard_ticket_price: 1500 },
      { id: 2, name: 'Cinemark', standard_ticket_price: 1500 },
    ],
    'GET /api/v1/activity': () => current,
    'DELETE /api/v1/visits/:id': ({ params }) => {
      current = current.filter((e) => !(e.kind === 'visit' && e.id === Number(params.id)))
      return { status: 204 }
    },
  })
  const router = renderRoutes(
    [
      { path: '/money', element: <MoneyPage /> },
      { path: '/activity', element: <ActivityRedirect /> },
    ],
    path,
  )
  return { api, router, user: userEvent.setup() }
}

/** What's in the table, top to bottom. */
const listed = () =>
  within(screen.getByRole('table'))
    .getAllByRole('link', { name: /^Edit / })
    .map((link) => link.textContent)

const tile = (name: RegExp) => screen.getByRole('radio', { name })

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('Money', () => {
  it('lists only what moved bank money, newest first, for the latest year', async () => {
    show()
    await screen.findByRole('table')
    expect(listed()).toEqual([
      'Broken seat',
      'Small Film',
      'Regal subscription',
      'Regal gift card ($50.00 value)',
    ])
    const seat = screen.getByRole('row', { name: /Broken seat/ })
    expect(within(seat).getByText('-$7.17')).toBeInTheDocument()
  })

  it('totals each type, with refunds taken off everything', async () => {
    show()
    await screen.findByRole('table')
    expect(tile(/Everything \$38\.82/)).toBeChecked()
    expect(tile(/Gift cards \$35\.00/)).toBeInTheDocument()
    expect(tile(/Subscription \$5\.99/)).toBeInTheDocument()
    expect(tile(/Tickets \$5\.00/)).toBeInTheDocument()
    expect(tile(/Refunds -\$7\.17/)).toBeInTheDocument()
  })

  it('filters by picking a total, and keeps the choice in the URL', async () => {
    const { router, user } = show()
    await screen.findByRole('table')
    await user.click(tile(/Tickets/))
    expect(listed()).toEqual(['Small Film'])
    expect(router.state.location.search).toBe('?type=tickets')
    // The totals don't change with the filter.
    expect(tile(/Everything \$38\.82/)).toBeInTheDocument()
  })

  it('switches year, or shows all time', async () => {
    const { user } = show()
    await screen.findByRole('table')
    await user.click(screen.getByRole('radio', { name: '2025' }))
    expect(listed()).toEqual(['Older gift card'])
    await user.click(screen.getByRole('radio', { name: 'All time' }))
    expect(listed()).toHaveLength(5)
    expect(tile(/Everything \$78\.82/)).toBeInTheDocument()
    expect(screen.getByText('Nov 27, 2025')).toBeInTheDocument()
  })

  it('can show what moved no bank money, without counting it', async () => {
    const { user } = show()
    await screen.findByRole('table')
    await user.click(screen.getByRole('checkbox', { name: /Show 3 more/ }))
    expect(listed()).toEqual([
      'Back on the card',
      'Regal subscription',
      'Broken seat',
      'Small Film',
      'Big Film (+3 guests)',
      'Regal subscription',
      'Regal gift card ($50.00 value)',
    ])
    expect(screen.getByText('paid by gift card')).toBeInTheDocument()
    expect(screen.getByText('back onto gift card')).toBeInTheDocument()
    expect(screen.getByText('skipped')).toBeInTheDocument()
    expect(tile(/Everything \$38\.82/)).toBeInTheDocument()
  })

  it('always lists a gift card, even one that cost nothing', async () => {
    show('/money', [entry({ kind: 'gift_card', id: 3, date: '2026-05-01', description: 'A present', amount: 0 })])
    await screen.findByRole('table')
    expect(listed()).toEqual(['A present'])
  })

  it('sorts by a column, and says which way', async () => {
    const { user } = show()
    await screen.findByRole('table')
    const header = (name: string) => screen.getByRole('columnheader', { name })
    expect(header('Date')).toHaveAttribute('aria-sort', 'descending')
    await user.click(screen.getByRole('button', { name: 'Amount' }))
    expect(listed()[0]).toBe('Regal gift card ($50.00 value)')
    expect(header('Amount')).toHaveAttribute('aria-sort', 'descending')
    expect(header('Date')).not.toHaveAttribute('aria-sort')
    await user.click(screen.getByRole('button', { name: 'Amount' }))
    expect(listed()[0]).toBe('Broken seat')
    expect(header('Amount')).toHaveAttribute('aria-sort', 'ascending')
  })

  it('edits everything, and deletes all but fees', async () => {
    const { api, user } = show()
    await screen.findByRole('table')
    const hrefs = screen.getAllByRole('link', { name: /^Edit / }).map((a) => a.getAttribute('href'))
    expect(hrefs).toEqual(['refund-1', 'visit-2', 'fee-1', 'gift-card-1'].map((entry) => `/money?edit=${entry}`))
    expect(screen.queryByRole('button', { name: 'Delete Regal subscription' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Delete Small Film' }))
    expect(api.calls.some((c) => c.method === 'DELETE')).toBe(false)
    await user.click(screen.getByRole('button', { name: 'Yes, delete' }))
    expect(api.calls.find((c) => c.method === 'DELETE')?.path).toBe('/api/v1/visits/2')
    await waitFor(() => expect(listed()).not.toContain('Small Film'))
  })

  it('narrows to a month and chain from an old Activity link, with a way out', async () => {
    const { router, user } = show('/activity?kind=visit&chain=2&month=2026-02')
    await screen.findByRole('table')
    expect(router.state.location.pathname).toBe('/money')
    expect(listed()).toEqual(['Small Film'])
    expect(await screen.findByText(/February 2026, Cinemark only/)).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Show everything' }))
    expect(listed()).toHaveLength(4)
  })

  it('names each chain, even when the names arrive after the entries', async () => {
    const { user } = show()
    const film = await screen.findByRole('row', { name: /Small Film/ })
    expect(await within(film).findByText('Cinemark')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Chain' }))
    expect(listed()[0]).toBe('Small Film')
  })

  it('says so when nothing fits', async () => {
    show('/money?type=refunds&year=2025')
    expect(await screen.findByText('No bank money moved here.')).toBeInTheDocument()
  })

  it('invites you to start when there is nothing yet', async () => {
    show('/money', [])
    expect(await screen.findByText(/Nothing logged yet/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Add a gift card' })).toHaveAttribute('href', '/money?log=gift-card')
    expect(screen.getByRole('link', { name: 'Add a refund' })).toHaveAttribute('href', '/money?log=refund')
  })
})

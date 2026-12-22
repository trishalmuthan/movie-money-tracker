import { fireEvent, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mockApi } from '../test/mockApi'
import { renderRoutes } from '../test/renderRoutes'
import { FilmsPage } from './FilmsPage'

const HARBOR = {
  tmdb_id: 101,
  title: 'Night Harbor',
  year: 2026,
  poster_url: '/api/v1/films/posters/101',
  visits: 2,
  my_cost: 650,
  guest_tickets: 3,
  last_seen: '2026-04-02',
}
const SHORTS = {
  tmdb_id: null,
  title: 'Local Shorts Night',
  year: null,
  poster_url: null,
  visits: 1,
  my_cost: 0,
  guest_tickets: 0,
  last_seen: '2026-01-15',
}

function show(films: unknown[]) {
  mockApi({ 'GET /api/v1/films': () => films })
  renderRoutes([{ path: '/films', element: <FilmsPage /> }], '/films')
}

afterEach(() => vi.unstubAllGlobals())

describe('Films', () => {
  it('shows each film with its visits, cost and guests', async () => {
    show([HARBOR, SHORTS])
    const harbor = await screen.findByRole('listitem', { name: 'Night Harbor' })
    expect(within(harbor).getByText('2026')).toBeInTheDocument()
    expect(within(harbor).getByText('$6.50')).toBeInTheDocument()
    expect(within(harbor).getByText('2 visits, 3 guest tickets')).toBeInTheDocument()
    expect(harbor.querySelector('img')).toHaveAttribute('src', HARBOR.poster_url)

    const shorts = screen.getByRole('listitem', { name: 'Local Shorts Night' })
    expect(within(shorts).getByText('1 visit')).toBeInTheDocument()
    expect(shorts.querySelector('img')).toBeNull()
    expect(screen.getByText("You've seen 2 films in 3 visits.")).toBeInTheDocument()
  })

  it('falls back to a title card when a poster fails to load', async () => {
    show([HARBOR])
    const harbor = await screen.findByRole('listitem', { name: 'Night Harbor' })
    fireEvent.error(harbor.querySelector('img')!)
    expect(harbor.querySelector('img')).toBeNull()
    expect(within(harbor).getAllByText('Night Harbor')).toHaveLength(2) // on the card and below it
  })

  it('invites you to log a visit when there are none', async () => {
    show([])
    expect(await screen.findByRole('link', { name: 'Log a visit' })).toHaveAttribute(
      'href',
      '/visits/new',
    )
  })
})

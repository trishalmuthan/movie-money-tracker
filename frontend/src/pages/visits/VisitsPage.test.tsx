import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Outlet } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Facts, FilmSeen, Person } from '../../api/films'
import { FilmPanel } from '../../components/FilmPanel'
import { PersonPanel } from '../../components/PersonPanel'
import { mockApi } from '../../test/mockApi'
import { renderRoutes } from '../../test/renderRoutes'
import { VisitsPage } from './VisitsPage'

const visit = { chain_id: 1, guest_count: 0, joined_count: 0, amount: 0, payment_source: 'free', note: null, buddies: [] }
const HARBOR = {
  tmdb_id: 101,
  title: 'Night Harbor',
  year: 2026,
  poster_url: '/api/v1/films/posters/101',
  runtime: 120,
  genres: ['Drama', 'Thriller'],
  visits: 2,
  my_cost: 650,
  guests: 3,
  last_seen: '2026-04-02',
  log: [
    { ...visit, id: 7, date: '2026-04-02', guest_count: 3, amount: 2600, payment_source: 'bank' },
    { ...visit, id: 4, date: '2026-03-10', note: 'Matinee', buddies: [] },
  ],
}
const MOONS = {
  ...HARBOR, tmdb_id: 103, title: 'Paper Moons', poster_url: null, genres: ['Comedy', 'Drama'], visits: 1, my_cost: 900, guests: 0,
  last_seen: '2026-02-01', log: [{ ...visit, id: 3, date: '2026-02-01', amount: 900, payment_source: 'gift_card' }],
}
const SHORTS = {
  ...MOONS, tmdb_id: null, title: 'Local Shorts Night', year: null, runtime: null, genres: [], my_cost: 0, last_seen: '2026-01-15',
  log: [{ ...visit, id: 1, date: '2026-01-15' }],
}

const NO_FACTS: Facts = { movies: 0, timed_movies: 0, minutes: 0, cost_per_hour: null, longest: null, genres: [] }

function show(films: FilmSeen[], { path = '/films', unmatched = 0, facts = NO_FACTS, people = [] as Person[] } = {}) {
  let current = films
  const api = mockApi({
    'GET /api/v1/films': () => current,
    'GET /api/v1/facts': () => facts,
    'GET /api/v1/people': () => people,
    'GET /api/v1/people/:id/next': () => ({
      films: [{ tmdb_id: 9, title: 'Far Shore', release_date: '2027-02-05', poster_url: null, role: 'actor', character: null, in_theaters: false }],
      unavailable: null,
    }),
    'GET /api/v1/films/match': () => ({ unmatched, has_key: true }),
    'GET /api/v1/chains': () => [{ id: 1, name: 'Rialto', standard_ticket_price: 1300 }],
    'DELETE /api/v1/visits/:id': ({ params }) => {
      current = current
        .map((f) => ({ ...f, log: f.log.filter((v) => v.id !== Number(params.id)) }))
        .filter((f) => f.log.length > 0)
      return { status: 204 }
    },
  })
  const layout = <><Outlet /><FilmPanel /><PersonPanel /></>
  const router = renderRoutes([{ element: layout, children: [{ path: '/films', element: <VisitsPage /> }] }], path)
  return { api, router }
}

const wall = async () =>
  within(await screen.findByRole('list', { name: 'Films' }))
    .getAllByRole('link')
    .map((link) => link.getAttribute('aria-label'))

afterEach(() => vi.unstubAllGlobals())

describe('Films', () => {
  it('shows every film, most recent first, with what it cost you', async () => {
    show([HARBOR, MOONS, SHORTS])
    expect(await wall()).toEqual([
      'Night Harbor, cost you $6.50',
      'Paper Moons, cost you $9.00',
      'Local Shorts Night, free',
    ])
    expect(screen.getByRole('heading', { level: 1, name: '4 theater visits' })).toBeInTheDocument()
    const harbor = screen.getByRole('link', { name: /Night Harbor/ })
    expect(harbor.querySelector('img')).toHaveAttribute('src', HARBOR.poster_url)
    fireEvent.error(harbor.querySelector('img')!)
    expect(harbor.querySelector('img')).toBeNull()
  })

  it('sorts, keeping the order in the URL', async () => {
    const { router } = show([HARBOR, MOONS, SHORTS])
    const user = userEvent.setup()
    await user.click(await screen.findByRole('radio', { name: 'Cost you most' }))
    expect((await wall())[0]).toMatch('Paper Moons')
    expect(router.state.location.search).toBe('?sort=cost')
    await user.click(screen.getByRole('radio', { name: 'Most guests' }))
    expect((await wall())[0]).toBe('Night Harbor, 3 guests')
    await user.click(screen.getByRole('radio', { name: 'A to Z' }))
    expect((await wall())[0]).toMatch('Local Shorts Night')
  })

  it('finds a film as you type', async () => {
    show([HARBOR, MOONS])
    const user = userEvent.setup()
    const box = await screen.findByRole('searchbox', { name: 'Find a film' })
    await user.type(box, 'MOON')
    expect(await wall()).toEqual(['Paper Moons, cost you $9.00'])
    await user.type(box, 'zz')
    expect(screen.getByText('No films match “MOONzz”.')).toBeInTheDocument()
  })

  it('says how long you sat there, and filters the wall by genre', async () => {
    const facts = {
      movies: 4, timed_movies: 3, minutes: 405, cost_per_hour: 251,
      longest: { title: 'Paper Moons', minutes: 165 }, genres: [],
    }
    const { router } = show([HARBOR, MOONS, SHORTS], { facts })
    const user = userEvent.setup()
    expect(await screen.findByText('7 hours in a theater seat, at $2.51 an hour')).toBeInTheDocument()
    expect(
      screen.getByText('Leaves out 1 visit with no known length.'),
    ).toBeInTheDocument()

    const wall = screen.getByRole('list', { name: 'Films' })
    await user.click(screen.getByRole('button', { name: 'Comedy, 1 film' }))
    expect(within(wall).getAllByRole('listitem')).toHaveLength(1)
    expect(router.state.location.search).toBe('?genre=Comedy')
    await user.click(screen.getByRole('button', { name: 'Comedy, 1 film' }))
    expect(within(wall).getAllByRole('listitem')).toHaveLength(3)
  })

  it('shows a year as a calendar, with a poster on each day you went', async () => {
    const older = { ...SHORTS, title: 'Old Reel', log: [{ ...visit, id: 9, date: '2025-12-31' }] }
    const sameDay = { ...SHORTS, title: 'Double Bill', log: [{ ...visit, id: 8, date: '2026-04-02' }] }
    const { router } = show([HARBOR, sameDay, MOONS, SHORTS, older])
    const user = userEvent.setup()
    await user.click(await screen.findByRole('radio', { name: 'Calendar' }))
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('5 visits in 2026')

    const april = screen.getByRole('region', { name: 'April, 2 visits' })
    expect(within(april).getAllByRole('link').map((link) => link.getAttribute('aria-label'))).toEqual([
      'Night Harbor, Apr 2, 2026',
      'Double Bill, Apr 2, 2026',
    ])
    // April 1, 2026 was a Wednesday, the fourth column.
    expect(within(april).getByText('1')).toHaveStyle({ gridColumnStart: '4' })
    expect(within(april).getByRole('link', { name: /Night Harbor/ })).toHaveAttribute(
      'href',
      '/films?view=calendar&film=7',
    )

    await user.click(screen.getByRole('radio', { name: '2025' }))
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('1 visit in 2025')
    await user.click(screen.getByRole('radio', { name: 'Posters' }))
    expect(router.state.location.search).toBe('')
    expect(screen.getByRole('list', { name: 'Films' })).toBeInTheDocument()
  })

  it('shows when, where, who with and how often you go', async () => {
    const tuesdays = ['2026-03-03', '2026-03-10', '2026-03-17', '2026-04-28'].map((date, i) => ({ ...visit, id: 20 + i, date }))
    const saturday = { ...visit, id: 30, date: '2025-12-27', guest_count: 2, joined_count: 1 }
    const router = show([{ ...HARBOR, log: [...tuesdays, saturday] }], { path: '/films?view=stats' }).router
    const user = userEvent.setup()
    expect(await screen.findByRole('heading', { level: 1, name: 'Tuesday is your theater day' })).toBeInTheDocument()
    expect(screen.getByText('4 of your 5 visits')).toBeInTheDocument()
    expect(screen.getByText('Saturday: 1 visit')).toBeInTheDocument()
    expect(await screen.findByText('Rialto')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'You have company 20% of the time' })).toBeInTheDocument()
    expect(screen.getByText('2 guest tickets from you, 1 guest who paid their own way')).toBeInTheDocument()
    expect(screen.getByText('66 days')).toBeInTheDocument()

    await user.click(screen.getByRole('radio', { name: '2026' }))
    expect(screen.getByRole('heading', { level: 1, name: '4 theater visits in 2026' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'You always go alone' })).toBeInTheDocument()
    expect(screen.getByText(/from Mar 17 to Apr 28, 2026/)).toBeInTheDocument()
    expect(router.state.location.search).toBe('?view=stats&year=2026')
  })

  it('does not call a thin lead your theater day', async () => {
    // Sunday to Thursday once each, and Friday twice.
    const days = ['01', '02', '03', '04', '05', '06', '13'].map((day, i) => ({ ...visit, id: 40 + i, date: `2026-03-${day}` }))
    show([{ ...HARBOR, log: days }], { path: '/films?view=stats' })
    expect(await screen.findByRole('heading', { level: 1, name: '7 theater visits' })).toBeInTheDocument()
    expect(screen.getByText('Most often on a Friday: 2 of 7')).toBeInTheDocument()
  })

  describe('people', () => {
    const LAST = { ...MOONS, tmdb_id: 105, title: 'Last Train', log: [{ ...visit, id: 9, date: '2026-01-20' }] }
    const person = (tmdb_id: number, name: string, ...films: number[]): Person => ({
      tmdb_id, name, photo_url: null,
      credits: films.map((film_id) => ({ film_id, role: tmdb_id === 4 ? 'director' as const : 'actor' as const, character: 'The Captain' })),
    })
    const PEOPLE = [person(3, 'Cy Okafor', 105), person(1, 'Ana Reyes', 101, 103), person(2, 'Bo Lindqvist', 103, 105), person(4, 'Di Moreau', 101)]
    const open = () => show([HARBOR, MOONS, LAST], { path: '/films?view=people', people: PEOPLE })
    const names = async () =>
      within(await screen.findByRole('list', { name: 'People' })).getAllByRole('link').map((link) => link.getAttribute('aria-label'))

    it('ranks who you keep seeing, and finds anyone else', async () => {
      open()
      const user = userEvent.setup()
      expect(await screen.findByRole('heading', { level: 1, name: 'Ana Reyes is your most familiar face' })).toBeInTheDocument()
      expect(await names()).toEqual(['Ana Reyes, 2 films, 6 hours', 'Bo Lindqvist, 2 films, 4 hours'])
      await user.type(screen.getByRole('searchbox', { name: 'Find a person' }), 'moreau')
      expect(await names()).toEqual(['Di Moreau, 1 film, 4 hours'])
      await user.click(screen.getByRole('radio', { name: 'Actors' }))
      expect(screen.getByText('Nobody matches “moreau”.')).toBeInTheDocument()
    })

    it('opens someone, then their film, then someone else in it', async () => {
      open()
      const user = userEvent.setup()
      await user.click(await screen.findByRole('link', { name: /^Ana Reyes, 2/ }))
      const ana = within(await screen.findByRole('dialog', { name: 'Ana Reyes' }))
      expect(ana.getByText('6 hours')).toBeInTheDocument()
      expect(ana.getByText('as The Captain, 2 visits')).toBeInTheDocument()
      expect(await ana.findByText('Far Shore')).toBeInTheDocument()
      await user.click(ana.getByRole('link', { name: /Paper Moons.*as The Captain/ }))
      const moons = within(await screen.findByRole('dialog', { name: 'Paper Moons' }))
      expect(screen.queryByRole('dialog', { name: 'Ana Reyes' })).not.toBeInTheDocument()
      await user.click(within(moons.getByRole('list', { name: 'Familiar faces' })).getByRole('link', { name: /Bo Lindqvist/ }))
      expect(await screen.findByRole('dialog', { name: 'Bo Lindqvist' })).toBeInTheDocument()
    })

    it('connects two people through your films', async () => {
      open()
      const user = userEvent.setup()
      // Starts with the longest way from your most familiar face.
      expect(await screen.findByLabelText('From')).toHaveValue('Ana Reyes')
      expect(screen.getByLabelText('To')).toHaveValue('Cy Okafor')
      expect(screen.getByText('Linked by 2 films')).toBeInTheDocument()
      await user.clear(screen.getByLabelText('To'))
      expect(screen.getByText("Choose two people you've seen.")).toBeInTheDocument()
      await user.type(screen.getByLabelText('To'), 'di moreau')
      expect(screen.getByText('Linked by 1 film')).toBeInTheDocument()
    })
  })

  it('says when there are no regulars yet', async () => {
    show([HARBOR], { path: '/films?view=people' })
    expect(await screen.findByText(/Nobody yet/)).toBeInTheDocument()
  })

  it('offers matching while visits have no film', async () => {
    show([HARBOR], { unmatched: 2 })
    expect(await screen.findByText(/2 visits have no film yet/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Match films' })).toHaveAttribute('href', '/films/match')
  })

  it('invites you to log a visit when there are none', async () => {
    show([])
    expect(await screen.findByRole('link', { name: 'Log a visit' })).toHaveAttribute('href', '/films?log=movie')
  })
})

describe('A film’s panel', () => {
  it('opens over the wall with every visit, and closes back to it', async () => {
    const { router } = show([HARBOR, SHORTS], { path: '/films?sort=title' })
    const user = userEvent.setup()
    await user.click(await screen.findByRole('link', { name: /Night Harbor/ }))
    const panel = within(await screen.findByRole('dialog', { name: 'Night Harbor' }))
    expect(router.state.location.search).toBe('?sort=title&film=7')
    expect(await panel.findByText('Rialto, with 3 guests, paid by bank')).toBeInTheDocument()
    expect(panel.getByText('Apr 2, 2026')).toBeInTheDocument()
    expect(panel.getByText('$26.00')).toBeInTheDocument()
    expect(panel.getByText('Matinee')).toBeInTheDocument()
    expect(panel.getByText('2 visits, cost you $6.50')).toBeInTheDocument()
    expect(panel.getByRole('link', { name: 'Edit visit on Apr 2, 2026' })).toHaveAttribute('href', expect.stringMatching(/film=7.*&edit=visit-7$/))
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(router.state.location.search).toBe('?sort=title')
  })

  it('links to logging another visit to the film', async () => {
    show([HARBOR], { path: '/films?film=4' })
    expect(await screen.findByRole('link', { name: 'Seen it again' })).toHaveAttribute(
      'href',
      '/films?film=4&log=movie&again=7',
    )
  })

  it('deletes a visit after confirming, and closes with the last one', async () => {
    const { api, router } = show([HARBOR], { path: '/films?film=7' })
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Delete visit on Apr 2, 2026' }))
    expect(api.calls.some((c) => c.method === 'DELETE')).toBe(false)
    await user.click(screen.getByRole('button', { name: 'Yes, delete' }))
    await waitFor(() => expect(router.state.location.search).toBe('?film=4'))
    expect(await screen.findByRole('dialog', { name: 'Night Harbor' })).toBeInTheDocument()

    await user.click(await screen.findByRole('button', { name: 'Delete visit on Mar 10, 2026' }))
    await user.click(screen.getByRole('button', { name: 'Yes, delete' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(router.state.location.search).toBe('')
  })

  it('explains a link to a visit that is gone', async () => {
    show([HARBOR], { path: '/films?film=99' })
    expect(await screen.findByText("This visit doesn't exist. It may have been deleted.")).toBeInTheDocument()
  })
})

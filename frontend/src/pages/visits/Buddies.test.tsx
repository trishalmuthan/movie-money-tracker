import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Outlet } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { FilmSeen } from '../../api/films'
import { BuddyPanel } from '../../components/BuddyPanel'
import { mockApi } from '../../test/mockApi'
import { renderRoutes } from '../../test/renderRoutes'
import { VisitsPage } from './VisitsPage'

type Log = FilmSeen['log'][number]
const visit = (id: number, date: string, guest_count: number, buddies: string[]): Log => ({
  id, date, chain_id: 1, guest_count, joined_count: 0, amount: 0, payment_source: 'free', note: null, buddies,
})
const film = (title: string, ...log: Log[]): FilmSeen => ({
  tmdb_id: null, title, year: null, poster_url: null, runtime: null, genres: [], visits: log.length, my_cost: 0,
  guests: 0, last_seen: log[0].date, log,
})

function show(start: FilmSeen[]) {
  let films = start
  const change = (names: (visit: Log) => string[]) => {
    films = films.map((f) => ({ ...f, log: f.log.map((v) => ({ ...v, buddies: names(v) })) }))
  }
  const api = mockApi({
    'GET /api/v1/films': () => films,
    'PUT /api/v1/visits/:id/buddies': ({ params, body }) => {
      change((v) => (String(v.id) === params.id ? (body as { buddies: string[] }).buddies : v.buddies))
      return {}
    },
    'POST /api/v1/buddies/rename': ({ body }) => {
      const { name, new_name } = body as { name: string; new_name: string }
      change((v) => [...new Set(v.buddies.map((b) => (b === name ? new_name : b)))])
      return { status: 204 }
    },
  })
  const layout = <><Outlet /><BuddyPanel /></>
  renderRoutes([{ element: layout, children: [{ path: '/films', element: <VisitsPage /> }] }], '/films?view=buddies')
  return api
}

afterEach(() => vi.unstubAllGlobals())

describe('Buddies', () => {
  it('puts names to past visits, one at a time', async () => {
    const api = show([film('Harbor', visit(2, '2026-03-02', 2, [])), film('Moons', visit(1, '2026-01-02', 1, []))])
    const user = userEvent.setup()
    expect(await screen.findByRole('heading', { name: 'Who do you go with?' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Who came to Harbor?' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByText('Add a name, or skip this visit')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Add a name'), 'Sam')
    await user.click(screen.getByRole('button', { name: 'Add' }))
    expect(screen.getByText('1 of 2 guests named')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Add a name'), 'Alex')
    expect(screen.getByText('2 of 2 guests named')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save' })) // Alex counts while still being typed
    expect(await screen.findByRole('heading', { name: 'Who came to Moons?' })).toBeInTheDocument()
    expect(api.calls).toContainEqual({
      method: 'PUT', path: '/api/v1/visits/2/buddies', body: { buddies: ['Sam', 'Alex'] },
    })
    await user.click(screen.getByRole('button', { name: 'Alex' }))
    await user.click(screen.getByRole('button', { name: 'Sam' }))
    expect(screen.getByText(/You logged 1 guest for this visit/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Alex' }))
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByRole('heading', { name: 'Sam is your theater buddy' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Name who came' })).not.toBeInTheDocument()
  })

  it('skips a visit you would rather not name', async () => {
    show([film('Harbor', visit(2, '2026-03-02', 2, []))])
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Skip' }))
    expect(screen.queryByRole('heading', { name: 'Who came to Harbor?' })).not.toBeInTheDocument()
  })

  it('shows what you saw with someone, and combines two names', async () => {
    show([
      film('Harbor', visit(3, '2026-03-02', 1, ['Sam']), visit(2, '2026-02-02', 1, ['Sam'])),
      film('Moons', visit(1, '2026-01-02', 1, ['Samm'])),
    ])
    const user = userEvent.setup()
    await user.click(await screen.findByRole('link', { name: /Samm/ }))
    const panel = within(await screen.findByRole('dialog', { name: 'Samm' }))
    expect(panel.getByText('You saw Moons on Jan 2, 2026')).toBeInTheDocument()
    await user.click(panel.getByRole('button', { name: 'Rename' }))
    await user.clear(panel.getByLabelText('Name'))
    await user.type(panel.getByLabelText('Name'), 'sam')
    expect(panel.getByText(/You already have Sam/)).toBeInTheDocument()
    await user.clear(panel.getByLabelText('Name'))
    await user.type(panel.getByLabelText('Name'), 'Sam')
    await user.click(panel.getByRole('button', { name: 'Combine' }))
    const combined = within(await screen.findByRole('dialog', { name: 'Sam' }))
    expect(await combined.findByText('3 visits together')).toBeInTheDocument()
  })
})

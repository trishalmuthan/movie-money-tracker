import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { FilmSeen } from '../../api/films'
import { mockApi } from '../../test/mockApi'
import { renderRoutes } from '../../test/renderRoutes'
import { Tickets } from './Tickets'

const visit = { chain_id: 1, guest_count: 0, joined_count: 0, amount: 0, payment_source: 'free' as const, note: null, buddies: [] }
const film = (title: string, log: FilmSeen['log']): FilmSeen => ({
  tmdb_id: null, title, year: null, poster_url: null, runtime: null, genres: [], visits: log.length,
  my_cost: 0, guests: 0, last_seen: log[0].date, log,
})
const FILMS = [
  film('Night Harbor', [
    { ...visit, id: 7, date: '2026-04-02', guest_count: 3, amount: 2600, payment_source: 'bank' },
    { ...visit, id: 4, date: '2026-03-10' },
  ]),
  film('Paper Moons', [{ ...visit, id: 9, date: '2026-02-01', chain_id: 2 }]),
]

function show(path = '/films?view=tickets') {
  mockApi({
    'GET /api/v1/chains': () => [
      { id: 1, name: 'Rialto', standard_ticket_price: 1300 },
      { id: 2, name: 'Bijou', standard_ticket_price: 1300 },
    ],
  })
  return renderRoutes([{ path: '/films', element: <Tickets films={FILMS} /> }], path)
}

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('Tickets', () => {
  it('opens on your latest visit and flips through by button and arrow key', async () => {
    const router = show()
    const user = userEvent.setup()
    expect(
      await screen.findByRole('img', { name: 'No. 0003, Night Harbor, Apr 2, 2026, Rialto, admit 4, $26.00' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Later' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Earlier' }))
    expect(
      screen.getByRole('img', { name: 'No. 0002, Night Harbor, Mar 10, 2026, Rialto, admit 1, Free' }),
    ).toBeInTheDocument()
    await user.keyboard('{ArrowLeft}{ArrowLeft}')
    expect(screen.getByRole('img', { name: /No\. 0001, Paper Moons, .* Bijou/ })).toBeInTheDocument()
    expect(router.state.location.search).toBe('?view=tickets&ticket=9')
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('img', { name: /No\. 0002/ })).toBeInTheDocument()
  })

  it('jumps to any ticket', async () => {
    show()
    const user = userEvent.setup()
    const all = await screen.findByRole('list', { name: 'All tickets' })
    await user.click(within(all).getByRole('button', { name: 'Paper Moons, Feb 1, 2026' }))
    expect(await screen.findByRole('img', { name: /No\. 0001/ })).toBeInTheDocument()
  })
})

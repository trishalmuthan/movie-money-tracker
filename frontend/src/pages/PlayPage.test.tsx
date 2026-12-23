import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { FilmSeen } from '../api/films'
import { mockApi } from '../test/mockApi'
import { renderRoutes } from '../test/renderRoutes'
import { PlayPage } from './PlayPage'

const film = (n: number): FilmSeen => ({
  tmdb_id: null, title: `Film ${n}`, year: null, poster_url: null, runtime: null, genres: [], visits: 1, my_cost: 0,
  guests: 0, last_seen: '',
  log: [{
    id: n, date: `2026-${String((n % 12) + 1).padStart(2, '0')}-10`, chain_id: (n % 2) + 1, guest_count: 0,
    joined_count: 0, amount: 0, payment_source: 'free', note: null, buddies: [],
  }],
})

function show(films: FilmSeen[]) {
  mockApi({
    'GET /api/v1/films': () => films,
    'GET /api/v1/chains': () => [
      { id: 1, name: 'Rialto', standard_ticket_price: 1300 }, { id: 2, name: 'Orpheum', standard_ticket_price: 1300 },
    ],
  })
  renderRoutes([{ path: '/play', element: <PlayPage /> }], '/play')
}

/** Always pick the first choice, and count what the page says was right. */
async function play(user: ReturnType<typeof userEvent.setup>) {
  let right = 0
  await screen.findByRole('list', { name: /^Question 1 of 8/ })
  for (let i = 0; i < 8; i++) {
    await user.click(screen.getAllByRole('button')[0])
    if (screen.getByRole('status').textContent!.startsWith('Right!')) right++
    await user.keyboard('{Enter}') // the way on has focus
  }
  return right
}

beforeEach(() => localStorage.clear())
afterEach(() => vi.unstubAllGlobals())

it('plays eight rounds, keeps score and remembers your best', async () => {
  show([...Array(20)].map((_, n) => film(n)))
  const user = userEvent.setup()
  const right = await play(user)
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(`${right} of 8`)
  await user.click(screen.getByRole('button', { name: 'Play again' }))
  const again = await play(user)
  expect(screen.getByText(again > right ? `A new best, up from ${right} of 8` : `Your best is ${right} of 8`)).toBeInTheDocument()
})

it('waits for enough visits', async () => {
  show([film(1)])
  expect(await screen.findByText(/Log a few more visits/)).toBeInTheDocument()
})

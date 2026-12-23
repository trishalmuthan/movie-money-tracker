import { useQueryClient } from '@tanstack/react-query'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { FilmSeen } from '../api/films'
import { Celebrations } from '../components/Celebrations'
import { mockApi } from '../test/mockApi'
import { renderRoutes } from '../test/renderRoutes'
import { BadgesPage } from './BadgesPage'

vi.mock('canvas-confetti', () => ({ default: vi.fn() }))

const visit = { chain_id: 1, guest_count: 0, joined_count: 0, amount: 0, payment_source: 'free' as const, note: null, buddies: [] }
const harbor = (dates: string[]): FilmSeen => ({
  tmdb_id: 101, title: 'Night Harbor', year: 2026, poster_url: null, runtime: 100, genres: [],
  visits: dates.length, my_cost: 0, guests: 0, last_seen: dates[0],
  log: dates.map((date, i) => ({ ...visit, id: i + 1, date })),
})

function Refetch() {
  const client = useQueryClient()
  return <button onClick={() => void client.invalidateQueries()}>Refetch</button>
}

function show(films: FilmSeen[]) {
  const state = { films }
  mockApi({ 'GET /api/v1/films': () => state.films, 'GET /api/v1/break-even': () => [] })
  renderRoutes([{ path: '/', element: <><BadgesPage /><Celebrations /><Refetch /></> }], '/')
  return state
}

afterEach(() => vi.unstubAllGlobals())

describe('BadgesPage', () => {
  it('shows what you have earned and how close the rest are', async () => {
    show([harbor(['2026-03-10'])])
    const earned = await screen.findByRole('list', { name: 'Earned' })
    expect(within(earned).getByRole('heading', { name: 'Opening night' })).toBeInTheDocument()
    expect(within(earned).getByText('Earned Mar 10, 2026')).toBeInTheDocument()
    expect(screen.getByText('Best so far: 100 minutes')).toBeInTheDocument()
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })

  it('says how many times you have earned one', async () => {
    show([harbor(['2026-03-20', '2026-03-20', '2026-03-10', '2026-03-10'])])
    const card = (await screen.findByRole('heading', { name: 'Double feature' })).closest('li')!
    expect(within(card).getByText('Earned 2 times, first Mar 10, 2026')).toBeInTheDocument()
  })

  it('tells your best streak from the one you are on', async () => {
    show([harbor(['2020-03-10', '2020-03-03'])])
    await userEvent.setup().click(await screen.findByRole('radio', { name: 'Streaks' }))
    const card = (await screen.findByRole('heading', { name: 'Every week' })).closest('li')!
    expect(within(card).getByText('Right now: no streak')).toBeInTheDocument()
    expect(within(card).getByText('Best so far: 2 weeks in a row')).toBeInTheDocument()
  })

  it('shows one kind at a time, and the rest when asked', async () => {
    show([harbor(['2026-03-10'])])
    const user = userEvent.setup()
    await screen.findByRole('list', { name: 'Earned' })
    expect(screen.queryByRole('heading', { name: 'Blue chip' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^Show all/ }))
    expect(screen.getByRole('heading', { name: 'Blue chip' })).toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: 'Streaks' }))
    expect(screen.getByRole('heading', { name: 'Standing date' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Blue chip' })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Opening night' })).not.toBeInTheDocument()
  })

  it('celebrates a badge when you earn it', async () => {
    const state = show([harbor(['2026-03-10'])])
    await screen.findByRole('list', { name: 'Earned' })
    state.films = [harbor(['2026-03-20', '2026-03-10'])]
    await userEvent.setup().click(screen.getByRole('button', { name: 'Refetch' }))
    expect(await screen.findByText('New badge: Encore')).toBeInTheDocument()
  })
})

it('has a way back to the dashboard', async () => {
  mockApi({})
  renderRoutes([{ path: '/badges', element: <BadgesPage /> }], '/badges')
  expect(await screen.findByRole('link', { name: 'Dashboard' })).toHaveAttribute('href', '/')
})

import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ComingFilm } from '../api/comingSoon'
import { mockApi } from '../test/mockApi'
import { renderRoutes } from '../test/renderRoutes'
import { ComingSoonPage } from './ComingSoonPage'
import { ComingSoon } from './dashboard/ComingSoon'

const COMET = { tmdb_id: 201, title: 'Tin Comet', release_date: '2026-12-25', poster_url: null }
const ORCHARD = { tmdb_id: 202, title: 'Salt Orchard', release_date: '2027-01-08', poster_url: null }

function show(element: React.ReactElement, start: ComingFilm[] = []) {
  let wanted = start
  const all = [COMET, ORCHARD]
  const api = mockApi({
    'GET /api/v1/coming-soon': () => ({
      wanted, popular: all.filter((f) => !wanted.includes(f)), unavailable: null,
    }),
    'PUT /api/v1/coming-soon/:id': ({ params }) => {
      wanted = all.filter((f) => wanted.includes(f) || String(f.tmdb_id) === params.id)
      return { status: 204 }
    },
    'DELETE /api/v1/coming-soon/:id': ({ params }) => {
      wanted = wanted.filter((f) => String(f.tmdb_id) !== params.id)
      return { status: 204 }
    },
    'GET /api/v1/films/search': () => ({
      results: [{ tmdb_id: 202, title: 'Salt Orchard', year: 2027, poster_url: null }], unavailable: null,
    }),
    'GET /api/v1/break-even': () => [{ month: '2026-12', chain_name: 'Rialto', more_needed: 1, ongoing: true }],
  })
  renderRoutes([{ path: '/', element }], '/')
  return api
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 20))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('ComingSoonPage', () => {
  it('counts down to films as you add and remove them', async () => {
    show(<ComingSoonPage />)
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Want to see Tin Comet' }))
    expect(await screen.findByRole('heading', { name: 'Tin Comet in 5 days' })).toBeInTheDocument()
    expect(screen.getByText('See Tin Comet from Dec 25, and Rialto pays for itself this month.')).toBeInTheDocument()
    const mine = within(screen.getByRole('list', { name: 'Your list' }))
    expect(mine.getByText('In 5 days')).toBeInTheDocument()
    await user.click(mine.getByRole('button', { name: 'Want to see Tin Comet', pressed: true }))
    expect(await screen.findByRole('heading', { name: 'Coming soon' })).toBeInTheDocument()
  })

  it('adds a film you search for', async () => {
    const api = show(<ComingSoonPage />)
    const user = userEvent.setup()
    const field = await screen.findByLabelText('Add a film')
    await user.type(field, 'salt')
    await user.click(await screen.findByRole('option', { name: /Salt Orchard/ }))
    expect(field).toHaveValue('')
    expect(await screen.findByRole('list', { name: 'Your list' })).toBeInTheDocument()
    expect(api.calls).toContainEqual({ method: 'PUT', path: '/api/v1/coming-soon/202', body: undefined })
  })
})

describe('ComingSoon on the dashboard', () => {
  it('shows what is next on your list', async () => {
    show(<ComingSoon />, [COMET])
    expect(await screen.findByRole('heading', { name: 'Coming soon' })).toBeInTheDocument()
    expect(screen.getByText('In 5 days')).toBeInTheDocument()
    expect(await screen.findByText(/^See Tin Comet from Dec 25/)).toBeInTheDocument()
  })

  it('invites you to start one', async () => {
    show(<ComingSoon />)
    expect(await screen.findByRole('link', { name: 'Pick films' })).toHaveAttribute('href', '/coming-soon')
  })
})

import { screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mockApi } from '../test/mockApi'
import { renderRoutes } from '../test/renderRoutes'
import { TmdbSection } from './TmdbSection'

function show(status: string) {
  mockApi({ 'GET /api/v1/tmdb/status': () => ({ status }) })
  renderRoutes([{ path: '/settings', element: <TmdbSection /> }], '/settings')
}

afterEach(() => vi.unstubAllGlobals())

describe('Film posters in Settings', () => {
  it("shows TMDB's logo, even before there's a key", async () => {
    show('no_key')
    expect(await screen.findByRole('img', { name: 'TMDB' })).toBeInTheDocument()
  })

  it('says when TMDB is connected', async () => {
    show('ok')
    expect(await screen.findByText('Connected to TMDB.')).toBeInTheDocument()
    expect(screen.queryByText('TMDB_API_KEY', { exact: false })).not.toBeInTheDocument()
  })

  it('says how to add a key', async () => {
    show('no_key')
    expect(await screen.findByText('TMDB_API_KEY=your-key')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Get a free key from TMDB' })).toHaveAttribute(
      'href',
      'https://www.themoviedb.org/settings/api',
    )
  })

  it.each([
    ['bad_key', /didn't accept your key/],
    ['rate_limited', /asked the app to slow down/],
    ['unreachable', /Can't reach TMDB/],
  ])('explains %s', async (status, message) => {
    show(status)
    expect(await screen.findByText(message)).toBeInTheDocument()
  })
})

import { fireEvent, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Outlet } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mockApi } from '../../test/mockApi'
import { renderRoutes } from '../../test/renderRoutes'
import { InTheaters } from './InTheaters'
import { LogPopup } from '../log/LogPopup'

const HARBOR = {
  tmdb_id: 101, title: 'Night Harbor', release_date: '2026-10-02', poster_url: null, overview: 'A fog rolls in.',
}
const MOONS = { ...HARBOR, tmdb_id: 103, title: 'Paper Moons' }

function show({ films = [HARBOR, MOONS], needed = 2 } = {}) {
  const api = mockApi({
    'GET /api/v1/films/in-theaters': () => ({ films, unavailable: null }),
    'GET /api/v1/break-even': () => [{ month: '2026-10', chain_id: 1, more_needed: needed, ongoing: true }],
    'GET /api/v1/chains': () => [{ id: 1, name: 'Rialto', standard_ticket_price: 1300 }],
    'GET /api/v1/visits': () => [],
    'GET /api/v1/films/search': () => ({ results: [], unavailable: null }),
    'POST /api/v1/visits': ({ body }) => ({ status: 201, body: { id: 9, ...(body as object) } }),
  })
  const layout = <><Outlet /><LogPopup /></>
  const router = renderRoutes([{ element: layout, children: [{ path: '/', element: <InTheaters /> }] }], '/')
  return { api, router }
}

afterEach(() => vi.unstubAllGlobals())

describe('InTheaters', () => {
  it('shows what a film is about, and logs it once you have seen it', async () => {
    const { api, router } = show()
    const user = userEvent.setup()
    expect(await screen.findByRole('heading', { name: 'In theaters now: pick your next 2' })).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Night Harbor' }))
    expect(await screen.findByText('A fog rolls in.')).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'I saw this' }))
    expect(await screen.findByLabelText('Film')).toHaveValue('Night Harbor')
    await user.click(screen.getByRole('button', { name: 'Save visit' }))
    expect(await screen.findByText('Saved Night Harbor')).toBeInTheDocument()
    expect(api.calls.find((c) => c.method === 'POST')?.body).toMatchObject({ title: 'Night Harbor', tmdb_id: 101 })
    expect(router.state.location.search).toBe('')
  })

  it('moves along with arrows, which only show where there is more', async () => {
    show()
    const row = await screen.findByRole('list', { name: 'In theaters now' })
    const more = screen.getByRole('button', { name: 'In theaters now: more' })
    const back = screen.getByRole('button', { name: 'In theaters now: back' })
    expect(more).toBeDisabled() // everything fits
    // jsdom has no layout, so say how wide things are and move the row ourselves.
    Object.defineProperties(row, { clientWidth: { value: 500 }, scrollWidth: { value: 900 } })
    row.scrollBy = vi.fn(({ left }: ScrollToOptions) => {
      row.scrollLeft = Math.max(0, Math.min(400, row.scrollLeft + left!))
      fireEvent.scroll(row)
    }) as typeof row.scrollBy
    fireEvent(window, new Event('resize'))
    expect(back).toBeDisabled()
    const user = userEvent.setup()
    await user.click(more)
    expect(more).toBeDisabled()
    await user.click(back)
    expect(back).toBeDisabled()
    expect(more).toBeEnabled()
  })

  it('just lists them once the month has paid off', async () => {
    show({ needed: 0 })
    expect(await screen.findByRole('heading', { name: 'In theaters now' })).toBeInTheDocument()
  })
})

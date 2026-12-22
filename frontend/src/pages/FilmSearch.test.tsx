import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mockApi } from '../test/mockApi'
import { renderRoutes } from '../test/renderRoutes'
import { VisitFormPage } from './VisitFormPage'

const HARBOR = { tmdb_id: 101, title: 'Night Harbor', year: 2026, poster_url: '/api/v1/films/posters/101' }
const HARBOR_1984 = { tmdb_id: 102, title: 'Night Harbor', year: 1984, poster_url: null }
const MATCHED = {
  id: 7,
  date: '2026-03-10',
  chain_id: 1,
  title: 'night harbor',
  my_cost: 0,
  guest_count: 0,
  guest_cost: 0,
  payment_source: 'free',
  note: null,
  tmdb_id: 101,
  poster_url: '/api/v1/films/posters/101',
}

type Search = (q: string) => unknown

function filmsApi(search: Search = () => ({ results: [HARBOR, HARBOR_1984], unavailable: null })) {
  return mockApi({
    'GET /api/v1/chains': () => [{ id: 1, name: 'Regal', standard_ticket_price: 1500 }],
    'GET /api/v1/visits': () => [MATCHED],
    'GET /api/v1/visits/:id': () => MATCHED,
    'GET /api/v1/films/search': ({ query }) => search(query.get('q') ?? ''),
    'POST /api/v1/visits': ({ body }) => ({ status: 201, body: { id: 99, ...(body as object) } }),
    'PUT /api/v1/visits/:id': ({ body }) => ({ id: 7, ...(body as object) }),
  })
}

function renderAt(path: string) {
  return renderRoutes(
    [
      { path: '/visits/new', element: <VisitFormPage mode="new" /> },
      { path: '/visits/:id/edit', element: <VisitFormPage mode="edit" /> },
    ],
    path,
  )
}

const saved = (api: ReturnType<typeof mockApi>, method: string) =>
  api.calls.find((c) => c.method === method)?.body

/** The suggested films (the Chain menu has options too). */
const suggestions = async () =>
  within(await screen.findByRole('listbox', { name: 'Matching films' })).getAllByRole('option')

afterEach(() => vi.unstubAllGlobals())

describe('Searching for a film', () => {
  it('picks a film with the keyboard, without submitting the form', async () => {
    const api = filmsApi()
    renderAt('/visits/new')
    const user = userEvent.setup()
    const film = await screen.findByLabelText('Film')
    await user.type(film, 'night')
    const options = await suggestions()
    expect(options.map((o) => o.textContent)).toEqual(['Night Harbor2026', 'Night Harbor1984'])

    await user.keyboard('{ArrowDown}')
    expect(film).toHaveAttribute('aria-activedescendant', options[0].id)
    await user.keyboard('{Enter}')
    expect(film).toHaveValue('Night Harbor')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    expect(saved(api, 'POST')).toBeUndefined()

    await user.click(screen.getByRole('button', { name: 'Save visit' }))
    await screen.findByRole('heading', { name: 'Activity page' })
    expect(saved(api, 'POST')).toMatchObject({ title: 'Night Harbor', tmdb_id: 101 })
  })

  it('picks a film with the mouse', async () => {
    const api = filmsApi()
    renderAt('/visits/new')
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText('Film'), 'night')
    await user.click((await suggestions())[1])
    await user.click(screen.getByRole('button', { name: 'Save visit' }))
    await screen.findByRole('heading', { name: 'Activity page' })
    expect(saved(api, 'POST')).toMatchObject({ tmdb_id: 102 })
  })

  it('waits for two letters and a pause before searching', async () => {
    const searched: string[] = []
    filmsApi((q) => {
      searched.push(q)
      return { results: [HARBOR], unavailable: null }
    })
    renderAt('/visits/new')
    const user = userEvent.setup()
    const film = await screen.findByLabelText('Film')
    await user.type(film, 'n')
    await act(() => new Promise((done) => setTimeout(done, 400)))
    expect(searched).toEqual([])
    await user.type(film, 'ight')
    await suggestions()
    expect(searched).toEqual(['night'])
  })

  it('never shows results for an earlier search', async () => {
    let answerFirst: (() => void) | undefined
    filmsApi((q) =>
      q === 'ni'
        ? new Promise((done) => {
            answerFirst = () => done({ results: [HARBOR_1984], unavailable: null })
          })
        : { results: [HARBOR], unavailable: null },
    )
    renderAt('/visits/new')
    const user = userEvent.setup()
    const film = await screen.findByLabelText('Film')
    await user.type(film, 'ni')
    await waitFor(() => expect(answerFirst).toBeDefined())
    await user.type(film, 'ght')
    await screen.findByText('2026')
    await act(async () => answerFirst!())
    expect(screen.getByText('2026')).toBeInTheDocument()
    expect(screen.queryByText('1984')).not.toBeInTheDocument()
  })

  it('closes with Escape and keeps what you typed', async () => {
    const api = filmsApi()
    renderAt('/visits/new')
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText('Film'), 'night')
    await suggestions()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save visit' }))
    await screen.findByRole('heading', { name: 'Activity page' })
    expect(saved(api, 'POST')).toMatchObject({ title: 'night', tmdb_id: null })
  })

  it.each([
    ['no_key', 'Film search is off until you add a TMDB key in Settings.'],
    ['unreachable', "Can't search films right now."],
  ])('still saves a typed title when TMDB is unavailable (%s)', async (reason, message) => {
    const api = filmsApi(() => ({ results: [], unavailable: reason }))
    renderAt('/visits/new')
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText('Film'), 'Local Shorts Night')
    expect(await screen.findByText(new RegExp(message))).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save visit' }))
    await screen.findByRole('heading', { name: 'Activity page' })
    expect(saved(api, 'POST')).toMatchObject({ title: 'Local Shorts Night', tmdb_id: null })
  })
})

describe('A visit that already has its film', () => {
  it('keeps it when you change something else', async () => {
    const api = filmsApi()
    renderAt('/visits/7/edit')
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText('Note (optional)'), 'aisle seat')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await screen.findByRole('heading', { name: 'Activity page' })
    expect(saved(api, 'PUT')).toMatchObject({ title: 'night harbor', tmdb_id: 101 })
  })

  it('drops it when you change the title', async () => {
    const api = filmsApi(() => ({ results: [], unavailable: null }))
    renderAt('/visits/7/edit')
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText('Film'), ' two')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await screen.findByRole('heading', { name: 'Activity page' })
    expect(saved(api, 'PUT')).toMatchObject({ title: 'night harbor two', tmdb_id: null })
  })

  it('can be removed without changing the title', async () => {
    const api = filmsApi()
    renderAt('/visits/7/edit')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Remove film match' }))
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await screen.findByRole('heading', { name: 'Activity page' })
    expect(saved(api, 'PUT')).toMatchObject({ title: 'night harbor', tmdb_id: null })
  })

  it('does not search until you type', async () => {
    const api = filmsApi()
    renderAt('/visits/7/edit')
    const user = userEvent.setup()
    await user.click(await screen.findByLabelText('Film'))
    await act(() => new Promise((done) => setTimeout(done, 400)))
    expect(api.calls.some((c) => c.path.endsWith('/films/search'))).toBe(false)
    expect(within(document.body).queryByRole('listbox')).not.toBeInTheDocument()
  })
})

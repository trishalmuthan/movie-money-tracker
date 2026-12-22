import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mockApi } from '../../test/mockApi'
import { renderRoutes } from '../../test/renderRoutes'
import { MatchFilmsPage } from './MatchFilmsPage'

const HARBOR = { tmdb_id: 101, title: 'Night Harbor', year: 2026, poster_url: null }
const MOONS = { tmdb_id: 103, title: 'Paper Moons', year: 1999, poster_url: null }
const LANTERN = { tmdb_id: 104, title: 'The Lantern Road: Part One', year: 2025, poster_url: null }
const RUN = {
  linked: [{ title: 'night harbor', film: HARBOR, dates: ['2026-04-02', '2026-03-10'] }],
  groups: [
    { title: 'Paper Moons', visit_ids: [3], dates: ['2025-10-20'], suggestions: [MOONS] },
    { title: 'Lantern Rd', visit_ids: [4, 6], dates: ['2025-10-09', '2025-10-07'], suggestions: [] },
  ],
  unavailable: null as string | null,
}

function start({ run = RUN as unknown, unmatched = 5, onAnswer = () => ({ status: 204 }) as unknown } = {}) {
  const api = mockApi({
    'GET /api/v1/films/match': () => ({ unmatched, has_key: true }),
    'POST /api/v1/films/match': () => run,
    'PUT /api/v1/films/match': onAnswer,
    'GET /api/v1/films/search': () => ({ results: [LANTERN], unavailable: null }),
  })
  renderRoutes([{ path: '/films/match', element: <MatchFilmsPage /> }], '/films/match')
  return api
}

const answers = (api: ReturnType<typeof mockApi>) =>
  api.calls.filter((c) => c.method === 'PUT').map((c) => c.body)

afterEach(() => vi.unstubAllGlobals())

describe('Match films', () => {
  it('links the certain ones, then asks about one title at a time', async () => {
    const api = start()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Match 5 visits' }))

    expect(await screen.findByText('Matched 2 visits automatically')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Which film was “Paper Moons”?' })).toBeInTheDocument()
    expect(screen.getByText('2 titles left')).toBeInTheDocument()
    expect(screen.queryByText(/Lantern Rd/)).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Paper Moons, 1999' }))
    expect(
      await screen.findByRole('heading', { name: 'Which film was “Lantern Rd”?' }),
    ).toBeInTheDocument()
    expect(answers(api)).toEqual([{ visit_ids: [3], tmdb_id: 103 }])
  })

  it('searches again with a different spelling', async () => {
    const api = start({ run: { ...RUN, groups: [RUN.groups[1]] } })
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Match 5 visits' }))
    const box = await screen.findByLabelText('Search with a different title')
    expect(box).toHaveValue('Lantern Rd')
    await user.clear(box)
    await user.type(box, 'lantern road{Enter}')
    await user.click(await screen.findByRole('button', { name: 'The Lantern Road: Part One, 2025' }))
    expect(await screen.findByText(/All your visits are matched/)).toBeInTheDocument()
    expect(answers(api)).toEqual([{ visit_ids: [4, 6], tmdb_id: 104 }])
  })

  it('accepts "not on TMDB", or leaves a title for later', async () => {
    const api = start()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Match 5 visits' }))
    await user.click(await screen.findByRole('button', { name: 'Decide later' }))
    await user.click(await screen.findByRole('button', { name: 'Not on TMDB' }))
    expect(await screen.findByText(/1 title is still unmatched/)).toBeInTheDocument()
    expect(answers(api)).toEqual([{ visit_ids: [4, 6], tmdb_id: null }])
  })

  it('stays on a title whose answer could not be saved', async () => {
    start({ onAnswer: () => ({ status: 503, body: { detail: "Can't reach TMDB right now." } }) })
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Match 5 visits' }))
    await user.click(await screen.findByRole('button', { name: 'Paper Moons, 1999' }))
    expect(await screen.findByRole('alert')).toHaveTextContent("Can't reach TMDB right now.")
    expect(screen.getByRole('heading', { name: 'Which film was “Paper Moons”?' })).toBeInTheDocument()
  })

  it('says when TMDB stopped answering partway, and offers to carry on', async () => {
    start({ run: { ...RUN, groups: [], unavailable: 'unreachable' } })
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Match 5 visits' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('TMDB stopped answering')
    expect(screen.getByText('Matched 2 visits automatically')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
    expect(screen.queryByText(/All your visits are matched/)).not.toBeInTheDocument()
  })

  it('has nothing to do when every visit has a film', async () => {
    start({ unmatched: 0 })
    expect(await screen.findByText(/All your visits are matched/)).toBeInTheDocument()
    expect(within(document.body).queryByRole('button')).not.toBeInTheDocument()
  })
})

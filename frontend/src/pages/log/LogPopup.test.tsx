import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Link } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mockApi } from '../../test/mockApi'
import { renderLog } from '../../test/renderLog'
import { renderRoutes } from '../../test/renderRoutes'
import { LogPopup } from './LogPopup'

const VISIT = {
  id: 7, date: '2026-03-10', chain_id: 1, title: 'Night Harbor', my_cost: 0, guest_count: 0,
  guest_cost: 0, joined_count: 0, payment_source: 'free', note: 'first', tmdb_id: null, poster_url: null,
}

function logApi() {
  const visit = { ...VISIT }
  mockApi({
    'GET /api/v1/chains': () => [{ id: 1, name: 'Regal', standard_ticket_price: 1500 }],
    'GET /api/v1/visits': () => [visit],
    'GET /api/v1/visits/:id': () => ({ ...visit }),
    'GET /api/v1/gift-cards': () => [],
    'GET /api/v1/films/search': () => ({
      results: [{ tmdb_id: 1, title: 'Night Harbor', year: 2026, poster_url: null }],
      unavailable: null,
    }),
  })
  return visit
}

const closed = () => waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

afterEach(() => vi.unstubAllGlobals())

describe('The log pop-up', () => {
  it('stays shut until the URL asks for it', () => {
    logApi()
    renderLog('log=nonsense&edit=visit-x')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('starts on a visit, ready to type the film', async () => {
    logApi()
    renderLog('log=movie')
    const dialog = await screen.findByRole('dialog', { name: 'Log a visit' })
    expect(await within(dialog).findByLabelText('Film')).toHaveFocus()
    expect(within(dialog).getByRole('radio', { name: 'Visit' })).toBeChecked()
  })

  it('switches between a visit, a gift card and a refund', async () => {
    logApi()
    const router = renderLog('year=2025&log=movie')
    const user = userEvent.setup()
    const types = within(await screen.findByRole('group', { name: 'What to log' }))
    await user.click(types.getByRole('radio', { name: 'Gift card' }))
    expect(await screen.findByRole('dialog', { name: 'Add a gift card' })).toBeInTheDocument()
    expect(await screen.findByLabelText('Card value')).toBeInTheDocument()
    await user.click(types.getByRole('radio', { name: 'Refund' }))
    expect(await screen.findByRole('dialog', { name: 'Add a refund' })).toBeInTheDocument()
    expect(router.state.location.search).toBe('?year=2025&log=refund')
  })

  it('closes with Cancel, leaving the rest of the URL alone', async () => {
    logApi()
    const router = renderLog('year=2025&log=movie')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Cancel' }))
    await closed()
    expect(router.state.location.search).toBe('?year=2025')
  })

  it('keeps what you typed when you click outside it', async () => {
    logApi()
    renderLog('log=movie')
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText('Film'), 'x')
    await new Promise((done) => setTimeout(done, 20)) // the outside-click listener starts a tick late
    fireEvent.pointerDown(document.body)
    fireEvent.click(document.body)
    expect(screen.getByLabelText('Film')).toHaveValue('x')
  })

  it('uses Escape for the film suggestions first, then for itself', async () => {
    logApi()
    renderLog('log=movie')
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText('Film'), 'night')
    await screen.findByRole('listbox', { name: 'Matching films' })
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Film')).toHaveValue('night')
    await user.keyboard('{Escape}')
    await closed()
  })

  it('edits without offering other types', async () => {
    logApi()
    renderLog('edit=visit-7')
    expect(await screen.findByRole('dialog', { name: 'Edit visit' })).toBeInTheDocument()
    expect(await screen.findByDisplayValue('Night Harbor')).toBeInTheDocument()
    expect(screen.queryByRole('radio', { name: 'Visit' })).not.toBeInTheDocument()
  })

  it('never reopens an entry with old details', async () => {
    const visit = logApi()
    renderRoutes(
      [{ path: '/', element: <><Link to="?edit=visit-7">Open</Link><LogPopup /></> }],
      '/?edit=visit-7',
    )
    const user = userEvent.setup()
    await screen.findByDisplayValue('first')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    await closed()
    visit.note = 'second' // changed elsewhere in the app
    await user.click(screen.getByRole('link', { name: 'Open' }))
    expect(await screen.findByDisplayValue('second')).toBeInTheDocument()
  })
})

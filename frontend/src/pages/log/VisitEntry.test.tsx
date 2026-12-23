import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mockApi } from '../../test/mockApi'
import { closedAfterSaving, renderLog } from '../../test/renderLog'

const CHAINS = [
  { id: 1, name: 'Cinemark', standard_ticket_price: 1400 },
  { id: 2, name: 'Regal', standard_ticket_price: 1500 },
]
const PHM = {
  id: 7,
  date: '2026-02-15',
  chain_id: 2,
  title: 'Project Hail Mary',
  my_cost: 650,
  guest_count: 3,
  guest_cost: 1950,
  joined_count: 0,
  payment_source: 'gift_card',
  note: null, buddies: [],
  tmdb_id: null,
  poster_url: null,
}
// Your latest visit.
const SOLO = {
  ...PHM, id: 8, date: '2026-03-01', title: 'Night Harbor', my_cost: 0, guest_count: 0, guest_cost: 0,
  payment_source: 'free', tmdb_id: 101, poster_url: '/api/v1/films/posters/101',
}

function visitsApi({
  chains = CHAINS,
  visits = [SOLO, PHM],
  onPost = (body: unknown): unknown => ({ status: 201, body: { id: 99, ...(body as object) } }),
} = {}) {
  return mockApi({
    'GET /api/v1/chains': () => chains,
    'GET /api/v1/visits': () => visits,
    'GET /api/v1/visits/:id': ({ params }) =>
      visits.find((v) => v.id === Number(params.id)) ?? { status: 404, body: { detail: 'nope' } },
    'GET /api/v1/films/search': () => ({ results: [], unavailable: null }),
    'POST /api/v1/visits': ({ body }) => onPost(body),
    'PUT /api/v1/visits/:id': ({ params, body }) => ({ id: Number(params.id), ...(body as object) }),
  })
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 9, 15, 23, 30)) // 11:30 pm local on Oct 15
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('Log a visit', () => {
  it('starts with sensible defaults', async () => {
    visitsApi()
    renderLog('log=movie')
    expect(await screen.findByLabelText('Date')).toHaveValue('2026-10-15')
    // Defaults to the chain of your most recent visit.
    expect(await screen.findByLabelText('Chain')).toHaveValue('2')
    expect(screen.getByLabelText('My ticket')).toHaveValue('0.00')
    expect(screen.getByLabelText('Guests I paid for')).toHaveValue(0)
    expect(screen.getByRole('radio', { name: 'Free' })).toBeChecked()
  })

  it('starts blank whatever your last visit was, apart from the chain', async () => {
    visitsApi({ visits: [PHM] })
    renderLog('log=movie&again=7')
    expect(await screen.findByLabelText('Film')).toHaveValue('Project Hail Mary')
    expect(screen.getByLabelText('Chain')).toHaveValue('2')
    expect(screen.getByLabelText('My ticket')).toHaveValue('0.00')
    expect(screen.getByLabelText('Guests I paid for')).toHaveValue(0)
    expect(screen.getByLabelText('Guest tickets')).toHaveValue('0.00')
    expect(screen.getByRole('radio', { name: 'Free' })).toBeChecked()
    expect(screen.queryByText(/Filled in from/)).not.toBeInTheDocument()
  })

  it('logs another visit to a film, starting from its details', async () => {
    const api = visitsApi()
    const router = renderLog('log=movie&again=8')
    const user = userEvent.setup()
    expect(await screen.findByLabelText('Film')).toHaveValue('Night Harbor')
    await user.click(screen.getByRole('button', { name: 'Save visit' }))
    await closedAfterSaving('Saved Night Harbor')
    expect(router.state.location.search).toBe('')
    expect(api.calls.find((c) => c.method === 'POST')?.body).toMatchObject({
      date: '2026-10-15', title: 'Night Harbor', tmdb_id: 101, payment_source: 'free',
    })
  })

  it('saves a free visit and closes', async () => {
    const api = visitsApi()
    const router = renderLog('log=movie')
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText('Film'), 'Send Help')
    await user.click(screen.getByRole('button', { name: 'Save visit' }))

    await closedAfterSaving('Saved Send Help')
    expect(router.state.location.search).toBe('')
    expect(api.calls.find((c) => c.method === 'POST')?.body).toEqual({
      date: '2026-10-15',
      chain_id: 2,
      title: 'Send Help',
      my_cost: 0,
      guest_count: 0,
      guest_cost: 0,
      joined_count: 0,
      payment_source: 'free',
      note: null, buddies: [],
      tmdb_id: null,
    })
  })

  it('switches from free to bank once there is a cost', async () => {
    visitsApi()
    renderLog('log=movie')
    const user = userEvent.setup()
    const myCost = await screen.findByLabelText('My ticket')
    await user.clear(myCost)
    await user.type(myCost, '0.50')
    expect(screen.getByRole('radio', { name: 'Bank' })).toBeChecked()
    await user.clear(myCost)
    await user.type(myCost, '0')
    expect(screen.getByRole('radio', { name: 'Free' })).toBeChecked()
  })

  it('keeps a payment source you picked yourself', async () => {
    visitsApi()
    renderLog('log=movie')
    const user = userEvent.setup()
    const paidWith = within(await screen.findByRole('group', { name: 'Paid with' }))
    await user.click(paidWith.getByRole('radio', { name: 'Gift card' }))
    const myCost = screen.getByLabelText('My ticket')
    await user.clear(myCost)
    await user.type(myCost, '5')
    expect(paidWith.getByRole('radio', { name: 'Gift card' })).toBeChecked()
  })

  it('records guests and what they cost', async () => {
    const api = visitsApi()
    renderLog('log=movie')
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText('Film'), 'Project Hail Mary')
    await user.clear(screen.getByLabelText('My ticket'))
    await user.type(screen.getByLabelText('My ticket'), '6.50')
    await user.clear(screen.getByLabelText('Guests I paid for'))
    await user.type(screen.getByLabelText('Guests I paid for'), '3')
    await user.clear(screen.getByLabelText('Guest tickets'))
    await user.type(screen.getByLabelText('Guest tickets'), '19.50')
    await user.click(screen.getByRole('button', { name: 'Save visit' }))

    await closedAfterSaving('Saved Project Hail Mary')
    expect(api.calls.find((c) => c.method === 'POST')?.body).toMatchObject({
      my_cost: 650,
      guest_count: 3,
      guest_cost: 1950,
      payment_source: 'bank',
    })
  })

  it('records people who paid their own way, and stays free', async () => {
    const api = visitsApi()
    renderLog('log=movie')
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText('Film'), 'Night Harbor')
    await user.clear(screen.getByLabelText('Paid their own way'))
    await user.type(screen.getByLabelText('Paid their own way'), '2')
    await user.click(screen.getByRole('button', { name: 'Save visit' }))
    await closedAfterSaving('Saved Night Harbor')
    expect(api.calls.find((c) => c.method === 'POST')?.body).toMatchObject({
      guest_count: 0, guest_cost: 0, joined_count: 2, payment_source: 'free',
    })
  })

  it('asks for guests when there is a guest cost', async () => {
    const api = visitsApi()
    renderLog('log=movie')
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText('Film'), 'Odyssey')
    await user.clear(screen.getByLabelText('Guest tickets'))
    await user.type(screen.getByLabelText('Guest tickets'), '13')
    await user.click(screen.getByRole('button', { name: 'Save visit' }))

    expect(await screen.findByText('Enter how many guests')).toBeInTheDocument()
    expect(screen.getByLabelText('Guests I paid for')).toHaveAttribute('aria-invalid', 'true')
    expect(api.calls.some((c) => c.method === 'POST')).toBe(false)
  })

  it('rejects dollar text it cannot read and a missing film', async () => {
    const api = visitsApi()
    renderLog('log=movie')
    const user = userEvent.setup()
    const myCost = await screen.findByLabelText('My ticket')
    await user.clear(myCost)
    await user.type(myCost, '1.234')
    await user.click(screen.getByRole('button', { name: 'Save visit' }))

    expect(await screen.findByText('Enter an amount like 6.50')).toBeInTheDocument()
    expect(screen.getByText('Enter the film')).toBeInTheDocument()
    expect(api.calls.some((c) => c.method === 'POST')).toBe(false)
  })

  it('shows a server-side date error on the date field', async () => {
    visitsApi({
      onPost: () => ({
        status: 422,
        body: {
          detail: [
            { type: 'value_error', loc: ['body', 'date'], msg: 'Date cannot be in the future' },
          ],
        },
      }),
    })
    renderLog('log=movie')
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText('Film'), 'Send Help')
    await user.click(screen.getByRole('button', { name: 'Save visit' }))

    expect(await screen.findByText('Date cannot be in the future')).toBeInTheDocument()
    expect(screen.getByLabelText('Date')).toHaveAttribute('aria-invalid', 'true')
  })

  it('edits an existing visit', async () => {
    const api = visitsApi()
    renderLog('edit=visit-7')
    const user = userEvent.setup()
    const film = await screen.findByDisplayValue('Project Hail Mary')
    expect(screen.getByLabelText('Date')).toHaveValue('2026-02-15')
    expect(screen.getByLabelText('Guest tickets')).toHaveValue('19.50')
    expect(screen.getByRole('radio', { name: 'Gift card' })).toBeChecked()

    await user.type(film, ' (IMAX)')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    await closedAfterSaving('Saved Project Hail Mary (IMAX)')
    expect(api.calls.find((c) => c.method === 'PUT')).toMatchObject({
      path: '/api/v1/visits/7',
      body: { title: 'Project Hail Mary (IMAX)', my_cost: 650, guest_cost: 1950 },
    })
  })

  it('points you to Settings when there are no chains yet', async () => {
    visitsApi({ chains: [], visits: [] })
    renderLog('log=movie')
    expect(await screen.findByRole('link', { name: 'Add a chain in Settings' })).toHaveAttribute(
      'href',
      '/settings',
    )
    expect(screen.queryByRole('button', { name: 'Save visit' })).not.toBeInTheDocument()
  })

  it('says so when the visit to edit does not exist', async () => {
    visitsApi()
    renderLog('edit=visit-404')
    expect(await screen.findByRole('alert')).toHaveTextContent("This visit doesn't exist")
  })
})

describe('Who came', () => {
  it('counts someone you name as paying their own way, until you say you paid', async () => {
    const api = visitsApi()
    renderLog('log=movie')
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText('Film'), 'Harbor')
    await user.type(screen.getByLabelText('Add a name'), 'Sam{Enter}')
    expect(screen.getByLabelText('Paid their own way')).toHaveValue(1)
    await user.clear(screen.getByLabelText('Guests I paid for'))
    await user.type(screen.getByLabelText('Guests I paid for'), '1')
    expect(screen.getByLabelText('Paid their own way')).toHaveValue(0)
    await user.click(screen.getByRole('button', { name: 'Save visit' }))
    await closedAfterSaving('Saved Harbor')
    expect(api.calls.find((c) => c.method === 'POST')?.body).toMatchObject({
      buddies: ['Sam'], guest_count: 1, joined_count: 0,
    })
  })

  it('asks you to count everyone you named', async () => {
    visitsApi()
    renderLog('log=movie')
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText('Film'), 'Harbor')
    await user.type(screen.getByLabelText('Add a name'), 'Sam{Enter}Alex{Enter}')
    await user.clear(screen.getByLabelText('Paid their own way'))
    await user.type(screen.getByLabelText('Paid their own way'), '1')
    await user.click(screen.getByRole('button', { name: 'Save visit' }))
    expect(screen.getByText('You named 2 people, so count them all')).toBeInTheDocument()
  })
})

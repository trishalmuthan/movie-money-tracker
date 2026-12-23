import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { BackupStatus } from '../../api/backup'
import { todayIso } from '../../lib/dates'
import { mockApi } from '../../test/mockApi'
import { renderRoutes } from '../../test/renderRoutes'
import { BackupSection } from './BackupSection'

const HOME = 'C:\\app\\data\\backups'
const ONEDRIVE = 'C:\\Users\\me\\OneDrive\\Movie Money backups'

function show(initial: Partial<BackupStatus> = {}) {
  let status: BackupStatus = {
    folder: HOME, suggested_folder: null, last: '2026-02-15', copies: 3, keeps: 30, problem: null, ...initial,
  }
  const api = mockApi({
    'GET /api/v1/backup': () => ({ body: status }),
    'POST /api/v1/backup': () => ({ body: (status = { ...status, last: todayIso(), copies: 4 }) }),
    'PUT /api/v1/backup': ({ body }) => {
      const { folder } = body as { folder: string }
      if (folder === 'Z:\\') {
        return { status: 422, body: { detail: [{ loc: ['body', 'folder'], msg: "That folder can't be used." }] } }
      }
      return { body: (status = { ...status, folder, suggested_folder: null, copies: 1 }) }
    },
  })
  renderRoutes([{ path: '/', element: <BackupSection /> }], '/')
  return api
}

afterEach(() => vi.unstubAllGlobals())

describe('Settings → backups', () => {
  it('says when the last copy was and where copies are', async () => {
    show()
    expect(await screen.findByText('Backed up Feb 15, 2026')).toBeInTheDocument()
    expect(screen.getByText('3 daily backups in data › backups')).toHaveAttribute('title', HOME)
    expect(screen.getByRole('link', { name: 'Download as spreadsheets' })).toHaveAttribute('href', '/api/v1/export')
  })

  it('backs up now', async () => {
    show()
    await userEvent.click(await screen.findByRole('button', { name: 'Back up now' }))
    expect(await screen.findByText('Backed up today')).toBeInTheDocument()
  })

  it('shows why the last backup failed', async () => {
    show({ problem: "The app isn't allowed to save in that folder." })
    expect(await screen.findByRole('alert')).toHaveTextContent("isn't allowed to save")
  })

  it('offers OneDrive, and only uses it when asked', async () => {
    const api = show({ suggested_folder: ONEDRIVE })
    const use = await screen.findByRole('button', { name: 'Use OneDrive' })
    expect(api.calls.some((c) => c.method === 'PUT')).toBe(false)
    await userEvent.click(use)
    expect(await screen.findByTitle(ONEDRIVE)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Use OneDrive' })).not.toBeInTheDocument()
  })

  it('keeps the form open with the reason when a folder is refused', async () => {
    show()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Change folder' }))
    const field = screen.getByLabelText('Backup folder')
    await user.clear(field)
    await user.type(field, 'Z:\\')
    await user.click(screen.getByRole('button', { name: 'Use this folder' }))
    expect(await screen.findByText("That folder can't be used.")).toBeInTheDocument()
    await user.clear(field)
    await user.type(field, 'D:\\Backups')
    await user.click(screen.getByRole('button', { name: 'Use this folder' }))
    expect(await screen.findByTitle('D:\\Backups')).toBeInTheDocument()
  })
})

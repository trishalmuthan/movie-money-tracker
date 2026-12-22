import { screen, waitFor } from '@testing-library/react'
import { expect } from 'vitest'
import { LogPopup } from '../pages/log/LogPopup'
import { renderRoutes } from './renderRoutes'

/** Open the log pop-up over a stand-in page, from the query that names it: "log=movie", "edit=visit-7". */
export function renderLog(query: string) {
  return renderRoutes(
    [
      {
        path: '/',
        element: (
          <>
            <h1>Page underneath</h1>
            <LogPopup />
          </>
        ),
      },
    ],
    `/?${query}`,
  )
}

/** Wait for the pop-up to say it saved, and close. */
export async function closedAfterSaving(message: string) {
  expect(await screen.findByText(message)).toBeInTheDocument()
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
}

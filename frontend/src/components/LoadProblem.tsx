import { Link } from 'react-router'
import { ApiError, errorMessage } from '../api/errors'
import { ErrorText } from './ErrorText'
import { Page } from './Page'

/** Why something can't be loaded: missing (404) or unreachable. */
export function LoadMessage({ what, error }: { what: string; error: unknown }) {
  const missing = error instanceof ApiError && error.status === 404
  return (
    <ErrorText>
      {missing ? `This ${what} doesn't exist. It may have been deleted.` : errorMessage(error)}
    </ErrorText>
  )
}

/** What a form shows when there are no chains to pick from yet. */
export function NeedsChainMessage({ what }: { what: string }) {
  return (
    <>
      <p className="mb-4 text-dim">{what} belong to a theater chain, and there aren't any yet.</p>
      <Link to="/settings" className="text-brass underline underline-offset-4">
        Add a chain in Settings
      </Link>
    </>
  )
}

/** A whole page that couldn't load. */
export function LoadProblem({ title, what, error }: { title: string; what: string; error: unknown }) {
  return (
    <Page title={title}>
      <LoadMessage what={what} error={error} />
      <Link to="/" className="mt-4 inline-block text-brass underline underline-offset-4">
        Go to the dashboard
      </Link>
    </Page>
  )
}

/** A whole page that needs a chain first. */
export function NeedsChain({ title, what }: { title: string; what: string }) {
  return (
    <Page title={title}>
      <NeedsChainMessage what={what} />
    </Page>
  )
}

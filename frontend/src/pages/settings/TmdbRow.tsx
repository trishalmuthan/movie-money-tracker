import tmdbLogo from '../../assets/tmdb.svg'
import { Link } from 'react-router'
import { useTmdbStatus, useUnmatched, type TmdbStatus } from '../../api/films'
import { plural } from '../../lib/plural'

const PROBLEMS: Record<Exclude<TmdbStatus, 'ok' | 'no_key'>, string> = {
  bad_key: "TMDB didn't accept your key. Check TMDB_API_KEY in the .env file, then restart the app.",
  rate_limited: 'TMDB asked the app to slow down. Try again in a minute.',
  unreachable: "Can't reach TMDB right now. Everything else in the app still works.",
}

/** Settings' view of the film data source: whether it works, and how to turn it on. */
export function TmdbRow() {
  const status = useTmdbStatus()
  const { data: match } = useUnmatched()
  const state = status.data?.status
  return (
    <div className="py-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <div>
          <h3>Film posters and search</h3>
          {status.isPending ? (
            <p className="text-sm text-dim">Checking…</p>
          ) : status.isError ? (
            <p className="text-sm text-dim">Can't check TMDB right now.</p>
          ) : state === 'ok' ? (
            <p className="text-sm text-dim">Connected to TMDB</p>
          ) : (
            state && state !== 'no_key' && <p className="text-sm text-warn">{PROBLEMS[state]}</p>
          )}
        </div>
        <img src={tmdbLogo} alt="TMDB" className="h-5" />
      </div>
      {state === 'no_key' && <AddKey />}
      {state === 'ok' && match && match.unmatched > 0 && (
        <Link to="/films/match" className="mt-2 inline-block text-link text-sm">
          Match {plural(match.unmatched, 'visit')} to films
        </Link>
      )}
    </div>
  )
}

function AddKey() {
  return (
    <div className="mt-2 text-sm">
      <p>To turn posters on, add your own key:</p>
      <ol className="mt-2 list-decimal space-y-2 pl-5">
        <li>
          <a
            href="https://www.themoviedb.org/settings/api"
            target="_blank"
            rel="noreferrer"
            className="text-link"
          >
            Get a free key from TMDB
          </a>
        </li>
        <li>
          Add this line to the <code>.env</code> file in the app's folder:{' '}
          <code className="rounded bg-house-raised px-1.5 py-0.5">TMDB_API_KEY=your-key</code>
        </li>
        <li>Restart the app.</li>
      </ol>
    </div>
  )
}

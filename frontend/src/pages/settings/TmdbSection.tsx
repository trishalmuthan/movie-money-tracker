import tmdbLogo from '../../assets/tmdb.svg'
import { Link } from 'react-router'
import { useTmdbStatus, useUnmatched, type TmdbStatus } from '../../api/films'

const PROBLEMS: Record<Exclude<TmdbStatus, 'ok' | 'no_key'>, string> = {
  bad_key: "TMDB didn't accept your key. Check TMDB_API_KEY in the .env file, then restart the app.",
  rate_limited: 'TMDB asked the app to slow down. Try again in a minute.',
  unreachable: "Can't reach TMDB right now. Everything else in the app still works.",
}

/** Settings' view of the film data source: whether it works, and how to turn it on. */
export function TmdbSection() {
  const status = useTmdbStatus()
  return (
    <section aria-labelledby="tmdb-heading" className="max-w-2xl">
      <h2 id="tmdb-heading" className="font-display text-3xl font-bold">
        Film posters
      </h2>
      <p className="mt-2 text-dim">
        Posters and film search come from TMDB, a free film database.
      </p>
      <img src={tmdbLogo} alt="TMDB" className="mt-4 h-8" />
      <div className="mt-4">
        {status.isPending ? (
          <p className="text-dim">Checking TMDB…</p>
        ) : status.isError ? (
          <p>Can't check TMDB right now.</p>
        ) : status.data.status === 'ok' ? (
          <Connected />
        ) : status.data.status === 'no_key' ? (
          <AddKey />
        ) : (
          <p className="text-warn">{PROBLEMS[status.data.status]}</p>
        )}
      </div>
    </section>
  )
}

function Connected() {
  const { data } = useUnmatched()
  return (
    <>
      <p>Connected to TMDB.</p>
      {data && data.unmatched > 0 && (
        <Link
          to="/films/match"
          className="mt-3 inline-block text-brass underline underline-offset-4"
        >
          Match {data.unmatched} visit{data.unmatched === 1 ? '' : 's'} to films
        </Link>
      )}
    </>
  )
}

function AddKey() {
  return (
    <>
      <p>To turn posters on, add your own key:</p>
      <ol className="mt-3 list-decimal space-y-2 pl-5">
        <li>
          <a
            href="https://www.themoviedb.org/settings/api"
            target="_blank"
            rel="noreferrer"
            className="text-brass underline underline-offset-4"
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
    </>
  )
}

import { Link } from 'react-router'
import { useBreakEven } from '../../api/breakEven'
import { useComingSoon } from '../../api/comingSoon'
import { secondaryButton } from '../../components/buttons'
import { Poster } from '../../components/Poster'
import { countdown, payoffPlan } from '../../lib/coming'
import { todayIso } from '../../lib/dates'

const SHOWN = 4

/** The next films on your list, and which would pay off the month. */
export function ComingSoon() {
  const { data } = useComingSoon()
  const plans = useBreakEven()
  if (!data || (data.wanted.length === 0 && data.popular.length === 0)) return null
  const today = todayIso()
  const empty = data.wanted.length === 0
  return (
    <section aria-labelledby="coming-soon" className="mt-4 rounded-lg bg-house-raised/80 p-5">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div>
          <h2 id="coming-soon" className="font-display text-2xl leading-tight font-bold">
            {empty ? 'What are you looking forward to?' : 'Coming soon'}
          </h2>
          <p className="mt-1 text-sm text-dim">
            {empty
              ? 'Save films you want to see in a theater, and count down to them.'
              : payoffPlan(data.wanted, plans.data ?? [], today)}
          </p>
        </div>
        <Link to="/coming-soon" className={secondaryButton}>
          {empty ? 'Pick films' : 'See your list'}
        </Link>
      </div>
      {!empty && (
        <ul aria-label="Next on your list" className="mt-4 grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
          {data.wanted.slice(0, SHOWN).map((film) => (
            <li key={film.tmdb_id} className="flex items-center gap-3">
              <Poster url={film.poster_url} className="w-12" />
              <div className="min-w-0">
                <p className="font-display leading-tight font-bold text-brass">
                  {countdown(film.release_date, today)}
                </p>
                <p className="leading-tight">{film.title}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

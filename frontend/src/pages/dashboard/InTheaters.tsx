import { Link, useSearchParams } from 'react-router'
import { useBreakEven } from '../../api/breakEven'
import { useInTheaters, type Showing } from '../../api/films'
import { primaryButton } from '../../components/buttons'
import { SidePanel } from '../../components/Overlay'
import { Poster } from '../../components/Poster'
import { longDate } from '../../lib/dates'
import { useLogLinks } from '../../lib/logLinks'
import { withParams } from '../../lib/params'

/** Films you could see next, beside how many more the subscription needs. */
export function InTheaters() {
  const [params, setParams] = useSearchParams()
  const { data } = useInTheaters()
  const plans = useBreakEven()
  if (!data || data.films.length === 0) return null
  const needed = Math.max(
    0,
    ...(plans.data ?? []).filter((month) => month.ongoing).map((month) => month.more_needed),
  )
  const open = data.films.find((film) => String(film.tmdb_id) === params.get('showing'))
  return (
    <section aria-labelledby="in-theaters" className="mt-8">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6">
        <h2 id="in-theaters" className="font-display text-2xl leading-tight font-bold">
          {needed > 0 ? `In theaters now: pick your next ${needed === 1 ? 'one' : needed}` : 'In theaters now'}
        </h2>
        <p className="text-sm text-dim">You haven't seen these. Check your theater for times.</p>
      </div>
      {/* A row that scrolls cuts off whatever leaves it, so its padding leaves room for the glow. */}
      <ul
        aria-label="In theaters now"
        className="-mx-4 -mt-5 -mb-4 flex snap-x scroll-px-4 gap-2.5 overflow-x-auto px-4 pt-8 pb-7 [scrollbar-color:var(--color-line)_transparent] [scrollbar-width:thin] md:-mx-7 md:scroll-px-7 md:px-7"
      >
        {data.films.map((film, i) => (
          <li key={film.tmdb_id} className="relative w-26 shrink-0 snap-start hover:z-1 md:w-32">
            <Link
              to={withParams(params, { showing: film.tmdb_id })}
              preventScrollReset
              aria-label={film.title}
              title={film.title}
              style={{ animationDelay: `${Math.min(i, 10) * 45}ms` }}
              className="block animate-drop rounded-sm hover:scale-105 hover:shadow-glow hover:brightness-110"
            >
              <Poster url={film.poster_url} title={film.title} className="w-full" />
            </Link>
          </li>
        ))}
      </ul>
      {open && (
        <SidePanel
          title={open.title}
          hideTitle
          onClosed={() =>
            setParams((current) => withParams(current, { showing: null }), {
              replace: true,
              preventScrollReset: true,
            })
          }
        >
          {() => <About film={open} />}
        </SidePanel>
      )}
    </section>
  )
}

function About({ film }: { film: Showing }) {
  const links = useLogLinks()
  return (
    <div className="p-6">
      <Poster
        url={film.poster_url}
        title={film.title}
        className="w-48 animate-drop shadow-xl shadow-black/50"
      />
      <p aria-hidden className="mt-5 font-display text-4xl leading-none font-bold text-balance">
        {film.title}
      </p>
      {film.release_date && <p className="mt-1.5 text-dim">Released {longDate(film.release_date)}</p>}
      <p className="mt-4">{film.overview || 'TMDB has no description yet.'}</p>
      <Link
        to={links.pick(film.tmdb_id)}
        replace
        preventScrollReset
        className={`mt-6 inline-block ${primaryButton}`}
      >
        I saw this
      </Link>
    </div>
  )
}

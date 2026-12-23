import { useRef, useState, type PointerEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { errorMessage } from '../../api/errors'
import { useFilms, useUnmatched, type FilmSeen } from '../../api/films'
import { inputLook } from '../../components/buttons'
import { ErrorText } from '../../components/ErrorText'
import { SearchIcon } from '../../components/icons'
import { Page } from '../../components/Page'
import { Poster } from '../../components/Poster'
import { RadioGroup } from '../../components/RadioGroup'
import { useLogLinks } from '../../lib/logLinks'
import { formatCents } from '../../lib/money'
import { withParams } from '../../lib/params'
import { plural } from '../../lib/plural'
import { useGlide } from '../../lib/useGlide'
import { Buddies } from './Buddies'
import { FactsStrip } from './FactsStrip'
import { VisitCalendar } from './VisitCalendar'
import { People } from './People'
import { TheaterStats } from './TheaterStats'
import { Tickets } from './Tickets'

type Sort = 'recent' | 'cost' | 'guests' | 'title'

const SORTS: { value: Sort; label: string; compare: (a: FilmSeen, b: FilmSeen) => number }[] = [
  { value: 'recent', label: 'Recent', compare: (a, b) => b.last_seen.localeCompare(a.last_seen) },
  { value: 'cost', label: 'Cost you most', compare: (a, b) => b.my_cost - a.my_cost },
  { value: 'guests', label: 'Most guests', compare: (a, b) => b.guests - a.guests },
  { value: 'title', label: 'A to Z', compare: (a, b) => a.title.localeCompare(b.title) },
]

const TITLE = 'Visits'

const VIEWS = [
  { value: 'wall', label: 'Posters', View: Wall },
  { value: 'calendar', label: 'Calendar', View: VisitCalendar },
  { value: 'tickets', label: 'Tickets', View: Tickets },
  { value: 'stats', label: 'Stats', View: TheaterStats },
  { value: 'people', label: 'People', View: People },
  { value: 'buddies', label: 'Buddies', View: Buddies },
]

/** Your visits, in a few ways. Posters group them by film; pick one for its visits. */
export function VisitsPage() {
  const [params, setParams] = useSearchParams()
  const films = useFilms()
  const links = useLogLinks()
  if (films.isPending) return <Page title={TITLE} intro="Loading…" />
  if (films.isError) {
    return (
      <Page title={TITLE}>
        <ErrorText>{errorMessage(films.error)}</ErrorText>
      </Page>
    )
  }
  if (films.data.length === 0) {
    return (
      <Page title={TITLE}>
        <p>
          Your trips to the theater will show up here.{' '}
          <Link to={links.log('movie')} className="text-link">
            Log a visit
          </Link>
        </p>
      </Page>
    )
  }
  const { value: view, View } = VIEWS.find((v) => v.value === params.get('view')) ?? VIEWS[0]
  return (
    <>
      <div className="mb-7">
        <RadioGroup
          label="View as"
          hideLabel
          value={view}
          options={VIEWS}
          onChange={(value) =>
            setParams((current) =>
              withParams(current, {
                view: value === 'wall' ? null : value,
                year: null,
                sort: null,
                role: null,
              }),
            )
          }
        />
      </div>
      <div key={view} className="animate-view">
        <View films={films.data} />
      </div>
    </>
  )
}

function Wall({ films }: { films: FilmSeen[] }) {
  const [params, setParams] = useSearchParams()
  const [search, setSearch] = useState('')
  const list = useRef<HTMLUListElement>(null)

  const sort = SORTS.find((s) => s.value === params.get('sort')) ?? SORTS[0]
  const wanted = search.trim().toLowerCase()
  const genre = params.get('genre')
  const shown = films
    .filter((film) => film.title.toLowerCase().includes(wanted))
    .filter((film) => genre === null || film.genres.includes(genre))
    .toSorted(sort.compare)
  useGlide(list, shown.map(keyOf).join())

  return (
    <section>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <h1 className="mr-auto font-display text-4xl leading-none font-bold md:text-[2.75rem]">
          {plural(films.reduce((total, film) => total + film.visits, 0), 'theater visit')}
        </h1>
        <div className="group relative w-full sm:w-56">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-dim transition-[color,scale] duration-200 group-focus-within:scale-110 group-focus-within:text-brass group-hover:text-brass" />
          <input
            type="search"
            aria-label="Find a film"
            placeholder="Find a film"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={`w-full pl-9 ${inputLook}`}
          />
        </div>
        <RadioGroup
          label="Sort by"
          hideLabel
          value={sort.value}
          options={SORTS}
          onChange={(value) => setParams((current) => withParams(current, { sort: value }))}
        />
      </div>
      <MatchPrompt />
      <FactsStrip
        films={films}
        genre={genre}
        onGenre={(value) => setParams((current) => withParams(current, { genre: value }))}
      />
      {shown.length === 0 && (
        <p>
          No {genre && `${genre} `}films match{wanted ? ` “${search.trim()}”` : ''}.
        </p>
      )}
      <ul
        ref={list}
        aria-label="Films"
        className="relative grid grid-cols-3 gap-2 sm:grid-cols-[repeat(auto-fill,minmax(8.25rem,1fr))] sm:gap-3.5"
      >
        {shown.map((film) => (
          <li key={keyOf(film)} data-key={keyOf(film)} className="perspective-midrange">
            <FilmCard
              film={film}
              to={withParams(params, { film: film.log[0].id })}
              showGuests={sort.value === 'guests'}
            />
          </li>
        ))}
      </ul>
    </section>
  )
}

const keyOf = (film: FilmSeen) => String(film.tmdb_id ?? film.title)

/** Lean toward the pointer, like a poster in a lit frame. */
function lean(event: PointerEvent<HTMLElement>) {
  if (event.pointerType !== 'mouse') return
  const box = event.currentTarget.getBoundingClientRect()
  const x = (event.clientX - box.left) / box.width - 0.5
  const y = (event.clientY - box.top) / box.height - 0.5
  event.currentTarget.style.setProperty('--lean-x', `${-y * 14}deg`)
  event.currentTarget.style.setProperty('--lean-y', `${x * 14}deg`)
}

function straighten(event: PointerEvent<HTMLElement>) {
  event.currentTarget.style.removeProperty('--lean-x')
  event.currentTarget.style.removeProperty('--lean-y')
}

function FilmCard({ film, to, showGuests }: { film: FilmSeen; to: string; showGuests: boolean }) {
  const guests = film.guests > 0 && plural(film.guests, 'guest')
  const cost = film.my_cost > 0 && formatCents(film.my_cost)
  const tag = showGuests ? guests && `+${film.guests}` : cost
  const spoken = showGuests ? guests || 'no guests' : cost ? `cost you ${cost}` : 'free'
  return (
    <Link
      to={to}
      preventScrollReset
      aria-label={`${film.title}, ${spoken}`}
      onPointerMove={lean}
      onPointerLeave={straighten}
      className="group relative block rounded-sm transition-[transform,box-shadow] duration-200 ease-out hover:z-10 hover:shadow-xl hover:shadow-black/60 motion-safe:transform-[rotateX(var(--lean-x,0deg))_rotateY(var(--lean-y,0deg))] motion-safe:hover:scale-105"
    >
      <Poster url={film.poster_url} title={film.title} className="w-full" />
      <span
        aria-hidden
        className="absolute inset-x-0 bottom-0 rounded-b-sm bg-linear-to-t from-house via-house/85 to-transparent px-2.5 pt-10 pb-9 text-sm leading-tight font-semibold opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100"
      >
        {film.title}
      </span>
      {tag && (
        <span
          aria-hidden
          className="money absolute bottom-1.5 left-1.5 rounded-sm bg-house/90 px-1.5 py-1 text-base leading-none"
        >
          {tag}
        </span>
      )}
    </Link>
  )
}

/** The way into matching, only while there's something to match and a TMDB key to do it with. */
function MatchPrompt() {
  const { data } = useUnmatched()
  if (!data || !data.has_key || data.unmatched === 0) return null
  return (
    <p className="mb-6">
      {data.unmatched} visit{data.unmatched === 1 ? ' has' : 's have'} no film yet.{' '}
      <Link to="/films/match" className="text-link">
        Match films
      </Link>
    </p>
  )
}

import { Link, useSearchParams } from 'react-router'
import { errorMessage } from '../api/errors'
import { useFilms, useNextFilms, usePeople } from '../api/films'
import { longDate } from '../lib/dates'
import { withParams } from '../lib/params'
import { companions, facesOf, timeWith, type Face, type Part } from '../lib/people'
import { plural } from '../lib/plural'
import { ErrorText } from './ErrorText'
import { SidePanel } from './Overlay'
import { Portrait } from './Portrait'
import { Poster } from './Poster'
import { WantButton } from './WantButton'

const COMPANIONS = 6

/** The person named by ?person= in the URL, over whichever page you're on. */
export function PersonPanel() {
  const [params, setParams] = useSearchParams()
  const id = params.get('person')
  if (id === null) return null
  return (
    <OpenPanel
      key={id}
      id={Number(id)}
      onClosed={() => setParams((current) => withParams(current, { person: null }), { replace: true })}
    />
  )
}

function OpenPanel({ id, onClosed }: { id: number; onClosed: () => void }) {
  const people = usePeople()
  const films = useFilms()
  const faces = people.data && films.data ? facesOf(people.data, films.data) : []
  const face = faces.find((f) => f.id === id)
  const error = people.error ?? films.error
  return (
    <SidePanel title={face?.name ?? 'Person'} hideTitle onClosed={onClosed}>
      {() =>
        error ? (
          <ErrorText className="p-6 pr-14">{errorMessage(error)}</ErrorText>
        ) : face ? (
          <Details face={face} faces={faces} />
        ) : (
          <p className="p-6 pr-14">
            {people.isPending || films.isPending ? 'Loading…' : "They aren't in any film you've seen."}
          </p>
        )
      }
    </SidePanel>
  )
}

function Details({ face, faces }: { face: Face; faces: Face[] }) {
  const [params] = useSearchParams()
  const time = timeWith(face)
  return (
    <div className="p-6">
      <Portrait
        name={face.name}
        url={face.photo}
        className="w-40 animate-drop shadow-xl shadow-black/50"
      />
      <p aria-hidden className="mt-5 font-display text-4xl leading-none font-bold text-balance">
        {face.name}
      </p>
      <p className="mt-3 text-lg">
        {time ? (
          <>
            <span className="font-semibold">{time}</span> in a theater together
          </>
        ) : (
          plural(face.visits, 'theater visit')
        )}
      </p>
      <p className="mt-1 text-sm text-dim">
        {plural(face.parts.length, 'film')} over {plural(face.visits, 'visit')},{' '}
        {face.first === face.last
          ? `on ${longDate(face.last)}`
          : `from ${longDate(face.first)} to ${longDate(face.last)}`}
      </p>

      <h2 className="mt-7 font-display text-2xl font-bold">You saw them in</h2>
      <ul aria-label={`Films with ${face.name}`} className="mt-2 space-y-1">
        {face.parts.map((part) => (
          <li key={part.film.tmdb_id}>
            <Link
              to={withParams(params, { person: null, film: part.film.log[0].id })}
              preventScrollReset
              className="-mx-2 flex items-center gap-3 rounded-md p-2 hover:bg-screen/8 hover:shadow-glow-soft"
            >
              <Poster url={part.film.poster_url} className="w-11" />
              <span className="min-w-0">
                <span className="block leading-tight font-semibold">{part.film.title}</span>
                <span className="block text-sm text-dim">{workOf(part)}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <NextFilms face={face} />
      <Companions face={face} faces={faces} />
    </div>
  )
}

function workOf({ roles, character, film }: Part): string {
  const acted = roles.includes('actor') && (character ? `as ${character}` : 'Acted')
  const directed = roles.includes('director') && 'Directed'
  const again = film.log.length > 1 && `${film.log.length} visits`
  return [directed, acted, again].filter(Boolean).join(', ')
}

/** What to see them in next. It's a bonus, so it stays out of the way unless there's something. */
function NextFilms({ face }: { face: Face }) {
  const { data } = useNextFilms(face.id)
  if (!data || data.films.length === 0) return null
  return (
    <>
      <h2 className="mt-7 font-display text-2xl font-bold">See them next</h2>
      <ul aria-label={`Next films with ${face.name}`} className="mt-3 space-y-3">
        {data.films.map((film) => (
          <li key={film.tmdb_id} className="flex animate-reveal items-center gap-3">
            <Poster url={film.poster_url} className="w-11" />
            <div className="min-w-0">
              <p className="leading-tight font-semibold">{film.title}</p>
              <p className="text-sm text-dim">
                {film.in_theaters ? (
                  <span className="text-brass">In theaters now</span>
                ) : (
                  film.release_date && longDate(film.release_date)
                )}
                {film.role === 'director' && ', directing'}
              </p>
              <WantButton tmdbId={film.tmdb_id} title={film.title} className="mt-1.5" />
            </div>
          </li>
        ))}
      </ul>
    </>
  )
}

function Companions({ face, faces }: { face: Face; faces: Face[] }) {
  const [params] = useSearchParams()
  const often = companions(face, faces).slice(0, COMPANIONS)
  if (often.length === 0) return null
  return (
    <>
      <h2 className="mt-7 font-display text-2xl font-bold">On screen with</h2>
      <ul aria-label={`Seen with ${face.name}`} className="mt-3 grid grid-cols-3 gap-3">
        {often.map(({ face: other, films }) => (
          <li key={other.id}>
            <Link
              to={withParams(params, { person: other.id })}
              preventScrollReset
              className="group block text-sm leading-tight"
            >
              <Portrait
                name={other.name}
                url={other.photo}
                className="w-full transition-[scale,box-shadow] duration-200 group-hover:scale-103 group-hover:shadow-glow"
              />
              <span className="mt-1.5 block font-semibold">{other.name}</span>
              <span className="block text-dim">
                {films.length === 1 ? films[0].title : plural(films.length, 'film')}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  )
}

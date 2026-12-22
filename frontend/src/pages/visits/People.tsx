import { useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { errorMessage } from '../../api/errors'
import { usePeople, type Regular } from '../../api/films'
import { ErrorText } from '../../components/ErrorText'
import { Poster } from '../../components/Poster'
import { withParams } from '../../lib/params'
import { plural } from '../../lib/plural'

/** The faces you keep seeing: actors and directors in more than one of your films. */
export function People({ viewPicker }: { viewPicker: ReactNode }) {
  const { data, isPending, error } = usePeople()
  const none = data && data.actors.length === 0 && data.directors.length === 0
  return (
    <section>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <h1 className="font-display text-4xl leading-none font-bold md:text-[2.75rem]">
            Your regulars
          </h1>
          <p className="mt-2 text-dim">
            {isPending
              ? 'Loading…'
              : none
                ? "Nobody yet. People show up here once two of their films have got you to the theater."
                : 'The people who keep getting you to the theater, from the main cast of each film.'}
          </p>
        </div>
        {viewPicker}
      </div>
      {error && (
        <ErrorText>{errorMessage(error)}</ErrorText>
      )}
      {data && <Group title="Actors" people={data.actors} />}
      {data && <Group title="Directors" people={data.directors} />}
    </section>
  )
}

function Group({ title, people }: { title: string; people: Regular[] }) {
  if (people.length === 0) return null
  return (
    <section className="mb-10">
      <h2 className="mb-3 font-display text-2xl font-bold">{title}</h2>
      <ul aria-label={title} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {people.map((person, i) => (
          <li
            key={person.tmdb_id}
            style={{ animationDelay: `${i * 45}ms` }}
            className="flex animate-reveal gap-4 overflow-hidden rounded-lg bg-house-raised/80"
          >
            <Photo person={person} />
            <div className="min-w-0 py-3 pr-3">
              <h3 className="font-display text-2xl leading-tight font-bold text-balance">
                {person.name}
              </h3>
              <p className="text-sm text-dim">{plural(person.films.length, 'film')}</p>
              <Films person={person} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Films({ person }: { person: Regular }) {
  const [params] = useSearchParams()
  return (
    <ul aria-label={`Films with ${person.name}`} className="mt-3 flex flex-wrap gap-1.5">
      {person.films.map((film) => (
        <li key={film.visit_id}>
          <Link
            to={withParams(params, { film: film.visit_id })}
            preventScrollReset
            aria-label={film.title}
            title={film.title}
            className="block rounded-sm transition-transform duration-200 ease-out hover:scale-110"
          >
            <Poster url={film.poster_url} className="w-11" />
          </Link>
        </li>
      ))}
    </ul>
  )
}

function Photo({ person }: { person: Regular }) {
  const [failed, setFailed] = useState(false)
  const box = 'w-28 min-h-42 shrink-0 self-stretch'
  if (person.photo_url && !failed) {
    return (
      <img
        src={person.photo_url}
        alt=""
        loading="lazy"
        onError={() => setFailed(true)}
        className={`${box} object-cover`}
      />
    )
  }
  const words = person.name.split(' ')
  const initials = words[0][0] + (words.length > 1 ? words.at(-1)![0] : '')
  return (
    <div
      aria-hidden
      className={`${box} grid place-items-center bg-velvet font-display text-5xl font-bold`}
    >
      {initials}
    </div>
  )
}

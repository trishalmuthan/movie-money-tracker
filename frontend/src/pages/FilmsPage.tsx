import { Link } from 'react-router'
import { errorMessage } from '../api/errors'
import { useFilms, type FilmSeen } from '../api/films'
import { Page } from '../components/Page'
import { Poster } from '../components/Poster'
import { formatCents } from '../lib/money'

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

/** Everything you've seen, most recent first, with what each film cost you. */
export function FilmsPage() {
  const films = useFilms()
  if (films.isPending) return <Page title="Films" intro="Loading…" />
  if (films.isError) {
    return (
      <Page title="Films">
        <p role="alert" className="text-warn">
          {errorMessage(films.error)}
        </p>
      </Page>
    )
  }
  if (films.data.length === 0) {
    return (
      <Page title="Films">
        <p>
          The films you see will show up here.{' '}
          <Link to="/visits/new" className="text-brass underline underline-offset-4">
            Log a visit
          </Link>
        </p>
      </Page>
    )
  }
  const visits = films.data.reduce((sum, film) => sum + film.visits, 0)
  return (
    <Page
      title="Films"
      intro={`You've seen ${plural(films.data.length, 'film')} in ${plural(visits, 'visit')}.`}
    >
      <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
        {films.data.map((film) => (
          <FilmCard key={film.tmdb_id === null ? `title-${film.title}` : film.tmdb_id} film={film} />
        ))}
      </ul>
    </Page>
  )
}

function FilmCard({ film }: { film: FilmSeen }) {
  const counts = [plural(film.visits, 'visit')]
  if (film.guest_tickets > 0) counts.push(plural(film.guest_tickets, 'guest ticket'))
  return (
    <li aria-label={film.title} className="min-w-0">
      <Poster url={film.poster_url} title={film.title} className="w-full" />
      <div className="mt-2 flex items-baseline justify-between gap-2">
        <p className="min-w-0 break-words">{film.title}</p>
        <p className={`money text-xl leading-none ${film.my_cost === 0 ? 'text-dim' : ''}`}>
          {formatCents(film.my_cost)}
        </p>
      </div>
      {film.year !== null && <p className="text-sm text-dim">{film.year}</p>}
      <p className="text-sm text-dim">{counts.join(', ')}</p>
    </li>
  )
}

import { useState } from 'react'
import { useBreakEven } from '../api/breakEven'
import { useComingSoon, useWantFilm, type ComingFilm } from '../api/comingSoon'
import { errorMessage } from '../api/errors'
import { BackLink } from '../components/BackLink'
import { ErrorText } from '../components/ErrorText'
import { FilmField } from '../components/FilmField'
import { Page } from '../components/Page'
import { Poster } from '../components/Poster'
import { WantButton } from '../components/WantButton'
import { countdown, payoffPlan } from '../lib/coming'
import { longDate, todayIso } from '../lib/dates'

const TITLE = 'Coming soon'
const GRID = 'grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))]'

/** The films you're waiting for, and others to add. */
export function ComingSoonPage() {
  const coming = useComingSoon()
  const plans = useBreakEven()
  if (coming.isPending) return <Page title={TITLE} intro="Loading…" />
  if (coming.isError) {
    return (
      <Page title={TITLE}>
        <ErrorText>{errorMessage(coming.error)}</ErrorText>
      </Page>
    )
  }
  const { wanted, popular, unavailable } = coming.data
  const today = todayIso()
  const next = wanted.find((film) => film.release_date !== null && film.release_date >= today)
  return (
    <>
      <BackLink to="/">Dashboard</BackLink>
      <h1 className="font-display text-4xl leading-tight font-bold text-balance md:text-[2.75rem]">
        {next ? (
          <>
            {next.title} <span className="text-brass">{lower(countdown(next.release_date, today))}</span>
          </>
        ) : (
          TITLE
        )}
      </h1>
      <p className="mt-2 text-dim">
        {payoffPlan(wanted, plans.data ?? [], today) ??
          (wanted.length === 0 ? 'Pick films to see in a theater, and count down to them here.' : null)}
      </p>
      <div className="mt-6 max-w-md">
        <AddFilm />
      </div>
      {wanted.length > 0 && <Films title="Your list" films={wanted} today={today} />}
      {popular.length > 0 && <Films title="Opening in the next six months" films={popular} today={today} />}
      {unavailable && (
        <p className="mt-8 text-dim">
          {unavailable === 'no_key'
            ? 'Add a TMDB key in Settings to see what’s opening.'
            : 'TMDB can’t be reached right now, so there’s nothing new to suggest.'}
        </p>
      )}
    </>
  )
}

const lower = (text: string) => text[0].toLowerCase() + text.slice(1)

function AddFilm() {
  const [title, setTitle] = useState('')
  const save = useWantFilm()
  return (
    <>
      <FilmField
        label="Add a film"
        pickOnly
        title={title}
        film={null}
        onChange={(typed, film) => {
          if (film) save.mutate({ tmdbId: film.tmdb_id, want: true })
          setTitle(film ? '' : typed)
        }}
      />
      {save.isError && <ErrorText className="mt-2">{errorMessage(save.error)}</ErrorText>}
    </>
  )
}

function Films({ title, films, today }: { title: string; films: ComingFilm[]; today: string }) {
  return (
    <section className="mt-9">
      <h2 className="mb-4 font-display text-2xl font-bold">{title}</h2>
      <ul aria-label={title} className={GRID}>
        {films.map((film, i) => (
          <li
            key={film.tmdb_id}
            style={{ animationDelay: `${Math.min(i, 12) * 35}ms` }}
            className="flex animate-drop flex-col"
          >
            <Poster
              url={film.poster_url}
              title={film.title}
              className="w-full shadow-lg shadow-black/40"
            />
            <p className="mt-2.5 font-display text-lg leading-tight font-bold text-brass">
              {countdown(film.release_date, today)}
            </p>
            <h3 className="mt-0.5 leading-tight font-semibold">{film.title}</h3>
            {film.release_date !== null && (
              <p className="mt-0.5 text-sm text-dim">{longDate(film.release_date)}</p>
            )}
            <div className="mt-auto pt-3">
              <WantButton tmdbId={film.tmdb_id} title={film.title} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

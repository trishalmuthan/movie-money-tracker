import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { errorMessage } from '../../api/errors'
import {
  useAnswerMatch,
  useFilmSearch,
  useMatchVisits,
  useUnmatched,
  type FilmResult,
  type LinkedFilm,
  type MatchGroup,
} from '../../api/films'
import { primaryButton, quietButton, secondaryButton } from '../../components/buttons'
import { Field } from '../../components/Field'
import { Page } from '../../components/Page'
import { Poster } from '../../components/Poster'
import { longDate } from '../../lib/dates'

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

/** Give visits logged without a film their film: the certain ones at once, the rest by asking. */
export function MatchFilmsPage() {
  const unmatched = useUnmatched()
  const match = useMatchVisits()
  const [waiting, setWaiting] = useState<MatchGroup[]>([])
  const [postponed, setPostponed] = useState(0)

  async function run() {
    const found = await match.mutateAsync().catch(() => undefined) // shown from match.error
    if (!found) return
    setWaiting(found.groups)
    setPostponed(0)
  }

  const next = () => setWaiting((groups) => groups.slice(1))
  const current = waiting[0]
  const stopped = Boolean(match.data?.unavailable)

  return (
    <Page
      title="Match films"
      intro="Give the visits you've already logged their posters. Your titles and costs stay as they are."
    >
      {match.isError && (
        <p role="alert" className="mb-6 text-warn">
          {errorMessage(match.error)}
        </p>
      )}
      {!match.data ? (
        unmatched.isPending ? (
          <p className="text-dim">Loading…</p>
        ) : unmatched.isError ? (
          <p role="alert" className="text-warn">
            {errorMessage(unmatched.error)}
          </p>
        ) : unmatched.data.unmatched === 0 ? (
          <AllDone />
        ) : (
          <>
            <p className="mb-4 max-w-prose">
              Films that are clearly right are matched for you. You'll be asked about the others,
              like re-releases and remakes.
            </p>
            <button type="button" className={primaryButton} disabled={match.isPending} onClick={run}>
              {match.isPending
                ? 'Matching your films…'
                : `Match ${plural(unmatched.data.unmatched, 'visit')}`}
            </button>
          </>
        )
      ) : (
        <div className="flex flex-col gap-12">
          {current ? (
            <Question
              key={current.visit_ids.join()}
              group={current}
              left={waiting.length}
              onAnswered={next}
              onLater={() => {
                setPostponed((n) => n + 1)
                next()
              }}
            />
          ) : stopped ? null : postponed > 0 ? (
            <p>
              {postponed === 1 ? '1 title is' : `${postponed} titles are`} still unmatched. Come back
              here whenever you like. <BackToFilms />
            </p>
          ) : (
            <AllDone />
          )}
          {stopped && !current && (
            <div>
              <p role="alert" className="mb-4 text-warn">
                {match.data.unavailable === 'no_key'
                  ? 'Add a TMDB key in Settings first.'
                  : 'TMDB stopped answering before every visit was checked. What was matched is saved.'}
              </p>
              <button type="button" className={secondaryButton} disabled={match.isPending} onClick={run}>
                Try again
              </button>
            </div>
          )}
          {match.data.linked.length > 0 && <LinkedFilms linked={match.data.linked} />}
        </div>
      )}
    </Page>
  )
}

function BackToFilms() {
  return (
    <Link to="/films" className="text-brass underline underline-offset-4">
      Go to Films
    </Link>
  )
}

function ToFilms() {
  return (
    <Link to="/films" className="text-brass underline underline-offset-4">
      See your visits
    </Link>
  )
}

function AllDone() {
  return (
    <p>
      All your visits are matched. <ToFilms />
    </p>
  )
}

type QuestionProps = {
  group: MatchGroup
  left: number
  onAnswered: () => void
  onLater: () => void
}

function Question({ group, left, onAnswered, onLater }: QuestionProps) {
  const answer = useAnswerMatch()
  const [text, setText] = useState(group.title)
  const [query, setQuery] = useState('')
  const search = useFilmSearch(query)
  const options = query && search.data ? search.data.results : group.suggestions

  async function save(tmdbId: number | null) {
    try {
      await answer.mutateAsync({ visit_ids: group.visit_ids, tmdb_id: tmdbId })
      onAnswered()
    } catch {
      // shown from answer.error; the title stays until it's saved
    }
  }

  function handleSearch(event: FormEvent) {
    event.preventDefault()
    setQuery(text.trim())
  }

  return (
    <section aria-labelledby="question" className="max-w-2xl">
      <p className="text-sm text-dim">{plural(left, 'title')} left</p>
      <h2 id="question" className="mt-1 font-display text-3xl font-bold break-words">
        Which film was “{group.title}”?
      </h2>
      <p className="mt-1 text-dim">You saw it on {group.dates.map(longDate).join(' and ')}.</p>

      {options.length > 0 ? (
        <ul className="mt-6 grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-4">
          {options.map((film) => (
            <li key={film.tmdb_id}>
              <FilmChoice film={film} disabled={answer.isPending} onPick={() => save(film.tmdb_id)} />
            </li>
          ))}
        </ul>
      ) : (
        <p role="status" className="mt-6">
          {query && search.isPending ? 'Searching…' : 'No films found with this title. Try another spelling.'}
        </p>
      )}
      {(search.isError || (query && search.data?.unavailable)) && (
        <p role="alert" className="mt-4 text-sm text-warn">
          Can't search films right now. Try again in a minute.
        </p>
      )}

      <form onSubmit={handleSearch} className="mt-8 flex items-end gap-3">
        <Field
          label="Search with a different title"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={200}
          autoComplete="off"
          className="min-w-0 flex-1"
        />
        <button type="submit" className={`${secondaryButton} mb-1`}>
          Search
        </button>
      </form>

      {answer.isError && (
        <p role="alert" className="mt-4 text-sm text-warn">
          {errorMessage(answer.error)}
        </p>
      )}
      <div className="mt-6 flex items-center gap-3">
        <button
          type="button"
          className={secondaryButton}
          disabled={answer.isPending}
          onClick={() => save(null)}
        >
          Not on TMDB
        </button>
        <button type="button" className={quietButton} disabled={answer.isPending} onClick={onLater}>
          Decide later
        </button>
      </div>
    </section>
  )
}

type FilmChoiceProps = { film: FilmResult; disabled: boolean; onPick: () => void }

function FilmChoice({ film, disabled, onPick }: FilmChoiceProps) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onPick}
      aria-label={film.year === null ? film.title : `${film.title}, ${film.year}`}
      className="group block w-full text-left disabled:opacity-60"
    >
      <Poster
        url={film.poster_url}
        title={film.title}
        className="w-full group-hover:ring-2 group-hover:ring-brass"
      />
      <span className="mt-2 block break-words">{film.title}</span>
      {film.year !== null && <span className="text-sm text-dim">{film.year}</span>}
    </button>
  )
}

function LinkedFilms({ linked }: { linked: LinkedFilm[] }) {
  const visits = linked.reduce((sum, item) => sum + item.dates.length, 0)
  return (
    <section aria-labelledby="linked">
      <h2 id="linked" className="font-display text-3xl font-bold">
        Matched {plural(visits, 'visit')} automatically
      </h2>
      <p className="mt-1 max-w-prose text-dim">
        If one is wrong, edit it from Visits and pick the right film.
      </p>
      <ul className="mt-6 grid gap-x-8 gap-y-3 sm:grid-cols-2">
        {linked.map((item) => (
          <li key={item.film.tmdb_id} className="flex items-center gap-3">
            <Poster url={item.film.poster_url} className="w-10" />
            <div className="min-w-0">
              <p className="break-words">
                {item.film.title}
                {item.film.year !== null && <span className="text-dim"> ({item.film.year})</span>}
              </p>
              <p className="text-sm text-dim">Seen {item.dates.map(longDate).join(' and ')}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

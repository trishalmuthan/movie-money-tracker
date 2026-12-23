import { useId, useState, type KeyboardEvent } from 'react'
import { useFilmSearch, type FilmResult } from '../api/films'
import { useDebounced } from '../lib/useDebounced'
import { quietButton } from './buttons'
import { Field } from './Field'
import { Poster } from './Poster'

export type PickedFilm = Pick<FilmResult, 'tmdb_id' | 'poster_url'>

type FilmFieldProps = {
  title: string
  film: PickedFilm | null
  /** Typing changes the title and drops the film; picking a suggestion sets both. */
  onChange: (title: string, film: PickedFilm | null) => void
  error?: string
  autoFocus?: boolean
  label?: string
  /** Only a suggestion counts here, so don't offer to save what's typed. */
  pickOnly?: boolean
}

const MIN_LETTERS = 2
const PAUSE_MS = 300

/** The film's title, with suggestions from TMDB. Any title can be saved, picked or not. */
export function FilmField({
  title,
  film,
  onChange,
  error,
  autoFocus,
  label = 'Film',
  pickOnly = false,
}: FilmFieldProps) {
  const listId = useId()
  const [open, setOpen] = useState(false) // only once you type, never just on focus
  const [active, setActive] = useState(-1)

  const typed = open ? title.trim() : ''
  const settled = useDebounced(typed, PAUSE_MS)
  const query = settled === typed && typed.length >= MIN_LETTERS ? typed : ''
  const search = useFilmSearch(query)
  const results = query && search.data ? search.data.results : []
  const showList = open && results.length > 0

  function pick(result: FilmResult) {
    onChange(result.title, result)
    close()
  }

  function close() {
    setOpen(false)
    setActive(-1)
  }

  function handleKeyDown(event: KeyboardEvent) {
    if (!showList || event.nativeEvent.isComposing) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const step = event.key === 'ArrowDown' ? 1 : -1
      // From "nothing chosen" (-1), down goes to the first and up to the last.
      setActive((i) => (i === -1 && step === -1 ? results.length - 1 : (i + step + results.length) % results.length))
    } else if (event.key === 'Enter' && results[active]) {
      event.preventDefault() // choose the film; don't submit the form
      pick(results[active])
    } else if (event.key === 'Escape') {
      close()
    }
  }

  return (
    <div className="flex items-start gap-4">
      {film && (
        <Poster
          key={film.tmdb_id}
          url={film.poster_url}
          className="w-20 animate-drop shadow-lg shadow-black/50 sm:w-28"
        />
      )}
      <div className="min-w-0 flex-1">
        <div className="relative">
          <Field
            label={label}
            value={title}
            onChange={(e) => {
              setOpen(true)
              setActive(-1)
              onChange(e.target.value, null)
            }}
            onKeyDown={handleKeyDown}
            onBlur={close}
            error={error}
            maxLength={200}
            autoComplete="off"
            autoFocus={autoFocus}
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={showList}
            aria-controls={showList ? listId : undefined}
            aria-activedescendant={showList && active >= 0 ? `${listId}-${active}` : undefined}
          />
          {showList && (
            <ul
              id={listId}
              role="listbox"
              aria-label="Matching films"
              className="absolute inset-x-0 top-full z-20 mt-1 max-h-96 overflow-y-auto rounded-md border border-line bg-house-raised shadow-lg shadow-black/50"
            >
              {results.map((result, index) => (
                <li
                  key={result.tmdb_id}
                  id={`${listId}-${index}`}
                  role="option"
                  aria-selected={index === active}
                  // Keep focus in the field, so its blur doesn't close the list before the click.
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pick(result)}
                  ref={(li) => {
                    if (index === active) li?.scrollIntoView?.({ block: 'nearest' })
                  }}
                  className="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-velvet/50 aria-selected:bg-velvet"
                >
                  <Poster url={result.poster_url} className="w-9" />
                  <span className="min-w-0 flex-1 break-words">{result.title}</span>
                  {result.year !== null && <span className="text-sm text-dim">{result.year}</span>}
                </li>
              ))}
            </ul>
          )}
        </div>
        <p role="status" className="mt-1.5 text-sm text-dim empty:hidden">
          {searchNote(query, search, pickOnly)}
        </p>
        {film && (
          <button
            type="button"
            className={`${quietButton} -ml-2`}
            onClick={() => onChange(title, null)}
          >
            Remove film match
          </button>
        )}
      </div>
    </div>
  )
}

function searchNote(
  query: string,
  search: ReturnType<typeof useFilmSearch>,
  pickOnly: boolean,
): string | null {
  if (!query) return null
  const anyway = pickOnly ? '' : ' You can still save the title you typed.'
  if (search.isError) return `Can't search films right now.${anyway}`
  if (!search.data) return null
  const { results, unavailable } = search.data
  if (unavailable === 'no_key') return 'Film search is off until you add a TMDB key in Settings.'
  if (unavailable) return `Can't search films right now.${anyway}`
  if (results.length === 0) return `No matching films.${anyway}`
  return `${results.length} matching film${results.length === 1 ? '' : 's'}`
}

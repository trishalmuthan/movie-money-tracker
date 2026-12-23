import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useRenameBuddy } from '../api/buddies'
import { errorMessage } from '../api/errors'
import { useFilms } from '../api/films'
import { buddiesOf, type Buddy } from '../lib/buddies'
import { longDate } from '../lib/dates'
import { withParams } from '../lib/params'
import { plural } from '../lib/plural'
import { Avatar } from './Avatar'
import { primaryButton, quietButton } from './buttons'
import { ErrorText } from './ErrorText'
import { Field } from './Field'
import { SidePanel } from './Overlay'
import { Poster } from './Poster'

/** The person named by ?buddy= in the URL, over whichever page you're on. */
export function BuddyPanel() {
  const [params, setParams] = useSearchParams()
  const films = useFilms()
  const name = params.get('buddy')
  if (name === null) return null
  const buddies = buddiesOf(films.data ?? [])
  const buddy = buddies.find((b) => b.name === name)
  const show = (next: string | null) =>
    setParams((current) => withParams(current, { buddy: next }), { replace: true, preventScrollReset: true })
  return (
    <SidePanel title={name} hideTitle onClosed={() => show(null)}>
      {() =>
        films.isError ? (
          <ErrorText className="p-6 pr-14">{errorMessage(films.error)}</ErrorText>
        ) : buddy ? (
          <Details key={name} buddy={buddy} buddies={buddies} onRenamed={show} />
        ) : (
          <p className="p-6 pr-14">
            {films.isPending ? 'Loading…' : `No visit names ${name} any more.`}
          </p>
        )
      }
    </SidePanel>
  )
}

type DetailsProps = { buddy: Buddy; buddies: Buddy[]; onRenamed: (name: string) => void }

function Details({ buddy, buddies, onRenamed }: DetailsProps) {
  const [params] = useSearchParams()
  const { name, outings } = buddy
  const first = outings.at(-1)!
  return (
    <div className="p-6">
      <Avatar name={name} className="size-24 animate-drop text-4xl" />
      <p aria-hidden className="mt-5 font-display text-4xl leading-none font-bold break-words">
        {name}
      </p>
      <p className="mt-3 text-lg">{plural(outings.length, 'visit')} together</p>
      <p className="mt-1 text-sm text-dim">
        {outings.length > 1 ? 'The first was' : 'You saw'} {first.film.title} on {longDate(first.visit.date)}
      </p>
      <Rename buddy={buddy} buddies={buddies} onRenamed={onRenamed} />
      <ul aria-label={`Seen with ${name}`} className="mt-6 grid grid-cols-3 gap-3">
        {outings.map(({ film, visit }) => (
          <li key={visit.id}>
            <Link
              to={withParams(params, { buddy: null, film: visit.id })}
              preventScrollReset
              className="block text-sm leading-tight"
            >
              <Poster
                url={film.poster_url}
                title={film.title}
                className="w-full hover:scale-103 hover:shadow-glow"
              />
              <span className="mt-1.5 block font-semibold">{film.title}</span>
              <span className="block text-dim">{longDate(visit.date)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Rename({ buddy: { name }, buddies, onRenamed }: DetailsProps) {
  const [draft, setDraft] = useState<string>()
  const rename = useRenameBuddy()
  if (draft === undefined) {
    return (
      <button type="button" className={`mt-3 -ml-2.5 ${quietButton}`} onClick={() => setDraft(name)}>
        Rename
      </button>
    )
  }
  const next = draft.trim()
  const other = buddies.find((b) => b.name !== name && b.name.toLowerCase() === next.toLowerCase())
  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!next || next === name) return setDraft(undefined)
    try {
      await rename.mutateAsync({ name, new_name: next })
      onRenamed(other?.name ?? next)
    } catch {
      // Shown below, from the mutation.
    }
  }
  return (
    <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-3">
      <Field label="Name" value={draft} maxLength={60} autoFocus onChange={(e) => setDraft(e.target.value)} />
      {other && (
        <p className="text-sm text-dim">
          You already have {other.name}. This makes them one person, and can't be undone.
        </p>
      )}
      {rename.isError && <ErrorText>{errorMessage(rename.error)}</ErrorText>}
      <div className="flex gap-2">
        <button type="submit" disabled={rename.isPending} className={primaryButton}>
          {other ? 'Combine' : 'Save name'}
        </button>
        <button type="button" className={quietButton} onClick={() => setDraft(undefined)}>
          Cancel
        </button>
      </div>
    </form>
  )
}

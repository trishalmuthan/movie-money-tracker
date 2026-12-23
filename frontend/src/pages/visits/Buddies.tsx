import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useTagBuddies } from '../../api/buddies'
import { errorMessage } from '../../api/errors'
import type { FilmSeen } from '../../api/films'
import { Avatar } from '../../components/Avatar'
import { BuddyField } from '../../components/BuddyField'
import { primaryButton, quietButton, secondaryButton } from '../../components/buttons'
import { ErrorText } from '../../components/ErrorText'
import { Poster } from '../../components/Poster'
import { buddiesOf, everyone, outingsOf, unnamedOf, type Buddy, type Named, type Outing } from '../../lib/buddies'
import { longDate } from '../../lib/dates'
import { describeGuests, guestsOf } from '../../lib/guests'
import { useLogLinks } from '../../lib/logLinks'
import { withParams } from '../../lib/params'
import { plural } from '../../lib/plural'
import { AddBuddy } from './AddBuddy'

const FANNED = 5

/** Who you go to the theater with. */
export function Buddies({ films }: { films: FilmSeen[] }) {
  const buddies = buddiesOf(films)
  const unnamed = unnamedOf(films)
  const outings = outingsOf(films)
  const [adding, setAdding] = useState(false)
  const [top, second] = buddies
  const leads = top && top.outings.length > (second?.outings.length ?? 0) && top.outings.length > 1
  return (
    <section>
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <h1 className="min-w-0 font-display text-4xl leading-none font-bold break-words md:text-[2.75rem]">
          {leads
            ? `${top.name} is your theater buddy`
            : top
              ? plural(buddies.length, 'theater buddy', 'theater buddies')
              : 'Who do you go with?'}
        </h1>
        {outings.length > 0 && (
          <button type="button" className={secondaryButton} onClick={() => setAdding(true)}>
            Add a buddy
          </button>
        )}
      </div>
      {adding && <AddBuddy outings={outings} onClosed={() => setAdding(false)} />}
      <p className="mt-2 text-dim">
        {leads
          ? `${plural(top.outings.length, 'visit')} together`
          : top
            ? 'Pick someone to see your visits together.'
            : 'Name who came along, here or when you log a visit, and see who you go with most.'}
      </p>
      {unnamed.length > 0 && <WhoCame outings={unnamed} />}
      {top && (
        <ul aria-label="Theater buddies" className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {buddies.map((buddy, i) => (
            <li key={buddy.name} style={{ animationDelay: `${Math.min(i, 10) * 45}ms` }} className="animate-drop">
              <BuddyCard buddy={buddy} />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function BuddyCard({ buddy: { name, outings } }: { buddy: Buddy }) {
  const [params] = useSearchParams()
  return (
    <Link
      to={withParams(params, { buddy: name })}
      preventScrollReset
      className="group flex h-full flex-col gap-4 rounded-lg bg-house-raised/80 p-5 hover:bg-house-raised hover:shadow-glow"
    >
      <span className="flex items-center gap-3">
        <Avatar name={name} className="size-12 text-lg" />
        <span className="min-w-0">
          <span className="block truncate font-display text-2xl leading-tight font-bold">{name}</span>
          <span className="block text-sm text-dim">
            {plural(outings.length, 'visit')}, last on {longDate(outings[0].visit.date)}
          </span>
        </span>
      </span>
      <span aria-hidden className="flex">
        {outings.slice(0, FANNED).map(({ film, visit }) => (
          <Poster
            key={visit.id}
            url={film.poster_url}
            className="-mr-4 w-16 shadow-[-3px_0_8px_rgb(0_0_0/0.5)] transition-[margin] duration-200 group-hover:-mr-2"
          />
        ))}
      </span>
    </Link>
  )
}

/** Past visits with company, one at a time, to put names to. */
function WhoCame({ outings }: { outings: Outing[] }) {
  const [skipped, setSkipped] = useState<number[]>([])
  const left = outings.filter(({ visit }) => !skipped.includes(visit.id))
  const [outing] = left
  if (!outing) return null
  return (
    <section
      aria-label="Name who came"
      className="mt-6 max-w-2xl rounded-lg border border-brass/40 bg-house-raised/80 p-5"
    >
      <Question
        key={outing.visit.id}
        outing={outing}
        onSkip={() => setSkipped([...skipped, outing.visit.id])}
      />
      <p className="mt-4 text-sm text-dim">
        {plural(outings.length, 'visit')} with company and no names yet
      </p>
    </section>
  )
}

function Question({ outing: { film, visit }, onSkip }: { outing: Outing; onSkip: () => void }) {
  const [named, setNamed] = useState<Named>({ picked: [], typed: '' })
  const names = everyone(named)
  const [asked, setAsked] = useState(false)
  const save = useTagBuddies()
  const links = useLogLinks()
  const tooMany = names.length > guestsOf(visit)
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        setAsked(names.length === 0)
        if (names.length > 0 && !tooMany) save.mutate({ visitId: visit.id, buddies: names })
      }}
      className="flex animate-reveal items-start gap-5"
    >
      <Poster url={film.poster_url} title={film.title} className="w-20 shadow-lg shadow-black/50 sm:w-28" />
      <div className="min-w-0 grow">
        <h2 className="font-display text-2xl leading-tight font-bold text-balance">
          Who came to {film.title}?
        </h2>
        <p className="mt-1 mb-4 text-sm text-dim">
          {longDate(visit.date)}, with {describeGuests(visit)}
        </p>
        <BuddyField value={named} onChange={setNamed} />
        {guestsOf(visit) > 1 && !tooMany && (
          <p role="status" className="mt-2 text-sm text-dim">
            {names.length} of {guestsOf(visit)} guests named
          </p>
        )}
        {asked && names.length === 0 && (
          <ErrorText className="mt-3">Add a name, or skip this visit</ErrorText>
        )}
        {tooMany && (
          <p className="mt-3 text-sm">
            You logged {plural(guestsOf(visit), 'guest')} for this visit.{' '}
            <Link to={links.edit({ kind: 'visit', id: visit.id })} preventScrollReset className="text-link">
              Change that
            </Link>
          </p>
        )}
        {save.isError && <ErrorText className="mt-3">{errorMessage(save.error)}</ErrorText>}
        <div className="mt-4 flex gap-2">
          <button type="submit" disabled={tooMany || save.isPending} className={primaryButton}>
            Save
          </button>
          <button type="button" className={quietButton} onClick={onSkip}>
            Skip
          </button>
        </div>
      </div>
    </form>
  )
}

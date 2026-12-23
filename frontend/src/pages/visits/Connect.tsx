import { Fragment, useId, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { inputLook, secondaryButton } from '../../components/buttons'
import { Portrait } from '../../components/Portrait'
import { Poster } from '../../components/Poster'
import { withParams } from '../../lib/params'
import { chainsFrom, type Face, type Link as ChainLink } from '../../lib/people'
import { plural } from '../../lib/plural'

const WORTH_SHOWING = 3 // people in a chain: two who shared a film are no puzzle
const FITS = 5 // people in a chain that show without scrolling on a wide screen

/** Pick two people and see how the films you've been to link them. `faces` has your regulars first. */
export function Connect({ faces }: { faces: Face[] }) {
  // Start with a long way round from your most familiar face.
  const start = useMemo(
    () => [...chainsFrom(faces[0], faces).values()].filter((c) => c.length <= FITS).at(-1)!,
    [faces],
  )
  const [from, setFrom] = useState(faces[0].name)
  const [to, setTo] = useState(start.at(-1)!.face.name)
  const names = useId()

  const find = (name: string) =>
    faces.find((face) => face.name.toLowerCase() === name.trim().toLowerCase())
  const [a, b] = [find(from), find(to)]
  const chains = useMemo(() => a && chainsFrom(a, faces), [a, faces])
  const chain = b && chains?.get(b.id)

  function surprise() {
    // Not everyone links to somebody new, so go from someone who does.
    const linked = [...chainsFrom(faces[0], faces).values()].map((links) => links.at(-1)!.face)
    const first = pick(linked)
    const far = [...chainsFrom(first, faces).values()].filter((c) => c.length >= WORTH_SHOWING)
    setFrom(first.name)
    setTo(pick(far.length > 0 ? far : [start]).at(-1)!.face.name)
  }

  if (start.length < WORTH_SHOWING) return null
  return (
    <section aria-labelledby={`${names}-title`} className="mb-10 rounded-lg bg-house-raised/80 p-5">
      <div className="flex flex-wrap items-end gap-3">
        <div className="mr-auto w-full sm:w-auto">
          <h2 id={`${names}-title`} className="font-display text-2xl leading-tight font-bold">
            Connect two people
          </h2>
          <p className="text-sm text-dim">Through films you saw at the theater</p>
        </div>
        <NameField label="From" value={from} names={names} onChange={setFrom} />
        <NameField label="To" value={to} names={names} onChange={setTo} />
        <button type="button" onClick={surprise} className={`${secondaryButton} py-2.5`}>
          Surprise me
        </button>
        <datalist id={names}>
          {faces.map((face) => (
            <option key={face.id} value={face.name} />
          ))}
        </datalist>
      </div>
      <div className="mt-5" aria-live="polite">
        {!a || !b ? (
          <p className="text-dim">Choose two people you've seen.</p>
        ) : a.id === b.id ? (
          <p className="text-dim">Choose two different people.</p>
        ) : !chain ? (
          <p>Nothing you've seen links {a.name} and {b.name} yet.</p>
        ) : (
          <>
            <Chain key={`${a.id}-${b.id}`} chain={chain} />
            <p className="mt-3 text-sm text-dim">Linked by {plural(chain.length - 1, 'film')}</p>
          </>
        )}
      </div>
    </section>
  )
}

const pick = <T,>(items: T[]) => items[Math.floor(Math.random() * items.length)]

type NameFieldProps = { label: string; value: string; names: string; onChange: (name: string) => void }

function NameField({ label, value, names, onChange }: NameFieldProps) {
  return (
    <label className="block w-[calc(50%-0.375rem)] text-sm text-dim sm:w-52">
      {label}
      <input
        list={names}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        // Make room to type someone else, and to see everyone in the list.
        onFocus={(e) => e.target.select()}
        className={`mt-1 w-full text-base ${inputLook}`}
      />
    </label>
  )
}

/** Face, film, face, film, face: each dealt out after the one before. */
function Chain({ chain }: { chain: ChainLink[] }) {
  const [params] = useSearchParams()
  const step = (i: number) => ({ animationDelay: `${i * 110}ms` })
  const item = 'w-20 shrink-0 animate-drop text-center text-sm leading-tight sm:w-24'
  const grow = 'block transition-[scale] duration-200 hover:scale-105'
  return (
    <ol className="-mx-2 flex items-start gap-2 overflow-x-auto px-2 py-2 sm:gap-3">
      {chain.map(({ face, via }, i) => (
        <Fragment key={face.id}>
          {via && (
            <li style={step(i * 2 - 1)} className={`${item} mt-3 text-dim`}>
              <Link
                to={withParams(params, { film: via.log[0].id })}
                preventScrollReset
                className={grow}
              >
                <Poster url={via.poster_url} className="mx-auto w-14 sm:w-16" />
                <span className="mt-1.5 block">{via.title}</span>
              </Link>
            </li>
          )}
          <li style={step(i * 2)} className={`${item} font-semibold`}>
            <Link to={withParams(params, { person: face.id })} preventScrollReset className={grow}>
              <Portrait name={face.name} url={face.photo} className="w-full ring-2 ring-brass/70" />
              <span className="mt-1.5 block">{face.name}</span>
            </Link>
          </li>
        </Fragment>
      ))}
    </ol>
  )
}

import { useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { errorMessage } from '../../api/errors'
import { usePeople, type FilmSeen } from '../../api/films'
import { inputLook } from '../../components/buttons'
import { ErrorText } from '../../components/ErrorText'
import { SearchIcon } from '../../components/icons'
import { Portrait } from '../../components/Portrait'
import { RadioGroup } from '../../components/RadioGroup'
import { withParams } from '../../lib/params'
import { byFilms, byLatest, byTime, facesOf, shared, timeWith, type Face, type Role } from '../../lib/people'
import { plural } from '../../lib/plural'
import { useGlide } from '../../lib/useGlide'
import { Connect } from './Connect'

const REGULAR = 2 // films
const MOST_FOUND = 36

const SORTS = [
  { value: 'films', label: 'Most films', compare: byFilms },
  { value: 'time', label: 'Most hours', compare: byTime },
  { value: 'latest', label: 'Seen lately', compare: byLatest },
]

const ROLES: { value: Role | 'all'; label: string }[] = [
  { value: 'all', label: 'Everyone' },
  { value: 'actor', label: 'Actors' },
  { value: 'director', label: 'Directors' },
]

/** The faces you keep seeing at the theater, and how they're linked. */
export function People({ films }: { films: FilmSeen[] }) {
  const { data, isPending, error } = usePeople()
  const faces = useMemo(() => facesOf(data ?? [], films).toSorted(byFilms), [data, films])
  const top = faces.at(0)
  const known = top !== undefined && top.parts.length >= REGULAR
  const time = top && timeWith(top)
  return (
    <section>
      <h1 className="font-display text-4xl leading-none font-bold text-balance md:text-[2.75rem]">
        {known ? `${top.name} is your most familiar face` : 'Your regulars'}
      </h1>
      <p className="mt-2 mb-7 text-dim">
        {isPending
          ? 'Loading…'
          : known
            ? `${plural(top.parts.length, 'film')}${time && ` and ${time}`} together, out of ${faces.length} people you've seen at the theater.`
            : !error && 'Nobody yet. People show up here once two of their films have got you to the theater.'}
      </p>
      {error && <ErrorText>{errorMessage(error)}</ErrorText>}
      {known && (
        <>
          <Connect faces={faces} />
          <Wall faces={faces} roleFaces={(role) => facesOf(data!, films, role)} />
          <p className="mt-8 text-sm text-dim">
            Counts each film's directors and its ten top-billed actors.
          </p>
        </>
      )}
    </section>
  )
}

type WallProps = { faces: Face[]; roleFaces: (role: Role) => Face[] }

function Wall({ faces, roleFaces }: WallProps) {
  const [params, setParams] = useSearchParams()
  const [search, setSearch] = useState('')
  const [pointedAt, setPointedAt] = useState<Face | null>(null)
  const list = useRef<HTMLUListElement>(null)

  const sort = SORTS.find((s) => s.value === params.get('sort')) ?? SORTS[0]
  const role = ROLES.find((r) => r.value === params.get('role'))?.value ?? 'all'
  const wanted = search.trim().toLowerCase()
  const shown = (role === 'all' ? faces : roleFaces(role))
    .filter((face) =>
      wanted ? face.name.toLowerCase().includes(wanted) : face.parts.length >= REGULAR,
    )
    .toSorted(sort.compare)
    .slice(0, wanted ? MOST_FOUND : undefined)
  useGlide(list, shown.map((face) => face.id).join())

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <h2 className="mr-auto font-display text-2xl font-bold">
          {wanted ? 'Found' : 'Seen in more than one film'}
        </h2>
        <div className="group relative w-full sm:w-56">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-dim transition-[color,scale] duration-200 group-focus-within:scale-110 group-focus-within:text-brass group-hover:text-brass" />
          <input
            type="search"
            aria-label="Find a person"
            placeholder="Find anyone"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={`w-full pl-9 ${inputLook}`}
          />
        </div>
        <RadioGroup
          label="Show"
          hideLabel
          value={role}
          options={ROLES}
          onChange={(value) =>
            setParams((current) => withParams(current, { role: value === 'all' ? null : value }))
          }
        />
        <RadioGroup
          label="Sort by"
          hideLabel
          value={sort.value}
          options={SORTS}
          onChange={(value) => setParams((current) => withParams(current, { sort: value }))}
        />
      </div>
      {shown.length === 0 && (
        <p>{wanted ? `Nobody matches “${search.trim()}”.` : 'Nobody in more than one film yet.'}</p>
      )}
      <ul
        ref={list}
        aria-label="People"
        onPointerLeave={() => setPointedAt(null)}
        className="relative grid grid-cols-3 gap-2 sm:grid-cols-[repeat(auto-fill,minmax(8.25rem,1fr))] sm:gap-3.5"
      >
        {shown.map((face) => (
          <li key={face.id} data-key={face.id}>
            <FaceCard
              face={face}
              to={withParams(params, { person: face.id })}
              pointedAt={pointedAt}
              onPoint={() => setPointedAt(face)}
              showTime={sort.value === 'time'}
            />
          </li>
        ))}
      </ul>
    </>
  )
}

type FaceCardProps = {
  face: Face
  to: string
  /** Whoever the mouse is on: their co-stars stay lit and everyone else dims. */
  pointedAt: Face | null
  onPoint: () => void
  showTime: boolean
}

function FaceCard({ face, to, pointedAt, onPoint, showTime }: FaceCardProps) {
  const here = pointedAt?.id === face.id
  const link = pointedAt && !here ? shared(pointedAt, face).at(0) : undefined
  const dimmed = pointedAt !== null && !here && !link
  const films = plural(face.parts.length, 'film')
  const time = timeWith(face)
  return (
    <Link
      to={to}
      preventScrollReset
      aria-label={[face.name, films, time].filter(Boolean).join(', ')}
      onPointerEnter={(event) => event.pointerType === 'mouse' && onPoint()}
      className={`relative block overflow-hidden rounded-md transition-[opacity,scale,box-shadow] duration-300 ease-out ${
        dimmed ? 'opacity-25' : ''
      } ${here ? 'scale-104 shadow-glow' : ''} ${link ? 'shadow-glow-soft ring-2 ring-brass' : ''}`}
    >
      <Portrait name={face.name} url={face.photo} className="w-full" />
      <span
        aria-hidden
        className="absolute inset-x-0 bottom-0 bg-linear-to-t from-house via-house/85 to-transparent px-2.5 pt-12 pb-2.5"
      >
        <span className="block leading-tight font-semibold text-balance">{face.name}</span>
        <span className={`block text-sm leading-tight ${link ? 'text-brass' : 'text-dim'}`}>
          {link ? link.title : showTime && time ? time : films}
        </span>
      </span>
    </Link>
  )
}

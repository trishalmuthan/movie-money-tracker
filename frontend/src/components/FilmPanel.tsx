import { Link, useSearchParams } from 'react-router'
import { useChains } from '../api/chains'
import { errorMessage } from '../api/errors'
import { useFilms, usePeople, type FilmSeen } from '../api/films'
import { longDate } from '../lib/dates'
import { describeGuests } from '../lib/guests'
import { useLogLinks } from '../lib/logLinks'
import { formatCents } from '../lib/money'
import { withParams } from '../lib/params'
import { byFilms, facesOf } from '../lib/people'
import { plural } from '../lib/plural'
import { Avatar } from './Avatar'
import { quietButton, secondaryButton } from './buttons'
import { DeleteButton } from './DeleteButton'
import { ErrorText } from './ErrorText'
import { SidePanel } from './Overlay'
import { Portrait } from './Portrait'
import { Poster } from './Poster'

/** The film of the visit named by ?film= in the URL, over whichever page you're on. */
export function FilmPanel() {
  const [params, setParams] = useSearchParams()
  const id = params.get('film')
  if (id === null) return null
  return (
    <OpenPanel
      visitId={Number(id)}
      onVisit={(visit) =>
        setParams((current) => withParams(current, { film: visit }), { replace: true })
      }
    />
  )
}

type OpenPanelProps = { visitId: number; onVisit: (id: number | null) => void }

function OpenPanel({ visitId, onVisit }: OpenPanelProps) {
  const films = useFilms()
  const film = films.data?.find((f) => f.log.some((visit) => visit.id === visitId))
  return (
    <SidePanel title={film?.title ?? 'Film'} hideTitle onClosed={() => onVisit(null)}>
      {() =>
        films.isError ? (
          <ErrorText className="p-6 pr-14">{errorMessage(films.error)}</ErrorText>
        ) : film ? (
          <FilmDetails film={film} visitId={visitId} onVisit={onVisit} />
        ) : (
          <p className="p-6 pr-14">
            {films.isPending ? 'Loading…' : "This visit doesn't exist. It may have been deleted."}
          </p>
        )
      }
    </SidePanel>
  )
}

const PAID_WITH: Record<string, string> = {
  free: 'free',
  gift_card: 'paid with gift card',
  bank: 'paid by bank',
}

function FilmDetails({ film, visitId, onVisit }: { film: FilmSeen } & OpenPanelProps) {
  const chains = useChains()
  const links = useLogLinks()
  const [params] = useSearchParams()
  const cost = film.my_cost === 0 ? 'free for you' : `cost you ${formatCents(film.my_cost)}`

  function describe(visit: FilmSeen['log'][number]) {
    const guests = describeGuests(visit)
    return [
      chains.data?.find((c) => c.id === visit.chain_id)?.name,
      guests && `with ${guests}`,
      PAID_WITH[visit.payment_source],
    ]
      .filter(Boolean)
      .join(', ')
  }

  // This panel is open on one of the film's visits; when that one goes, move to another.
  function handleDeleted(id: number) {
    if (id === visitId) onVisit(film.log.find((visit) => visit.id !== id)?.id ?? null)
  }

  return (
    <div className="relative isolate p-6">
      {film.poster_url && (
        <img
          src={film.poster_url}
          alt=""
          className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-96 w-full scale-110 object-cover opacity-30 mask-b-from-10% blur-2xl"
        />
      )}
      <Poster
        url={film.poster_url}
        title={film.title}
        className="w-48 animate-drop shadow-xl shadow-black/50"
      />
      <p aria-hidden className="mt-5 font-display text-4xl leading-none font-bold text-balance">
        {film.title}
      </p>
      {film.year !== null && <p className="mt-1.5 text-dim">{film.year}</p>}
      <p className="mt-4">
        {plural(film.visits, 'visit')}, {cost}
      </p>
      <Link
        to={links.again(film.log[0].id)}
        preventScrollReset
        className={`mt-4 inline-block ${secondaryButton}`}
      >
        Seen it again
      </Link>
      <ul className="mt-4 divide-y divide-line border-t border-line">
        {film.log.map((visit) => {
          const date = longDate(visit.date)
          return (
            <li key={visit.id} className="py-3">
              <p className="flex justify-between gap-4">
                <span>{date}</span>
                <span className="tabular-nums">{formatCents(visit.amount)}</span>
              </p>
              <p className="text-sm text-dim">{describe(visit)}</p>
              {visit.buddies.length > 0 && (
                <ul aria-label="Who came" className="my-2 flex flex-wrap gap-1.5">
                  {visit.buddies.map((name) => (
                    <li key={name} className="max-w-full">
                      <Link
                        to={withParams(params, { film: null, buddy: name })}
                        preventScrollReset
                        className="flex items-center gap-1.5 rounded-full bg-house py-0.5 pr-3 pl-0.5 text-sm hover:text-brass hover:shadow-glow-soft"
                      >
                        <Avatar name={name} className="size-6 text-[0.625rem]" />
                        <span className="truncate">{name}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              {visit.note && <p className="mt-1 text-sm">{visit.note}</p>}
              <div className="mt-1 -ml-2 flex flex-wrap gap-1">
                <Link
                  to={links.edit({ kind: 'visit', id: visit.id })}
                  preventScrollReset
                  className={quietButton}
                  aria-label={`Edit visit on ${date}`}
                >
                  Edit
                </Link>
                <DeleteButton
                  kind="visit"
                  id={visit.id}
                  what={`visit on ${date}`}
                  onDeleted={() => handleDeleted(visit.id)}
                />
              </div>
            </li>
          )
        })}
      </ul>
      <Familiar film={film} />
    </div>
  )
}

/** People in this film you've also seen in another. */
function Familiar({ film }: { film: FilmSeen }) {
  const [params] = useSearchParams()
  const people = usePeople()
  const films = useFilms()
  const faces = facesOf(people.data ?? [], films.data ?? [])
    .filter((face) => face.parts.length > 1)
    .filter((face) => face.parts.some((part) => part.film.tmdb_id === film.tmdb_id))
    .toSorted(byFilms)
  if (faces.length === 0) return null
  return (
    <>
      <h2 className="mt-5 font-display text-2xl font-bold">Familiar faces</h2>
      <ul aria-label="Familiar faces" className="mt-3 grid grid-cols-3 gap-3">
        {faces.map((face) => (
          <li key={face.id}>
            <Link
              to={withParams(params, { film: null, person: face.id })}
              preventScrollReset
              className="group block text-sm leading-tight"
            >
              <Portrait
                name={face.name}
                url={face.photo}
                className="w-full transition-[scale,box-shadow] duration-200 group-hover:scale-103 group-hover:shadow-glow"
              />
              <span className="mt-1.5 block font-semibold">{face.name}</span>
              <span className="block text-dim">{plural(face.parts.length, 'film')}</span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  )
}

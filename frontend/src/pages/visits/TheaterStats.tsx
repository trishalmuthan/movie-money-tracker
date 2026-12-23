import type { ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import { useChains } from '../../api/chains'
import type { FilmSeen } from '../../api/films'
import { RadioGroup } from '../../components/RadioGroup'
import { longDate, shortDate, yearsOf } from '../../lib/dates'
import { habitsOf, usualDay, WEEKDAYS, type Habits } from '../../lib/habits'
import { withParams } from '../../lib/params'
import { plural } from '../../lib/plural'

const ALL = 'all'
const TALLEST = 140 // px
const PARTIES = ['Just you', 'You and one guest', 'You and two guests', 'You and three or more']

type TheaterStatsProps = { films: FilmSeen[] }

/** When you go to the theater, where, who with and how often. */
export function TheaterStats({ films }: TheaterStatsProps) {
  const [params, setParams] = useSearchParams()
  const years = yearsOf(films.flatMap((film) => film.log.map((visit) => visit.date)))
  const year = years.find((y) => y === params.get('year')) ?? null
  const habits = habitsOf(films, year)
  const usual = usualDay(habits.weekdays)
  // A day can lead by one visit; it takes a real share to be called yours.
  const strong = usual !== null && habits.weekdays[usual] >= habits.visits * 0.3
  const period = year ? ` in ${year}` : ''
  return (
    <section>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <h1 className="font-display text-4xl leading-none font-bold md:text-[2.75rem]">
            {!strong
              ? `${plural(habits.visits, 'theater visit')}${period}`
              : `${WEEKDAYS[usual]} is your theater day`}
          </h1>
          <p className="mt-2 text-dim">
            {usual === null
              ? 'No one day stands out yet.'
              : strong
                ? `${habits.weekdays[usual]} of your ${plural(habits.visits, 'visit')}${period}`
                : `Most often on a ${WEEKDAYS[usual]}: ${habits.weekdays[usual]} of ${habits.visits}`}
          </p>
        </div>
        <RadioGroup
          label="Year"
          hideLabel
          value={year ?? ALL}
          options={[...years.map((value) => ({ value, label: value })), { value: ALL, label: 'All time' }]}
          onChange={(value) =>
            setParams((current) => withParams(current, { year: value === ALL ? null : value }))
          }
        />
      </div>
      <div key={year} className="grid gap-4 md:grid-cols-2">
        <Card title="Which day you go">
          <Week counts={habits.weekdays} />
        </Card>
        <Card title="Where you go">
          <Theaters habits={habits} />
        </Card>
        <Card title={partyTitle(habits)}>
          <Parties habits={habits} />
        </Card>
        <Card title={habits.every === null ? 'How often you go' : often(habits.every)}>
          <Gap gap={habits.longestGap} />
        </Card>
      </div>
    </section>
  )
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-lg bg-house-raised/80 p-5">
      <h2 className="mb-4 font-display text-2xl leading-tight font-bold text-balance">{title}</h2>
      {children}
    </section>
  )
}

function Week({ counts }: { counts: number[] }) {
  const most = Math.max(1, ...counts)
  return (
    <ul className="grid grid-cols-7 items-end gap-1.5 text-center">
      {counts.map((count, day) => (
        <li key={day}>
          <span className="sr-only">{`${WEEKDAYS[day]}: ${plural(count, 'visit')}`}</span>
          <span aria-hidden>
            <span
              className={`block font-display text-xl leading-none font-bold tabular-nums ${count === 0 ? 'text-dim' : ''}`}
            >
              {count}
            </span>
            <span
              className={`mx-auto mt-1.5 block w-full max-w-12 animate-reveal rounded-t ${count === most ? 'bg-screen' : 'bg-dim/45'}`}
              style={{ height: Math.max(2, (count / most) * TALLEST), animationDelay: `${day * 45}ms` }}
            />
            <span className="block border-t border-line pt-1.5 text-sm text-dim">
              {WEEKDAYS[day].slice(0, 3)}
            </span>
          </span>
        </li>
      ))}
    </ul>
  )
}

function Theaters({ habits }: { habits: Habits }) {
  const chains = useChains()
  return (
    <ul className="space-y-5">
      {habits.theaters.map(({ chainId, visits, usual, first, last }, i) => (
        <li key={chainId}>
          <Bar
            label={chains.data?.find((chain) => chain.id === chainId)?.name ?? 'Theater'}
            count={visits}
            of={habits.visits}
            lead={i === 0}
          />
          <p className="mt-1.5 text-sm text-dim">
            {usual !== null && `Most often on a ${WEEKDAYS[usual]}. `}
            {first === last ? longDate(first) : `First ${longDate(first)}, latest ${longDate(last)}`}
          </p>
        </li>
      ))}
    </ul>
  )
}

function Parties({ habits: { parties, visits, guests } }: { habits: Habits }) {
  const most = Math.max(...parties)
  const came = [
    guests.paidFor > 0 && `${plural(guests.paidFor, 'guest ticket')} from you`,
    guests.ownWay > 0 && `${plural(guests.ownWay, 'guest')} who paid their own way`,
  ].filter(Boolean)
  return (
    <>
      <ul className="space-y-3">
        {parties.map((count, i) => (
          <li key={PARTIES[i]}>
            <Bar label={PARTIES[i]} count={count} of={visits} lead={count === most} />
          </li>
        ))}
      </ul>
      {came.length > 0 && <p className="mt-4 text-sm text-dim">{came.join(', ')}</p>}
    </>
  )
}

/** A named share of your visits. */
function Bar({ label, count, of, lead }: { label: string; count: number; of: number; lead: boolean }) {
  return (
    <>
      <p className="flex items-baseline justify-between gap-4">
        <span>{label}</span>
        <span className={`font-semibold tabular-nums ${count === 0 ? 'text-dim' : ''}`}>
          {plural(count, 'visit')}
        </span>
      </p>
      <div aria-hidden className="mt-1.5 h-2.5 rounded-r bg-house">
        <div
          className={`h-full origin-left animate-fill rounded-r ${lead ? 'bg-screen' : 'bg-dim/45'}`}
          style={{ width: `${(count / of) * 100}%` }}
        />
      </div>
    </>
  )
}

function Gap({ gap }: { gap: Habits['longestGap'] }) {
  if (!gap) return <p className="text-dim">One more visit and you'll see how often you go.</p>
  if (gap.days === 0) return <p>All on the same day.</p>
  const sameYear = gap.from.slice(0, 4) === gap.to.slice(0, 4)
  return (
    <>
      <p className="font-display text-5xl leading-none font-bold tabular-nums">{plural(gap.days, 'day')}</p>
      <p className="mt-2 text-sm text-dim">
        Your longest break, from {sameYear ? shortDate(gap.from) : longDate(gap.from)} to {longDate(gap.to)}
      </p>
    </>
  )
}

function partyTitle({ parties, visits }: Habits): string {
  const together = visits - parties[0]
  if (together === 0) return 'You always go alone'
  if (together === visits) return 'You always have company'
  return `You have company ${Math.round((together / visits) * 100)}% of the time`
}

function often(every: number): string {
  const days = Math.round(every)
  return days <= 1 ? 'You go about once a day' : `You go about every ${days} days`
}

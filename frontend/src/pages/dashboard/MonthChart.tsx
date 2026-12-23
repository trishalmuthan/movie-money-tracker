import { useId, type CSSProperties } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useActivity } from '../../api/activity'
import type { YearFigures } from '../../api/dashboard'
import { secondaryButton } from '../../components/buttons'
import { Glow } from '../../components/Glow'
import { Poster } from '../../components/Poster'
import { leftBank, type ActivityEntry } from '../../lib/activity'
import { monthLabel, todayIso } from '../../lib/dates'
import { useLogLinks } from '../../lib/logLinks'
import { formatCents, formatDollars } from '../../lib/money'
import { scrollBehavior } from '../../lib/motion'
import { withParams } from '../../lib/params'
import { plural } from '../../lib/plural'
import { describeSpending, outgoing, spendingParts } from '../../lib/spending'

type Month = YearFigures['months'][number]

const LONGEST_BAR = 68 // px

/** Start at the newest month when there are too many to fit. */
const scrollToEnd = (element: HTMLElement | null) => {
  if (element) element.scrollLeft = element.scrollWidth
}

const columnId = (month: string) => `month-${month}`

/** Bring a month's column into view, from elsewhere on the page. */
export function showMonth(month: string) {
  const column = document.getElementById(columnId(month))
  column?.scrollIntoView({ block: 'center', inline: 'nearest', behavior: scrollBehavior() })
  column?.focus({ preventScroll: true })
}

type MonthChartProps = {
  months: Month[]
  movies: number
  picked: string | undefined
  onPick: (month: string) => void
}

/** A column per month: a poster for each movie above the line, what the month cost below it. */
export function MonthChart({ months, movies, picked, onPick }: MonthChartProps) {
  const headingId = useId()
  const activity = useActivity({})

  const entries = activity.data ?? []
  const inMonth = (month: string) => entries.filter((e) => e.date.startsWith(month))
  const chosen =
    months.find((m) => m.month === picked) ?? months.findLast((m) => m.movies > 0) ?? months.at(-1)!

  // Many months, or a very busy one, get smaller posters and a tighter stack.
  const crowded = months.length > 12
  const tallest = Math.max(1, ...months.map((m) => m.movies))
  const step = tallest === 1 ? 0 : Math.min(0.38, 1.9 / (tallest - 1))
  const size = {
    '--step': step,
    '--stack': `calc(var(--poster) * ${1.5 + step * (tallest - 1)})`,
  } as CSSProperties
  const biggest = Math.max(1, ...months.map((m) => outgoing(m.spending)))

  return (
    <section aria-labelledby={headingId} className="mt-9">
      <Glow url={inMonth(chosen.month).find((e) => e.poster_url)?.poster_url} />
      <div className="flex items-baseline justify-between gap-4">
        <h2 id={headingId} className="font-display text-2xl font-bold">
          {plural(movies, 'visit')} and what each month cost
        </h2>
        <p className="hidden text-sm text-dim md:block">Pick a month to see what's in it</p>
      </div>
      <div ref={scrollToEnd} className="mt-3 overflow-x-auto p-0.5">
        <div
          style={size}
          className={`grid auto-cols-[minmax(var(--least),1fr)] grid-flow-col ${
            crowded
              ? '[--least:15px] [--poster:13px] md:[--least:46px] md:[--poster:40px]'
              : '[--least:26px] [--poster:24px] md:[--least:60px] md:[--poster:58px]'
          }`}
        >
          {months.map((month, column) => (
            <MonthColumn
              key={month.month}
              delay={column * Math.min(45, 540 / months.length)}
              month={month}
              visits={inMonth(month.month).filter((e) => e.kind === 'visit')}
              biggest={biggest}
              pressed={month === chosen}
              crowded={crowded}
              onPick={() => onPick(month.month)}
            />
          ))}
        </div>
      </div>
      <MonthDetail key={chosen.month} month={chosen} entries={inMonth(chosen.month)} loading={activity.isPending} />
    </section>
  )
}

type MonthColumnProps = {
  month: Month
  delay: number // ms, so the months arrive left to right
  visits: ActivityEntry[]
  biggest: number
  pressed: boolean
  crowded: boolean
  onPick: () => void
}

function MonthColumn({ month, delay, visits, biggest, pressed, crowded, onPick }: MonthColumnProps) {
  const name = monthLabel(month.month)
  const parts = spendingParts(month.spending).filter((part) => part.amount > 0)
  const summary = `${name}: ${describeMovies(month.movies)}, ${formatCents(month.spent)} spent`
  const split = describeSpending(month.spending)
  return (
    <button
      type="button"
      id={columnId(month.month)}
      aria-pressed={pressed}
      aria-label={split ? `${summary}. ${split}` : summary}
      title={split || undefined}
      onClick={onPick}
      className="group grid min-w-0 cursor-pointer transition-[background-color,box-shadow] duration-300 grid-rows-[var(--stack)_auto_6rem] rounded-md pt-2 hover:bg-house-raised/60 aria-pressed:bg-house-raised aria-pressed:inset-ring aria-pressed:inset-ring-brass/70"
    >
      <span className="flex flex-col items-center justify-end">
        {visits.toReversed().map((visit, index) => (
          <Poster
            key={visit.id}
            url={visit.poster_url}
            style={{ animationDelay: `${delay + index * 60}ms` }}
            className={`w-(--poster) animate-drop transition-transform duration-200 group-hover:-translate-y-1 shadow-[0_-2px_0_var(--color-house)] ${
              index > 0 ? 'mt-[calc(var(--poster)*(var(--step)-1.5))]' : ''
            }`}
          />
        ))}
      </span>
      <span
        className={`border-t border-line pt-1.5 text-sm ${pressed ? 'text-screen' : 'text-dim'}`}
      >
        <span className="md:hidden">{name[0]}</span>
        <span className="hidden md:inline">{name.slice(0, 3)}</span>
      </span>
      <span className="flex flex-col items-center gap-0.5 pt-1.5">
        {parts.map((part) => (
          <span
            key={part.key}
            data-part={part.key}
            className={`min-h-0.5 w-3 shrink-0 origin-top animate-pour md:w-5.5 ${part === parts.at(-1) ? 'rounded-b' : ''} ${part.color}`}
            style={{
              height: (part.amount / biggest) * LONGEST_BAR,
              animationDelay: `${delay + 200}ms`,
            }}
          />
        ))}
        <span
          className={`font-display text-xs leading-none font-semibold tabular-nums md:text-base ${
            month.spent === 0 ? 'text-dim' : ''
          }`}
        >
          {!crowded && (
            <span className="md:hidden">{formatDollars(month.spent)}</span>
          )}
          <span className="hidden md:inline">{formatCents(month.spent)}</span>
        </span>
      </span>
    </button>
  )
}

const describeMovies = (movies: number) => (movies === 0 ? 'No visits' : plural(movies, 'visit'))

type MonthDetailProps = { month: Month; entries: ActivityEntry[]; loading: boolean }

function MonthDetail({ month, entries, loading }: MonthDetailProps) {
  const headingId = useId()
  const [params] = useSearchParams()
  const links = useLogLinks()
  const visits = entries.filter((e) => e.kind === 'visit')
  const money = entries.filter((e) => leftBank(e) && e.amount !== 0)
  return (
    <section
      aria-labelledby={headingId}
      className="mt-3 grid gap-x-8 gap-y-4 rounded-lg bg-house-raised/80 p-4 md:grid-cols-[11rem_1.7fr_1fr] md:px-5"
    >
      <div>
        <h3 id={headingId} className="font-display text-2xl leading-tight font-bold">
          {monthLabel(month.month)}
        </h3>
        <p className="mt-1 text-sm text-dim">
          {describeMovies(month.movies)}, {formatCents(month.spent)} spent
        </p>
        {month.movies > 0 && month.month < todayIso().slice(0, 7) && (
          <Link to={`/recap/${month.month}`} className={`mt-3 inline-block ${secondaryButton}`}>
            Play recap
          </Link>
        )}
      </div>
      {loading ? (
        <p className="text-dim">Loading…</p>
      ) : (
        <>
          <ul className="flex animate-reveal flex-wrap gap-3">
            {visits.map((visit) => (
              <li key={visit.id} className="w-20 text-sm leading-tight">
                <Link to={withParams(params, { film: visit.id })} preventScrollReset className="block">
                  <Poster url={visit.poster_url} className="mb-1.5 w-14 transition-transform duration-200 hover:scale-110 hover:-rotate-2" />
                  {visit.description}
                </Link>
              </li>
            ))}
          </ul>
          {money.length === 0 ? (
            <p className="text-dim">No money left your bank this month.</p>
          ) : (
            <ul className="animate-reveal">
              {money.map((entry) => (
                <li
                  key={`${entry.kind}-${entry.id}`}
                  className="flex justify-between gap-4 py-0.5"
                >
                  <Link
                    to={links.edit(entry)}
                    preventScrollReset
                    className="underline decoration-line underline-offset-4 hover:text-brass hover:decoration-brass"
                  >
                    {entry.description}
                  </Link>
                  <span className="tabular-nums">{formatCents(entry.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  )
}

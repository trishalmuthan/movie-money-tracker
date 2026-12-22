import { useId, type ReactNode } from 'react'
import { Link } from 'react-router'
import type { YearFigures } from '../api/dashboard'
import { isCurrentYear, monthLabel } from '../lib/dates'
import { formatCents } from '../lib/money'

type Month = YearFigures['months'][number]
type Spending = Month['spending']
type PartKey = 'gift_cards' | 'subscription' | 'tickets'

// Checked for colour blindness and contrast against the page background.
const PARTS: { key: PartKey; label: string; color: string }[] = [
  { key: 'gift_cards', label: 'Gift cards', color: 'bg-chart-cards' },
  { key: 'subscription', label: 'Subscription', color: 'bg-chart-fees' },
  { key: 'tickets', label: 'Tickets', color: 'bg-chart-tickets' },
]

const amounts = (spending: Spending): Record<PartKey, number> => ({
  gift_cards: spending.gift_cards,
  subscription: spending.subscription,
  tickets: spending.my_tickets + spending.guest_tickets,
})

const outgoing = (month: Month) => month.spent - month.spending.refunds

/** One bar per month. Everything a bar shows is also written beside it, so nothing needs colour or hovering. */
export function MonthlySpending({ months }: { months: Month[] }) {
  const headingId = useId()
  const longest = Math.max(...months.map(outgoing))
  return (
    <section aria-labelledby={headingId} className="mt-14">
      <Heading id={headingId}>By month</Heading>
      <ul aria-label="Colours" className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-dim">
        {PARTS.map((part) => (
          <li key={part.key} className="flex items-center gap-2">
            <span aria-hidden className={`size-3 rounded-sm ${part.color}`} />
            {part.label}
          </li>
        ))}
      </ul>
      <ol className="mt-4 divide-y divide-velvet/50 border-y border-velvet/50">
        {months.map((month) => (
          <li key={month.month}>
            <MonthRow month={month} longest={longest} />
          </li>
        ))}
      </ol>
    </section>
  )
}

function MonthRow({ month, longest }: { month: Month; longest: number }) {
  const parts = amounts(month.spending)
  const shown = PARTS.filter((part) => parts[part.key] > 0)
  const name = monthLabel(month.month)
  return (
    <Link
      to={`/activity?month=${month.month}`}
      className="grid grid-cols-[2.5rem_1fr_4.5rem] items-center gap-x-3 py-3 hover:bg-house-raised"
    >
      <span>
        <span aria-hidden>{name.slice(0, 3)}</span>
        <span className="sr-only">{name}</span>
      </span>
      <span aria-hidden className="flex h-4 gap-0.5">
        {shown.map((part) => (
          <span
            key={part.key}
            data-part={part.key}
            className={`min-w-0.5 last:rounded-r ${part.color}`}
            style={{ width: `${(parts[part.key] / longest) * 100}%` }}
          />
        ))}
      </span>
      <span className={`money text-right text-xl leading-none ${month.spent === 0 ? 'text-dim' : ''}`}>
        {formatCents(month.spent)}
      </span>
      <span className="col-start-2 col-end-4 mt-1 text-sm text-dim">{describe(month, parts)}</span>
    </Link>
  )
}

/** "3 movies. Gift cards $40.00, subscription $5.99" */
function describe(month: Month, parts: Record<PartKey, number>): string {
  const movies = month.movies === 0 ? 'No movies' : `${month.movies} movie${month.movies === 1 ? '' : 's'}`
  const spent = PARTS.filter((part) => parts[part.key] > 0).map(
    (part) => `${part.label.toLowerCase()} ${formatCents(parts[part.key])}`,
  )
  if (month.spending.refunds < 0) spent.push(`refunds ${formatCents(month.spending.refunds)}`)
  if (spent.length === 0) return movies
  const list = spent.join(', ')
  return `${movies}. ${list[0].toUpperCase()}${list.slice(1)}`
}

const ROWS: { label: string; value: (year: YearFigures) => string; total?: boolean }[] = [
  { label: 'Gift cards', value: (y) => formatCents(y.spending.gift_cards) },
  { label: 'Subscription', value: (y) => formatCents(y.spending.subscription) },
  { label: 'My tickets', value: (y) => formatCents(y.spending.my_tickets) },
  { label: 'Guest tickets', value: (y) => formatCents(y.spending.guest_tickets) },
  { label: 'Refunds', value: (y) => formatCents(y.spending.refunds) },
  { label: 'Spent', value: (y) => formatCents(y.spent), total: true },
  { label: 'Movies', value: (y) => String(y.movies) },
  {
    label: 'Cost per movie',
    value: (y) => (y.cost_per_movie === null ? '—' : formatCents(y.cost_per_movie)),
  },
]

/** Where the money went, one column per year, newest first. */
export function YearByYear({ years }: { years: YearFigures[] }) {
  const headingId = useId()
  return (
    <section className="mt-14">
      <Heading id={headingId}>Year by year</Heading>
      <p className="mt-2 max-w-prose text-sm text-dim">
        Subscription is only the fees your bank paid. Fees paid by gift card were spent when you bought the card.
      </p>
      <div className="mt-4 overflow-x-auto">
        <table aria-labelledby={headingId} className="w-full max-w-2xl tabular-nums">
          <thead>
            <tr className="border-b border-velvet text-sm text-dim">
              <td />
              {years.map((y) => (
                <th key={y.year} scope="col" className="py-2 pl-4 text-right font-normal">
                  {y.year}
                  {isCurrentYear(y.year) && ' so far'}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ROWS.map((row) => (
              <tr key={row.label} className={row.total ? 'border-y border-velvet font-semibold' : ''}>
                <th scope="row" className={`py-2 text-left ${row.total ? '' : 'font-normal'}`}>
                  {row.label}
                </th>
                {years.map((y) => (
                  <td key={y.year} className="py-2 pl-4 text-right">
                    {row.value(y)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function Heading({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h2 id={id} className="font-display text-3xl font-bold">
      {children}
    </h2>
  )
}

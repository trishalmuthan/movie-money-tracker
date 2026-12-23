import { useId } from 'react'
import { useBreakEven, type PlanMonth } from '../../api/breakEven'
import { TicketStub } from '../../components/TicketStub'
import { monthLabel } from '../../lib/dates'
import { formatCents } from '../../lib/money'
import { plural } from '../../lib/plural'

const paidOff = (month: PlanMonth) => month.more_needed === 0

type PlanPayoffProps = {
  year: number | null
  /** The month picked on the chart further down, and how to pick another. */
  picked: string | undefined
  onPick: (month: string) => void
}

/** Whether the subscription is worth its price: this month as tickets, and how past months went. */
export function PlanPayoff({ year, picked, onPick }: PlanPayoffProps) {
  const headingId = useId()
  const { data } = useBreakEven()
  const months = (data ?? []).filter((m) => year === null || m.month.startsWith(String(year)))
  if (months.length === 0) return null
  const ongoing = months.filter((m) => m.ongoing)
  const past = months.filter((m) => !m.ongoing).toReversed()
  const record = `${past.filter(paidOff).length} of ${plural(past.length, 'month')}`
  return (
    <section aria-labelledby={headingId} className="rounded-lg bg-house-raised/80 p-5">
      <h2 id={headingId} className={ongoing.length > 0 ? 'sr-only' : 'font-display text-2xl leading-tight font-bold'}>
        {ongoing.length > 0 ? 'Is your subscription worth it?' : `Your subscription paid off in ${record}`}
      </h2>
      {ongoing.map((month) => (
        <ThisMonth key={month.chain_id} month={month} />
      ))}
      {past.length > 0 && (
        <div className={ongoing.length > 0 ? 'mt-5 border-t border-line pt-4' : 'mt-3'}>
          {ongoing.length > 0 && <p className="mb-2 text-sm text-dim">Paid off in {record} before this</p>}
          <ul className="flex flex-wrap gap-1">
            {past.map((month) => (
              <PastMonth
                key={`${month.month}-${month.chain_id}`}
                month={month}
                pressed={month.month === picked}
                onPick={() => onPick(month.month)}
              />
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}

function ThisMonth({ month }: { month: PlanMonth }) {
  const { chain_name: chain, more_needed: more } = month
  return (
    <div className="not-first-of-type:mt-6">
      <h3 className="font-display text-2xl leading-tight font-bold text-balance">
        {more === 0
          ? `${chain} has paid for itself this month`
          : `${plural(more, 'more visit')} and ${chain} pays for itself this month`}
      </h3>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {Array.from({ length: month.movies + more }, (_, i) => (
          <TicketStub key={i} used={i < month.movies} delay={i * 70} className="w-14" />
        ))}
      </div>
      <p className="mt-3 text-sm text-dim">
        {month.movies === 0 ? 'No visits yet' : `${plural(month.movies, 'visit')}, worth ${formatCents(month.worth)}`}
        {' '}against the {formatCents(month.fee)} fee
      </p>
    </div>
  )
}

type PastMonthProps = { month: PlanMonth; pressed: boolean; onPick: () => void }

function PastMonth({ month, pressed, onPick }: PastMonthProps) {
  const name = monthLabel(month.month)
  const label = `${name}, ${month.chain_name}: ${plural(month.movies, 'visit')}, ${
    paidOff(month) ? 'paid off' : `${month.more_needed} short`
  }`
  return (
    <li>
      <button
        type="button"
        title={label}
        aria-label={label}
        aria-pressed={pressed}
        onClick={onPick}
        className={`grid h-10 w-9 cursor-pointer place-content-center rounded-sm border text-center leading-none hover:scale-110 hover:text-screen hover:shadow-glow aria-pressed:border-solid aria-pressed:border-brass aria-pressed:text-screen aria-pressed:shadow-glow-soft ${
          paidOff(month) ? 'border-brass/60 bg-brass/20 text-screen' : 'border-dashed border-line text-dim'
        }`}
      >
        <span className="text-[0.6875rem]">{name.slice(0, 3)}</span>
        <span className="mt-0.5 font-display text-base leading-none font-bold">{month.movies}</span>
      </button>
    </li>
  )
}

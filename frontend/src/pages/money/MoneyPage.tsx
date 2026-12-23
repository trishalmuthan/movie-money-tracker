import { useId, useMemo } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router'
import { useActivity } from '../../api/activity'
import { useChains } from '../../api/chains'
import { errorMessage } from '../../api/errors'
import { secondaryButton } from '../../components/buttons'
import { ErrorText } from '../../components/ErrorText'
import { Money } from '../../components/Money'
import { Page } from '../../components/Page'
import { RadioGroup } from '../../components/RadioGroup'
import { MONEY_TYPES, cashOut, moneyType, movedMoney, type ActivityEntry, type MoneyType } from '../../lib/activity'
import { monthLabel } from '../../lib/dates'
import { useLogLinks } from '../../lib/logLinks'
import { formatCents } from '../../lib/money'
import { withParams } from '../../lib/params'
import { partColor } from '../../lib/spending'
import { MoneyTable } from './MoneyTable'

const TITLE = 'Money'
const ALL = 'all'

const KIND_TO_TYPE: Record<string, MoneyType> = {
  visit: 'tickets',
  fee: 'subscription',
  gift_card: 'gift_cards',
  credit: 'refunds',
}

/** Money took over from Activity, so its links, filters included, land here. */
export function ActivityRedirect() {
  const [params] = useSearchParams()
  const type = KIND_TO_TYPE[params.get('kind') ?? '']
  return <Navigate to={`/money${withParams(params, { kind: null, type: type ?? null })}`} replace />
}

/** Every time money left your bank, or came back. */
export function MoneyPage() {
  const activity = useActivity({})
  if (activity.isPending) return <Page title={TITLE} intro="Loading…" />
  if (activity.isError) {
    return (
      <Page title={TITLE}>
        <ErrorText>{errorMessage(activity.error)}</ErrorText>
      </Page>
    )
  }
  if (activity.data.length === 0) {
    return (
      <Page title={TITLE} intro="Nothing logged yet. What you spend will show up here.">
        <AddLinks />
      </Page>
    )
  }
  return <Spending entries={activity.data} />
}

function AddLinks() {
  const links = useLogLinks()
  return (
    <div className="flex flex-wrap gap-2">
      <Link to={links.log('gift-card')} preventScrollReset className={secondaryButton}>
        Add a gift card
      </Link>
      <Link to={links.log('refund')} preventScrollReset className={secondaryButton}>
        Add a refund
      </Link>
    </div>
  )
}

/** Something with no bank money in it that you might still want to change. Free visits live in Films. */
const isQuiet = (entry: ActivityEntry) => !movedMoney(entry) && entry.payment_source !== 'free'

function Spending({ entries }: { entries: ActivityEntry[] }) {
  const [params, setParams] = useSearchParams()
  const chains = useChains()
  const chainNames = useMemo(
    () => new Map((chains.data ?? []).map((c) => [c.id, c.name])),
    [chains.data],
  )

  // Newest first, with no gaps: the same years the dashboard offers.
  const [newest, oldest] = [entries[0], entries.at(-1)!].map((e) => Number(e.date.slice(0, 4)))
  const years = Array.from({ length: newest - oldest + 1 }, (_, i) => String(newest - i))

  const month = params.get('month')
  const chain = params.get('chain')
  const wanted = month?.slice(0, 4) ?? params.get('year')
  const period = wanted === ALL || years.includes(wanted ?? '') ? wanted! : years[0]
  const type = MONEY_TYPES.find((t) => t.value === params.get('type'))?.value
  const showQuiet = params.get('quiet') === '1'

  const { totals, rows, quietCount } = useMemo(() => {
    const inScope = entries.filter(
      (e) =>
        (month ? e.date.startsWith(month) : period === ALL || e.date.startsWith(period)) &&
        (!chain || String(e.chain_id) === chain),
    )
    const ofType = inScope.filter((e) => !type || moneyType(e) === type)
    return {
      totals: {
        everything: cashOut(inScope),
        ...Object.fromEntries(
          MONEY_TYPES.map((t) => [t.value, cashOut(inScope.filter((e) => moneyType(e) === t.value))]),
        ),
      } as Record<MoneyType | 'everything', number>,
      rows: ofType.filter((e) => movedMoney(e) || (showQuiet && isQuiet(e))),
      quietCount: ofType.filter(isQuiet).length,
    }
  }, [entries, month, period, chain, type, showQuiet])

  const set = (changes: Record<string, string | null>) =>
    setParams((current) => withParams(current, changes), { preventScrollReset: true })
  const only = [month && monthLabel(month), chain && chainNames.get(Number(chain))].filter(Boolean)

  return (
    <section>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto font-display text-4xl leading-none font-bold md:text-[2.75rem]">
          {TITLE}
        </h1>
        <AddLinks />
        <RadioGroup
          label="Show"
          hideLabel
          value={period}
          options={[...years.map((y) => ({ value: y, label: y })), { value: ALL, label: 'All time' }]}
          onChange={(year) => set({ year, month: null })}
        />
      </div>
      {only.length > 0 && (
        <p className="mt-4 text-dim">
          Showing {only.join(', ')} only.{' '}
          <Link
            to={withParams(params, { month: null, chain: null, type: null })}
            className="text-link"
          >
            Show everything
          </Link>
        </p>
      )}
      <Totals totals={totals} type={type} onType={(value) => set({ type: value ?? null })} />
      {rows.length === 0 ? (
        <p className="mt-6">No bank money moved here.</p>
      ) : (
        <MoneyTable rows={rows} chainNames={chainNames} withYear={period === ALL} />
      )}
      {quietCount > 0 && (
        <label className="mt-5 flex w-fit cursor-pointer items-center gap-2 text-sm text-dim hover:text-screen">
          <input
            type="checkbox"
            className="size-4 accent-brass"
            checked={showQuiet}
            onChange={(e) => set({ quiet: e.target.checked ? '1' : null })}
          />
          Show {quietCount} more that didn't touch your bank
        </label>
      )}
    </section>
  )
}

type TotalsProps = {
  totals: Record<MoneyType | 'everything', number>
  type: MoneyType | undefined
  onType: (type: MoneyType | undefined) => void
}

/** The totals, which are also the filter: pick one to list just that. */
function Totals({ totals, type, onType }: TotalsProps) {
  const name = useId()
  const tiles = [{ value: undefined, label: 'Everything' }, ...MONEY_TYPES]
  return (
    <fieldset className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-5 md:gap-2.5">
      <legend className="sr-only">Totals by type</legend>
      {tiles.map((tile) => {
        const amount = totals[tile.value ?? 'everything']
        const color = tile.value && partColor(tile.value)
        return (
          <label
            key={tile.label}
            className="cursor-pointer rounded-lg border border-transparent bg-house-raised px-4 py-3 hover:border-brass/50 hover:shadow-glow-soft has-checked:border-brass has-checked:shadow-glow-soft has-focus-visible:outline-2 has-focus-visible:outline-brass max-sm:first-of-type:col-span-2"
          >
            <input
              type="radio"
              name={name}
              aria-label={`${tile.label} ${formatCents(amount)}`}
              checked={type === tile.value}
              onChange={() => onType(tile.value)}
              className="sr-only"
            />
            <span aria-hidden className="flex items-center gap-1.5 text-sm text-dim">
              {color && <span className={`size-2.5 rounded-xs ${color}`} />}
              {tile.label}
            </span>
            <span aria-hidden className="mt-1 block font-display text-3xl leading-none font-semibold tabular-nums">
              <Money cents={amount} />
            </span>
          </label>
        )
      })}
    </fieldset>
  )
}

import type { ReactNode } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router'
import { useDashboard, type Dashboard, type Figures } from '../api/dashboard'
import { errorMessage } from '../api/errors'
import { Page } from '../components/Page'
import { RadioGroup } from '../components/RadioGroup'
import { isCurrentYear } from '../lib/dates'
import { formatCents } from '../lib/money'
import { MonthlySpending, YearByYear } from './DashboardCharts'

const TITLE = 'Dashboard'
const ALL = 'all'

/** What your moviegoing costs, for one year or all time. The choice lives in the URL. */
export function DashboardPage() {
  const [params, setParams] = useSearchParams()
  const dashboard = useDashboard()

  // Activity used to be the home page, so its filtered links may still point here.
  if (['kind', 'chain', 'month'].some((filter) => params.has(filter))) {
    return <Navigate to={`/activity?${params}`} replace />
  }
  if (dashboard.isPending) return <Page title={TITLE} intro="Loading…" />
  if (dashboard.isError) {
    return (
      <Page title={TITLE}>
        <p role="alert" className="text-warn">
          {errorMessage(dashboard.error)}
        </p>
      </Page>
    )
  }
  if (dashboard.data.years.length === 0) return <GettingStarted />
  return (
    <Page title={TITLE}>
      <Overview
        data={dashboard.data}
        period={params.get('year')}
        onPeriod={(year) => setParams({ year })}
      />
    </Page>
  )
}

function GettingStarted() {
  const link = 'text-brass underline underline-offset-4'
  return (
    <Page title={TITLE} intro="What your moviegoing costs will show up here.">
      <ul className="flex flex-col gap-3">
        <li>
          <Link to="/import" className={link}>
            Import your sheet
          </Link>{' '}
          to bring in your history
        </li>
        <li>
          <Link to="/visits/new" className={link}>
            Log a visit
          </Link>
        </li>
        <li>
          <Link to="/gift-cards/new" className={link}>
            Add a gift card
          </Link>
        </li>
      </ul>
    </Page>
  )
}

type OverviewProps = {
  data: Dashboard
  period: string | null
  onPeriod: (period: string) => void
}

function Overview({ data, period, onPeriod }: OverviewProps) {
  // Newest first; a year the URL names that has no entries falls back to the latest.
  const year = data.years.find((y) => String(y.year) === period) ?? data.years[0]
  const allTime = period === ALL
  return (
    <>
      <RadioGroup
        label="Show"
        value={allTime ? ALL : String(year.year)}
        options={[
          ...data.years.map((y) => ({ value: String(y.year), label: String(y.year) })),
          { value: ALL, label: 'All time' },
        ]}
        onChange={onPeriod}
      />
      <FigureList
        figures={allTime ? data.all_time : year}
        spentLabel={allTime ? 'Spent, all time' : spentIn(year.year)}
      />
      {!allTime && <MonthlySpending months={year.months} />}
      <YearByYear years={data.years} />
    </>
  )
}

function spentIn(year: number): string {
  return `Spent in ${year}${isCurrentYear(year) ? ' so far' : ''}`
}

const orDash = (cents: number | null) => (cents === null ? '—' : formatCents(cents))

function FigureList({ figures, spentLabel }: { figures: Figures; spentLabel: string }) {
  const { movies, tickets } = figures
  return (
    <dl className="mt-10">
      <div>
        <dt className="text-dim">{spentLabel}</dt>
        <dd className="money text-7xl leading-none md:text-8xl">{formatCents(figures.spent)}</dd>
        <dd className="mt-3 max-w-prose text-sm text-dim">
          Money that left your bank: gift cards you bought, and fees and tickets you paid for directly, minus
          refunds.
        </dd>
      </div>
      <div className="mt-10 grid grid-cols-2 gap-x-6 gap-y-8 border-t border-velvet pt-8 md:grid-cols-3">
        <Figure label="Movies" value={String(movies)} plain>
          {tickets === movies ? 'All just you' : `${tickets} tickets, with guests`}
        </Figure>
        <Figure label="Cost per movie" value={orDash(figures.cost_per_movie)}>
          Your subscription and your own tickets, after gift card discounts
        </Figure>
        <Figure label="Cost per ticket" value={orDash(figures.cost_per_ticket)}>
          Everything you spent, divided by every ticket
        </Figure>
        <Figure label="Saved vs. full price" value={formatCents(figures.saved_vs_full_price)}>
          {figures.saved_vs_full_price < 0
            ? 'Full-price tickets would have cost less'
            : 'Compared with a full-price ticket for each movie'}
        </Figure>
        <Figure label="Gift card discounts" value={formatCents(figures.gift_card_discounts)}>
          What your cards were worth, minus what you paid
        </Figure>
      </div>
    </dl>
  )
}

type FigureProps = { label: string; value: string; plain?: boolean; children: ReactNode }

/** Brass is for money, so a plain count is not. */
function Figure({ label, value, plain = false, children }: FigureProps) {
  return (
    <div>
      <dt className="text-sm text-dim">{label}</dt>
      <dd className={`money text-4xl leading-tight ${plain ? 'text-screen' : ''}`}>{value}</dd>
      <dd className="mt-1 text-sm text-dim">{children}</dd>
    </div>
  )
}

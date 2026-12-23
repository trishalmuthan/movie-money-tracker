import { useState, type ReactNode } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router'
import { useBadges } from '../../api/badges'
import { useDashboard, type Dashboard, type Figures, type YearFigures } from '../../api/dashboard'
import { errorMessage } from '../../api/errors'
import { Coin } from '../../components/Coin'
import { ErrorText } from '../../components/ErrorText'
import { Money } from '../../components/Money'
import { Page } from '../../components/Page'
import { RadioGroup } from '../../components/RadioGroup'
import { earnedOf } from '../../lib/badges'
import { isCurrentYear, monthBefore, monthLabel, todayIso } from '../../lib/dates'
import { useLogLinks } from '../../lib/logLinks'
import { formatCents } from '../../lib/money'
import { plural } from '../../lib/plural'
import { outgoing, spendingParts } from '../../lib/spending'
import { BudgetCard } from './BudgetCard'
import { ComingSoon } from './ComingSoon'
import { InTheaters } from './InTheaters'
import { MonthChart, showMonth } from './MonthChart'
import { PlanPayoff } from './PlanPayoff'

const TITLE = 'Dashboard'
const ALL = 'all'
const ENOUGH_FOR_A_RECAP = 3
/** Visits before there's much of a game in them. */
const ENOUGH_TO_QUIZ = 10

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
        <ErrorText>{errorMessage(dashboard.error)}</ErrorText>
      </Page>
    )
  }
  if (dashboard.data.years.length === 0) return <GettingStarted />
  return (
    <Overview
      data={dashboard.data}
      period={params.get('year')}
      onPeriod={(year) => setParams({ year })}
    />
  )
}

function GettingStarted() {
  const links = useLogLinks()
  const link = 'text-link'
  return (
    <Page title={TITLE} intro="What going to the theater costs you will show up here.">
      <ul className="flex flex-col gap-3">
        <li>
          <Link to="/import" className={link}>
            Import your sheet
          </Link>{' '}
          to bring in your history
        </li>
        <li>
          <Link to={links.log('movie')} className={link}>
            Log a visit
          </Link>
        </li>
        <li>
          <Link to={links.log('gift-card')} className={link}>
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
  const figures = allTime ? data.all_time : year
  const months = allTime ? data.years.toReversed().flatMap((y) => y.months) : year.months
  const before = allTime ? undefined : data.years.find((y) => y.year === year.year - 1)
  const ongoing = !allTime && isCurrentYear(year.year)
  const [picked, setPicked] = useState<string>()
  const lastMonth = finishedMonth(data)
  const picker = (
    <RadioGroup
      label="Show"
      hideLabel
      value={allTime ? ALL : String(year.year)}
      options={[
        ...data.years.map((y) => ({ value: String(y.year), label: String(y.year) })),
        { value: ALL, label: 'All time' },
      ]}
      onChange={onPeriod}
    />
  )
  return (
    <>
      <div className="grid items-start gap-x-14 gap-y-8 md:grid-cols-[1.15fr_1fr]">
        <Verdict
          figures={figures}
          ongoing={ongoing}
          when={allTime ? '' : ` in ${year.year}${ongoing ? ' yet' : ''}`}
        />
        <Spent
          figures={figures}
          label={allTime ? 'Spent, all time' : `Spent in ${year.year}${ongoing ? ' so far' : ''}`}
          picker={picker}
        />
      </div>
      {/* Either card may have nothing to say, and then the other takes the whole row. */}
      <div className="mt-8 flex flex-col gap-4 *:grow md:flex-row md:*:basis-0">
        <PlanPayoff
          year={allTime ? null : year.year}
          picked={picked}
          onPick={(month) => {
            setPicked(month)
            showMonth(month)
          }}
        />
        {!allTime && <BudgetCard key={year.year} year={year.year} />}
      </div>
      {ongoing && <InTheaters />}
      {ongoing && <ComingSoon />}
      <div className="mt-4 grid gap-4 empty:hidden sm:grid-cols-[repeat(auto-fit,minmax(17rem,1fr))]">
        {!allTime && figures.movies >= ENOUGH_FOR_A_RECAP && (
          <RecapLink period={String(year.year)} name={String(year.year)} />
        )}
        {ongoing && lastMonth && <RecapLink period={lastMonth} name={monthLabel(lastMonth).split(' ')[0]} />}
        <BadgesLink />
        {data.all_time.movies >= ENOUGH_TO_QUIZ && <PlayLink />}
      </div>
      <MonthChart
        key={allTime ? ALL : year.year}
        months={months}
        movies={figures.movies}
        picked={picked}
        onPick={setPicked}
      />
      <Comparisons figures={figures} before={before} />
    </>
  )
}

/** The month that just ended, if you went. */
function finishedMonth({ years }: Dashboard): string | undefined {
  const last = monthBefore(todayIso().slice(0, 7))
  return years.flatMap((year) => year.months).find((m) => m.month === last && m.movies > 0)?.month
}

function RecapLink({ period, name }: { period: string; name: string }) {
  return (
    <Link
      to={`/recap/${period}`}
      className="group flex items-center gap-4 rounded-lg bg-velvet px-5 py-4 hover:shadow-glow hover:brightness-125"
    >
      <svg
        aria-hidden
        viewBox="0 0 24 24"
        className="size-9 shrink-0 fill-brass transition-transform duration-200 group-hover:scale-110"
      >
        <path d="M12 1a11 11 0 1 0 0 22 11 11 0 0 0 0-22Zm-2.5 6.6 7 4.4-7 4.4V7.6Z" />
      </svg>
      <span className="font-display text-2xl leading-tight font-bold">Play your {name} at the theater</span>
    </Link>
  )
}

function PlayLink() {
  return (
    <Link
      to="/play"
      className="group flex items-center gap-4 rounded-lg bg-house-raised px-5 py-4 hover:shadow-glow hover:brightness-125"
    >
      <span
        aria-hidden
        className="grid size-10 shrink-0 place-items-center rounded-full bg-brass font-display text-2xl font-bold text-house transition-transform duration-200 group-hover:rotate-12"
      >
        ?
      </span>
      <span className="font-display text-2xl leading-tight font-bold">How well do you remember?</span>
    </Link>
  )
}

/** The latest badges, and how many there are. */
function BadgesLink() {
  const { badges } = useBadges()
  const earned = badges ? earnedOf(badges) : []
  if (!badges || earned.length === 0) return null
  return (
    <Link
      to="/badges"
      className="group flex items-center gap-4 rounded-lg bg-house-raised px-5 py-4 hover:shadow-glow hover:brightness-125"
    >
      <span className="flex -space-x-2.5">
        {earned.slice(0, 4).map((badge) => (
          <Coin
            key={badge.id}
            badge={badge}
            className="size-10 drop-shadow transition-transform duration-200 group-hover:-rotate-12"
          />
        ))}
      </span>
      <span className="font-display text-2xl leading-tight font-bold">
        {earned.length} of {badges.length} badges
      </span>
    </Link>
  )
}

/** The answer this app exists for: is it cheaper than buying tickets? */
function Verdict({ figures, ongoing, when }: { figures: Figures; ongoing: boolean; when: string }) {
  const { cost_per_movie: cost, full_price_per_movie: full } = figures
  const heading = 'font-display text-4xl leading-none font-bold text-balance md:text-[3.25rem]'
  if (cost === null || full === null) return <h1 className={heading}>No visits{when}</h1>
  return (
    <section>
      <h1 className={heading}>
        You {ongoing ? 'pay' : 'paid'} <span className="text-brass tabular-nums"><Money cents={cost} /></span> a visit
        {cost <= full
          ? ` instead of ${formatCents(full)}`
          : `, more than the ${formatCents(full)} full price`}
      </h1>
      <div aria-hidden className="mt-4 h-3 rounded-r bg-house-raised">
        <div
          className="h-full origin-left animate-fill rounded-r bg-brass transition-[width] duration-500"
          style={{ width: `${full > 0 ? Math.min(100, (cost / full) * 100) : 100}%` }}
        />
      </div>
      <p className="mt-1.5 flex justify-between gap-4 text-sm text-dim">
        <span>Your subscription and own tickets, after gift card discounts</span>
        <span className="shrink-0">Full price {formatCents(full)}</span>
      </p>
    </section>
  )
}

type SpentProps = { figures: Figures; label: string; picker: ReactNode }

function Spent({ figures, label, picker }: SpentProps) {
  const parts = spendingParts(figures.spending)
  const total = outgoing(figures.spending)
  const refunds = figures.spending.refunds
  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <dl>
          <dt className="text-sm text-dim">{label}</dt>
          <dd className="money text-4xl leading-none"><Money cents={figures.spent} /></dd>
        </dl>
        {picker}
      </div>
      <div aria-hidden className="mt-3 flex h-5 origin-left animate-fill gap-0.5">
        {parts
          .filter((part) => part.amount > 0)
          .map((part) => (
            <span
              key={part.key}
              className={`min-w-0.5 transition-[width] duration-500 last:rounded-r ${part.color}`}
              style={{ width: `${(part.amount / total) * 100}%` }}
            />
          ))}
      </div>
      <dl className="mt-2.5 flex flex-wrap gap-x-7 gap-y-2">
        {parts.map((part) => (
          <div key={part.key}>
            <dt className="flex items-center gap-1.5 text-sm text-dim">
              <span aria-hidden className={`size-2.5 rounded-xs ${part.color}`} />
              {part.label}
            </dt>
            <dd className="font-semibold tabular-nums">{formatCents(part.amount)}</dd>
          </div>
        ))}
      </dl>
      {refunds < 0 && (
        <p className="mt-1.5 text-sm text-dim">Less {formatCents(-refunds)} refunded</p>
      )}
    </section>
  )
}

/** The other figures, each beside the year before when there is one. */
function Comparisons({ figures, before }: { figures: Figures; before: YearFigures | undefined }) {
  const orDash = (cents: number | null) => (cents === null ? '—' : formatCents(cents))
  const then = (show: (figures: Figures) => string, otherwise: string) =>
    before ? `${show(before)} in ${before.year}` : otherwise
  const movies = (f: Figures) => String(f.movies)
  const perTicket = (f: Figures) => orDash(f.cost_per_ticket)
  const saved = (f: Figures) => formatCents(f.saved_vs_full_price)
  const discounts = (f: Figures) => formatCents(f.gift_card_discounts)
  const firstMonth = before?.months[0].month
  return (
    <section className="mt-8">
      <dl className="grid grid-cols-2 gap-x-6 gap-y-5 md:grid-cols-4">
        <Figure label="Theater visits" value={movies(figures)}>
          {then(movies, `${plural(figures.tickets, 'ticket')} with guests`)}
        </Figure>
        <Figure label="Cost per ticket, with guests" value={perTicket(figures)}>
          {then(perTicket, 'Everything spent, over every ticket')}
        </Figure>
        <Figure label="Saved vs. full price" value={saved(figures)}>
          {figures.saved_vs_full_price < 0
            ? 'Full-price tickets would have cost less'
            : then(saved, 'On your own tickets')}
        </Figure>
        <Figure label="Gift card discounts" value={discounts(figures)}>
          {then(discounts, 'Card value, minus what you paid')}
        </Figure>
      </dl>
      {before && firstMonth && !firstMonth.endsWith('-01') && (
        <p className="mt-3 text-sm text-dim">
          Your {before.year} history starts in {monthLabel(firstMonth).split(' ')[0]}.
        </p>
      )}
    </section>
  )
}

function Figure({ label, value, children }: { label: string; value: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-sm text-dim">{label}</dt>
      <dd className="font-display text-3xl leading-tight font-semibold tabular-nums">{value}</dd>
      <dd className="text-sm text-dim">{children}</dd>
    </div>
  )
}

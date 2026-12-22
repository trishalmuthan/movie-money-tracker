import { useId, useState, type FormEvent } from 'react'
import { useBudget, useSetBudget, type Budget } from '../../api/budgets'
import { fieldErrors } from '../../api/errors'
import { quietButton, secondaryButton } from '../../components/buttons'
import { Field } from '../../components/Field'
import { isCurrentYear, todayIso } from '../../lib/dates'
import { formatCents, formatDollars, parseDollars } from '../../lib/money'

const CARD = 'rounded-lg bg-house-raised/80 p-5'

/** A year's budget: what's left, where it's heading, and the way to set it. */
export function BudgetCard({ year }: { year: number }) {
  const headingId = useId()
  const { data } = useBudget(year)
  const ongoing = isCurrentYear(year)
  if (!data || (data.amount === null && !ongoing)) return null
  return (
    <section aria-labelledby={headingId} className={CARD}>
      <h2 id={headingId} className="text-sm text-dim">
        {year} budget
      </h2>
      <YearBudget budget={data} ongoing={ongoing} />
      {/* The dashboard shows next year only once it has entries, which is late to plan it. */}
      {ongoing && todayIso().slice(5, 7) === '12' && <NextYear year={year + 1} />}
    </section>
  )
}

function YearBudget({ budget, ongoing }: { budget: Budget; ongoing: boolean }) {
  const [editing, setEditing] = useState(false)
  const { amount, spent } = budget
  if (editing) return <BudgetForm budget={budget} onDone={() => setEditing(false)} />
  if (amount === null) {
    return (
      <>
        <p className="mt-1 font-display text-2xl leading-tight font-bold text-balance">
          Set a limit and see if you're on pace
        </p>
        {budget.estimate !== null && (
          <p className="mt-2 text-sm text-dim">
            At this pace you'll spend about {formatDollars(budget.estimate)} this year.
          </p>
        )}
        <button type="button" className={`mt-4 ${secondaryButton}`} onClick={() => setEditing(true)}>
          Set a budget
        </button>
      </>
    )
  }
  const over = spent > amount
  return (
    <>
      <p className="mt-1 font-display text-2xl leading-tight font-bold">
        {formatCents(Math.abs(amount - spent))} {over ? 'over' : ongoing ? 'left' : 'under'}
      </p>
      <Bar budget={budget} ongoing={ongoing} />
      <p className="mt-2 flex flex-wrap justify-between gap-x-4 text-sm text-dim">
        <span>{formatCents(spent)} spent</span>
        <span>of {formatCents(amount)}</span>
      </p>
      {ongoing && <p className={`mt-3 ${over ? 'text-warn' : ''}`}>{outlook(budget)}</p>}
      <button type="button" className={`mt-2 -ml-2 ${quietButton}`} onClick={() => setEditing(true)}>
        Change budget
      </button>
    </>
  )
}

function outlook({ amount, spent, estimate }: Budget): string {
  if (amount === null) return ''
  if (spent > amount) return "You've gone past this year's budget."
  if (estimate === null) return "It's too early in the year to tell where you're heading."
  const heading = `about ${formatDollars(estimate)} by December 31`
  return estimate <= amount
    ? `You're on pace, heading for ${heading}.`
    : `You're heading for ${heading}, ${formatDollars(estimate - amount)} over.`
}

/** How much is used, with a line where an even pace would be today. */
function Bar({ budget: { amount, spent, year }, ongoing }: { budget: Budget; ongoing: boolean }) {
  const used = Math.min(100, Math.max(0, (spent / amount!) * 100))
  const start = new Date(year, 0, 1).getTime()
  const gone = Math.min(100, ((Date.now() - start) / (new Date(year + 1, 0, 1).getTime() - start)) * 100)
  return (
    <div aria-hidden className="relative mt-4 h-5 rounded-r bg-house">
      <div
        className={`h-full origin-left animate-fill rounded-r transition-[width] duration-500 ${
          spent > amount! ? 'bg-warn' : 'bg-brass'
        }`}
        style={{ width: `${used}%` }}
      />
      {ongoing && (
        <span
          title="Today, at an even pace"
          className="absolute -inset-y-1 w-0.5 bg-screen"
          style={{ left: `${gone}%` }}
        />
      )}
    </div>
  )
}

function NextYear({ year }: { year: number }) {
  const { data } = useBudget(year)
  const [editing, setEditing] = useState(false)
  if (!data) return null
  return (
    <div className="mt-3 border-t border-line pt-3">
      {editing ? (
        <BudgetForm budget={data} onDone={() => setEditing(false)} />
      ) : (
        <button type="button" className={`-ml-2 ${quietButton}`} onClick={() => setEditing(true)}>
          {data.amount === null ? `Plan ${year}` : `${year}: ${formatCents(data.amount)}. Change`}
        </button>
      )}
    </div>
  )
}

function BudgetForm({ budget, onDone }: { budget: Budget; onDone: () => void }) {
  const save = useSetBudget(budget.year)
  const [typed, setTyped] = useState(
    budget.amount === null ? '' : formatCents(budget.amount).replace(/[$,]/g, ''),
  )
  const [error, setError] = useState<string>()

  async function submit(amount: number | null) {
    try {
      await save.mutateAsync(amount)
      onDone()
    } catch (problem) {
      const errors = fieldErrors(problem, { amount: 'amount' })
      setError(errors.amount ?? errors.form)
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    let cents = 0
    try {
      cents = parseDollars(typed)
    } catch {
      // Not an amount, so it's refused below.
    }
    if (cents <= 0) setError('Enter an amount like 500')
    else void submit(cents)
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="mt-2 flex flex-wrap items-start gap-3">
      <Field
        label={`Most you want to spend in ${budget.year}`}
        value={typed}
        onChange={(e) => setTyped(e.target.value)}
        error={error}
        inputMode="decimal"
        placeholder="500"
        autoFocus
        className="w-60"
      />
      <div className="flex gap-2 self-end pb-0.5">
        <button type="submit" className={secondaryButton} disabled={save.isPending}>
          Save
        </button>
        {budget.amount !== null && (
          <button type="button" className={quietButton} disabled={save.isPending} onClick={() => void submit(null)}>
            Remove
          </button>
        )}
        <button type="button" className={quietButton} onClick={onDone}>
          Cancel
        </button>
      </div>
    </form>
  )
}

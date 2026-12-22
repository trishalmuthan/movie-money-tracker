import { useState, type FormEvent, type ReactNode } from 'react'
import { errorMessage, fieldErrors } from '../../api/errors'
import {
  useChangePrice,
  useDeletePlan,
  useUpdatePlan,
  type Plan,
  type PlanInput,
} from '../../api/plans'
import { quietButton, secondaryButton } from '../../components/buttons'
import { ConfirmDelete } from '../../components/ConfirmDelete'
import { ErrorText } from '../../components/ErrorText'
import { Field } from '../../components/Field'
import { longDate, ordinal, todayIso } from '../../lib/dates'
import { formatCents, tryPositiveCents } from '../../lib/money'

type RowMode = 'view' | 'change-price' | 'end' | 'confirm-delete'

/** One subscription period, with what you can do to it. */
export function PlanRow({ plan, chainName }: { plan: Plan; chainName: string }) {
  const [mode, setMode] = useState<RowMode>('view')
  const remove = useDeletePlan()
  const source = plan.payment_source === 'bank' ? 'paid by bank' : 'paid with gift card'
  const period = plan.end_date
    ? `${longDate(plan.start_date)} to ${longDate(plan.end_date)}`
    : `From ${longDate(plan.start_date)}`

  const ended = Boolean(plan.end_date && plan.end_date < todayIso())

  function open(next: RowMode) {
    remove.reset()
    setMode(next)
  }

  return (
    <li className="py-2.5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        {/* Brass for what you pay now; an ended period is history. */}
        <p className={`money w-16 text-2xl leading-none ${ended ? 'text-dim' : ''}`}>
          {formatCents(plan.amount)}
        </p>
        <div className="min-w-48 flex-1">
          <p>
            {chainName}, billed on the {ordinal(plan.billing_day)}, {source}
          </p>
          <p className="text-sm text-dim">{period}</p>
        </div>
        {mode === 'view' && (
          <div className="-mx-2 flex flex-wrap gap-1">
            {plan.end_date === null && (
              <>
                <button type="button" className={quietButton} onClick={() => open('change-price')}>
                  Change price
                </button>
                <button type="button" className={quietButton} onClick={() => open('end')}>
                  End
                </button>
              </>
            )}
            <button type="button" className={quietButton} onClick={() => open('confirm-delete')}>
              Delete
            </button>
          </div>
        )}
      </div>

      {mode === 'change-price' && <ChangePriceForm plan={plan} onDone={() => setMode('view')} />}
      {mode === 'end' && <EndForm plan={plan} onDone={() => setMode('view')} />}
      {mode === 'confirm-delete' && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-sm">Delete this subscription and its fees?</span>
          <ConfirmDelete
            busy={remove.isPending}
            onConfirm={() => remove.mutate(plan.id)}
            onCancel={() => setMode('view')}
          />
        </div>
      )}
      {remove.isError && (
        <ErrorText className="mt-2 text-sm">{errorMessage(remove.error)}</ErrorText>
      )}
    </li>
  )
}

/** The fields of a plan the API takes back on PUT. */
function planInput(plan: Plan): PlanInput {
  return {
    chain_id: plan.chain_id,
    amount: plan.amount,
    billing_day: plan.billing_day,
    start_date: plan.start_date,
    end_date: plan.end_date,
    payment_source: plan.payment_source,
  }
}

function ChangePriceForm({ plan, onDone }: { plan: Plan; onDone: () => void }) {
  const change = useChangePrice()
  const [price, setPrice] = useState('')
  const [month, setMonth] = useState('')
  const [errors, setErrors] = useState<{ price?: string; month?: string; form?: string }>({})

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const cents = tryPositiveCents(price)
    const next: typeof errors = {}
    if (cents === undefined) next.price = 'Enter the new price, like 12.99'
    if (!month) next.month = 'Pick the first month at the new price'
    setErrors(next)
    if (Object.keys(next).length > 0) return
    try {
      await change.mutateAsync({ id: plan.id, amount: cents!, fromMonth: month })
      onDone()
    } catch (error) {
      setErrors(fieldErrors(error, { amount: 'price', from_month: 'month' }))
    }
  }

  return (
    <InlineForm
      onSubmit={handleSubmit}
      submitLabel="Save new price"
      busy={change.isPending}
      error={errors.form}
      onCancel={onDone}
    >
      <Field
        label="New price"
        value={price}
        onChange={(e) => setPrice(e.target.value)}
        error={errors.price}
        inputMode="decimal"
        placeholder="12.99"
        className="w-32"
      />
      <Field
        label="From"
        type="month"
        value={month}
        min={plan.start_date.slice(0, 7)}
        onChange={(e) => setMonth(e.target.value)}
        error={errors.month}
      />
    </InlineForm>
  )
}

function EndForm({ plan, onDone }: { plan: Plan; onDone: () => void }) {
  const update = useUpdatePlan()
  const [lastDay, setLastDay] = useState('')
  const [errors, setErrors] = useState<{ lastDay?: string; form?: string }>({})

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!lastDay) {
      setErrors({ lastDay: 'Enter the last day of the subscription' })
      return
    }
    setErrors({})
    try {
      await update.mutateAsync({ id: plan.id, body: { ...planInput(plan), end_date: lastDay } })
      onDone()
    } catch (error) {
      setErrors(fieldErrors(error, { end_date: 'lastDay' }))
    }
  }

  return (
    <InlineForm
      onSubmit={handleSubmit}
      submitLabel="End subscription"
      busy={update.isPending}
      error={errors.form}
      onCancel={onDone}
    >
      <Field
        label="Last day"
        type="date"
        value={lastDay}
        min={plan.start_date}
        onChange={(e) => setLastDay(e.target.value)}
        error={errors.lastDay}
      />
    </InlineForm>
  )
}

type InlineFormProps = {
  onSubmit: (event: FormEvent) => void
  submitLabel: string
  busy: boolean
  error?: string
  onCancel: () => void
  children: ReactNode
}

/** A row action's small form; a refusal from the API shows right under it. */
function InlineForm({ onSubmit, submitLabel, busy, error, onCancel, children }: InlineFormProps) {
  return (
    <form onSubmit={onSubmit} noValidate className="mt-3 flex flex-wrap items-start gap-3">
      {children}
      <div className="flex gap-2 self-end pb-0.5">
        <button type="submit" className={secondaryButton} disabled={busy}>
          {submitLabel}
        </button>
        <button type="button" className={quietButton} onClick={onCancel}>
          Cancel
        </button>
      </div>
      {error && (
        <ErrorText className="w-full text-sm">{error}</ErrorText>
      )}
    </form>
  )
}

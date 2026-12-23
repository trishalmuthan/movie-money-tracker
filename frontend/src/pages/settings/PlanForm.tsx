import { useState, type FormEvent } from 'react'
import { chainOptions, type Chain } from '../../api/chains'
import { fieldErrors } from '../../api/errors'
import type { PlanInput } from '../../api/plans'
import { quietButton, secondaryButton } from '../../components/buttons'
import { ErrorText } from '../../components/ErrorText'
import { Field } from '../../components/Field'
import { RadioGroup } from '../../components/RadioGroup'
import { SelectField } from '../../components/SelectField'
import { todayIso } from '../../lib/dates'
import { tryPositiveCents } from '../../lib/money'
import { PAID_FROM, type PaidFrom } from '../../lib/payment'

type PlanField = 'chain' | 'price' | 'day' | 'start' | 'source'

const API_FIELDS: Record<string, PlanField> = {
  chain_id: 'chain',
  amount: 'price',
  billing_day: 'day',
  start_date: 'start',
  payment_source: 'source',
}

type PlanFormProps = {
  chains: Chain[]
  onSubmit: (input: PlanInput) => Promise<unknown>
  onCancel?: () => void
}

/** Add a subscription. */
export function PlanForm({ chains, onSubmit, onCancel }: PlanFormProps) {
  const [chainId, setChainId] = useState(String(chains[0].id))
  const [price, setPrice] = useState('')
  const [day, setDay] = useState('')
  const [start, setStart] = useState(todayIso())
  const [source, setSource] = useState<PaidFrom>('gift_card')
  const [errors, setErrors] = useState<Partial<Record<PlanField | 'form', string>>>({})
  const [saving, setSaving] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const cents = tryPositiveCents(price)
    const dayNumber = Number(day)
    const next: typeof errors = {}
    if (cents === undefined) next.price = 'Enter the monthly price, like 12.99'
    if (!/^\d+$/.test(day.trim()) || dayNumber < 1 || dayNumber > 28) {
      next.day = 'Pick a day from 1 to 28'
    }
    if (!start) next.start = 'Enter the first day of the subscription'
    setErrors(next)
    if (Object.keys(next).length > 0) return

    setSaving(true)
    try {
      await onSubmit({
        chain_id: Number(chainId),
        amount: cents!,
        billing_day: dayNumber,
        start_date: start,
        end_date: null,
        payment_source: source,
      })
    } catch (error) {
      setErrors(fieldErrors(error, API_FIELDS))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-[1fr_8rem_7rem]">
        <SelectField
          label="Chain"
          value={chainId}
          onChange={(e) => setChainId(e.target.value)}
          options={chainOptions(chains)}
          error={errors.chain}
          className="col-span-2 sm:col-span-1"
        />
        <Field
          label="Monthly price"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          error={errors.price}
          inputMode="decimal"
          placeholder="12.99"
        />
        <Field
          label="Billing day"
          value={day}
          onChange={(e) => setDay(e.target.value)}
          error={errors.day}
          inputMode="numeric"
          placeholder="1–28"
        />
      </div>
      <div className="flex flex-wrap items-start gap-6">
        <Field
          label="Starts"
          type="date"
          value={start}
          onChange={(e) => setStart(e.target.value)}
          error={errors.start}
        />
        <RadioGroup
          label="Paid with"
          value={source}
          options={PAID_FROM}
          onChange={setSource}
          error={errors.source}
        />
      </div>
      <p className="text-sm text-dim">Each month's fee is added to Money on its billing day.</p>
      <div className="flex gap-2">
        <button type="submit" className={secondaryButton} disabled={saving}>
          Add subscription
        </button>
        {onCancel && (
          <button type="button" className={quietButton} onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
      {errors.form && (
        <ErrorText className="text-sm">{errors.form}</ErrorText>
      )}
    </form>
  )
}

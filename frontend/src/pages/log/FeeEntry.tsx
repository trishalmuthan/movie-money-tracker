import { useState, type FormEvent } from 'react'
import { useChains } from '../../api/chains'
import { errorMessage, fieldErrors } from '../../api/errors'
import { useFee, useResetFee, useSaveFee, type Fee } from '../../api/fees'
import { primaryButton, quietButton, secondaryButton } from '../../components/buttons'
import { Field } from '../../components/Field'
import { LoadMessage } from '../../components/LoadProblem'
import { RadioGroup } from '../../components/RadioGroup'
import { monthLabel, shortDate } from '../../lib/dates'
import { formatCents, parseDollars } from '../../lib/money'
import type { EntryProps } from './LogPopup'

type Source = 'gift_card' | 'bank'

const SOURCES: { value: Source; label: string }[] = [
  { value: 'gift_card', label: 'Gift card' },
  { value: 'bank', label: 'Bank' },
]

/** The form for one month's subscription fee. Fees come from a plan, so there are no new ones here. */
export function FeeEntry({ id, onSaved, onCancel }: EntryProps) {
  const fee = useFee(id!)
  const chains = useChains()

  if (fee.isError) return <LoadMessage what="fee" error={fee.error} />
  if (chains.isError) return <LoadMessage what="fee" error={chains.error} />
  if (fee.isPending || chains.isPending) return <p className="text-dim">Loading…</p>

  const chain = chains.data.find((c) => c.id === fee.data.chain_id)?.name ?? 'Your'
  const intro = `${chain} subscription for ${monthLabel(fee.data.month)}, billed ${shortDate(fee.data.date).replace(' ', ' ')}.`
  return (
    <>
      <p className="mb-6 text-dim">{intro}</p>
      <FeeForm fee={fee.data} onSaved={onSaved} onCancel={onCancel} />
    </>
  )
}

type Errors = Partial<Record<'amount' | 'source' | 'form', string>>

type FeeFormProps = { fee: Fee } & Pick<EntryProps, 'onSaved' | 'onCancel'>

function FeeForm({ fee, onSaved, onCancel }: FeeFormProps) {
  const save = useSaveFee(fee.id)
  const reset = useResetFee(fee.id)
  const [amount, setAmount] = useState(formatCents(fee.amount).replace('$', ''))
  const [source, setSource] = useState<Source>(fee.payment_source === 'bank' ? 'bank' : 'gift_card')
  const [errors, setErrors] = useState<Errors>({})

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    let cents: number | undefined
    try {
      cents = parseDollars(amount)
    } catch {
      cents = undefined
    }
    if (cents === undefined || cents < 0) {
      setErrors({ amount: 'Enter an amount like 12.99, or 0 for a skipped month' })
      return
    }
    setErrors({})
    try {
      await save.mutateAsync({ amount: cents, payment_source: source })
      onSaved('Saved the fee')
    } catch (error) {
      setErrors(fieldErrors(error, { amount: 'amount', payment_source: 'source' }))
    }
  }

  async function handleReset() {
    setErrors({})
    try {
      await reset.mutateAsync()
      onSaved('Reset the fee to your plan')
    } catch (error) {
      setErrors({ form: errorMessage(error) })
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-6">
      {fee.is_overridden && (
        <p className="text-sm">
          {fee.from_sheet
            ? "This month came from your sheet, so changes to the subscription don't update it."
            : "You've edited this month, so changes to the subscription no longer update it."}
        </p>
      )}
      <Field
        label="Amount"
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
        error={errors.amount}
        inputMode="decimal"
        placeholder="12.99"
        className="w-40"
      />
      <p className="-mt-3 text-sm text-dim">
        Use $0.00 for a month you skipped. It moves no money, so Money hides it unless you ask.
      </p>
      <RadioGroup
        label="Paid with"
        value={source}
        options={SOURCES}
        onChange={setSource}
        error={errors.source}
      />
      {errors.form && (
        <p role="alert" className="text-sm text-warn">
          {errors.form}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className={primaryButton} disabled={save.isPending}>
          Save changes
        </button>
        {fee.is_overridden && (
          <button
            type="button"
            className={secondaryButton}
            disabled={reset.isPending}
            onClick={handleReset}
          >
            Reset to plan
          </button>
        )}
        <button type="button" className={quietButton} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  )
}

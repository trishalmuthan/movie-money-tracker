import { useState } from 'react'
import { Field } from '../../components/Field'
import { centsToField, tryCents } from '../../lib/money'

type MoneyFieldProps = {
  label: string
  cents: number
  onCommit: (cents: number) => void
  error?: string
  className?: string
}

/** A dollar amount that's sent (as cents) when you leave the field, not on every keystroke. */
export function MoneyField({ label, cents, onCommit, error, className = 'w-32' }: MoneyFieldProps) {
  const [text, setText] = useState(centsToField(cents))
  const [invalid, setInvalid] = useState(false)

  function commit() {
    const value = tryCents(text)
    const valid = value !== undefined && value >= 0
    setInvalid(!valid)
    if (valid && value !== cents) onCommit(value)
  }

  return (
    <Field
      label={label}
      value={text}
      inputMode="decimal"
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      error={invalid ? 'Enter an amount like 6.50' : error}
      className={className}
    />
  )
}

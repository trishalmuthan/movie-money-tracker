import { useId } from 'react'
import { SlidingPill } from './SlidingPill'

type RadioGroupProps<T extends string> = {
  label: string
  value: T
  options: { value: T; label: string }[]
  onChange: (value: T) => void
  error?: string
  /** Keep the label for screen readers only, where the choices speak for themselves. */
  hideLabel?: boolean
}

/** A row of mutually exclusive choices. */
export function RadioGroup<T extends string>({
  label,
  value,
  options,
  onChange,
  error,
  hideLabel = false,
}: RadioGroupProps<T>) {
  const name = useId()
  const errorId = `${name}-error`
  return (
    <fieldset aria-describedby={error ? errorId : undefined} className="flex flex-col gap-1.5">
      <legend className={hideLabel ? 'sr-only' : 'mb-1.5 text-sm text-dim'}>{label}</legend>
      <div className="relative isolate flex w-fit flex-wrap gap-0.5 rounded-lg bg-house-raised p-1">
        <SlidingPill chosen={value} />
        {options.map((option) => (
          <label
            key={option.value}
            data-chosen={value === option.value ? '' : undefined}
            className="z-1 cursor-pointer rounded-md px-2 py-1.5 text-sm text-dim hover:bg-screen/8 hover:text-screen has-checked:bg-transparent has-checked:text-screen sm:px-3 has-focus-visible:outline-2 has-focus-visible:outline-brass"
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
      {error && (
        <p id={errorId} className="text-sm text-warn">
          {error}
        </p>
      )}
    </fieldset>
  )
}

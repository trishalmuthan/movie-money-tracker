import { useId } from 'react'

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
      <div className="flex w-fit flex-wrap gap-0.5 rounded-md bg-house-raised p-0.5">
        {options.map((option) => (
          <label
            key={option.value}
            className="cursor-pointer rounded-sm px-2 py-1.5 sm:px-3 text-sm text-dim has-checked:bg-velvet has-checked:text-screen has-focus-visible:outline-2 has-focus-visible:outline-brass"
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

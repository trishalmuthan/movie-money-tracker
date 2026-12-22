import { formatCents } from '../lib/money'
import { useCountUp } from '../lib/useCountUp'

/** An amount that rolls to its value. Screen readers only ever get the real figure. */
export function Money({ cents }: { cents: number }) {
  const shown = useCountUp(cents)
  if (shown === cents) return <>{formatCents(cents)}</>
  return (
    <>
      <span aria-hidden>{formatCents(shown)}</span>
      <span className="sr-only">{formatCents(cents)}</span>
    </>
  )
}

import type { ReactNode } from 'react'
import { primaryButton, quietButton } from '../../components/buttons'
import { ErrorText } from '../../components/ErrorText'

type EntryFooterProps = {
  /** A problem with the whole entry rather than one field. */
  error: string | undefined
  submitLabel: string
  busy: boolean
  onCancel: () => void
  /** More buttons, between saving and cancelling. */
  children?: ReactNode
}

/** The end of every entry form: what went wrong, then save or cancel. */
export function EntryFooter({ error, submitLabel, busy, onCancel, children }: EntryFooterProps) {
  return (
    <>
      {error && <ErrorText className="text-sm">{error}</ErrorText>}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className={primaryButton} disabled={busy}>
          {submitLabel}
        </button>
        {children}
        <button type="button" className={quietButton} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </>
  )
}

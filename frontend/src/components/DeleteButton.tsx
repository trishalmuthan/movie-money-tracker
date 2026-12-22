import { useState } from 'react'
import { useDeleteEntry, type EntryKind } from '../api/activity'
import { errorMessage } from '../api/errors'
import { dangerButton, quietButton } from './buttons'

type DeleteButtonProps = {
  kind: Exclude<EntryKind, 'fee'>
  id: number
  /** What's being deleted, for its spoken label: "visit on Apr 2, 2026". */
  what: string
  onDeleted?: () => void
}

/** Delete an entry, asking first. */
export function DeleteButton({ kind, id, what, onDeleted }: DeleteButtonProps) {
  const [confirming, setConfirming] = useState(false)
  const remove = useDeleteEntry()
  if (!confirming) {
    return (
      <button
        type="button"
        className={quietButton}
        aria-label={`Delete ${what}`}
        onClick={() => {
          remove.reset()
          setConfirming(true)
        }}
      >
        Delete
      </button>
    )
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <button
        type="button"
        className={dangerButton}
        disabled={remove.isPending}
        onClick={() => remove.mutate({ kind, id }, { onSuccess: onDeleted })}
      >
        Yes, delete
      </button>
      <button type="button" className={quietButton} onClick={() => setConfirming(false)}>
        Keep it
      </button>
      {remove.isError && (
        <span role="alert" className="text-sm text-warn">
          {errorMessage(remove.error)}
        </span>
      )}
    </span>
  )
}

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
  /** A bin icon instead of the word, for tight rows. */
  compact?: boolean
}

/** Delete an entry, asking first. */
export function DeleteButton({ kind, id, what, onDeleted, compact = false }: DeleteButtonProps) {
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
        {compact ? <Bin /> : 'Delete'}
      </button>
    )
  }
  return (
    <span
      className={
        compact
          ? 'absolute inset-y-0 right-0 z-10 flex items-center gap-1 rounded-md bg-house-raised pl-3 whitespace-nowrap'
          : 'inline-flex flex-wrap items-center gap-1'
      }
    >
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

function Bin() {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className="size-4 fill-none stroke-current stroke-[1.4]">
      <path d="M2.5 4.5h11M6 4.5v-2h4v2M4 4.5l.6 9h6.8l.6-9M6.7 7v4M9.3 7v4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

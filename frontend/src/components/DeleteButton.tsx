import { useState } from 'react'
import { useDeleteEntry, type EntryKind } from '../api/activity'
import { errorMessage } from '../api/errors'
import { deleteButton } from './buttons'
import { ConfirmDelete } from './ConfirmDelete'
import { BinIcon } from './icons'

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
        className={deleteButton}
        aria-label={`Delete ${what}`}
        onClick={() => {
          remove.reset()
          setConfirming(true)
        }}
      >
        {compact ? <BinIcon /> : 'Delete'}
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
      <ConfirmDelete
        busy={remove.isPending}
        onConfirm={() => remove.mutate({ kind, id }, { onSuccess: onDeleted })}
        onCancel={() => setConfirming(false)}
      />
      {remove.isError && (
        <span role="alert" className="text-sm text-warn">
          {errorMessage(remove.error)}
        </span>
      )}
    </span>
  )
}

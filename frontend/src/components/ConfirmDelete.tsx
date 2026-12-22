import { dangerButton, quietButton } from './buttons'

type ConfirmDeleteProps = { busy: boolean; onConfirm: () => void; onCancel: () => void }

/** The two answers to "delete this?". */
export function ConfirmDelete({ busy, onConfirm, onCancel }: ConfirmDeleteProps) {
  return (
    <>
      <button type="button" className={dangerButton} disabled={busy} onClick={onConfirm}>
        Yes, delete
      </button>
      <button type="button" className={quietButton} onClick={onCancel}>
        Keep it
      </button>
    </>
  )
}

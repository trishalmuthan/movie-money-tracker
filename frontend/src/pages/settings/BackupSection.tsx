import { useState, type FormEvent } from 'react'
import {
  useBackup,
  useBackUpNow,
  useChooseBackupFolder,
  type BackupStatus,
} from '../../api/backup'
import { errorMessage, fieldErrors } from '../../api/errors'
import { quietButton, secondaryButton } from '../../components/buttons'
import { ErrorText } from '../../components/ErrorText'
import { Field } from '../../components/Field'
import { longDate, todayIso } from '../../lib/dates'

/** Settings' view of the daily copies: when the last one was, where they go, and a download. */
export function BackupSection() {
  const backup = useBackup()
  return (
    <section aria-labelledby="backup-heading" className="max-w-2xl">
      <h2 id="backup-heading" className="font-display text-3xl font-bold">
        Backups
      </h2>
      <p className="mt-2 text-dim">
        Each day you use the app, it saves a copy of your data
        {backup.data && ` and keeps the last ${backup.data.keeps}`}.
      </p>
      {backup.isPending ? (
        <p className="mt-4 text-dim">Checking your backups…</p>
      ) : backup.isError ? (
        <ErrorText className="mt-4">{errorMessage(backup.error)}</ErrorText>
      ) : (
        <Status backup={backup.data} />
      )}
    </section>
  )
}

function Status({ backup }: { backup: BackupStatus }) {
  const run = useBackUpNow()
  const choose = useChooseBackupFolder()
  const [changing, setChanging] = useState(false)
  const last = backup.last && (backup.last === todayIso() ? 'today' : longDate(backup.last))
  const problem = run.isError ? errorMessage(run.error) : backup.problem

  return (
    <div className="mt-4">
      <p>
        {last
          ? `Last copy: ${last}. ${backup.copies} ${backup.copies === 1 ? 'copy' : 'copies'} in:`
          : "No copies yet. They'll go in:"}
      </p>
      <p className="mt-1 text-sm break-all text-dim">{backup.folder}</p>
      {problem && (
        <ErrorText className="mt-2">
          The last backup didn't work. {problem}
        </ErrorText>
      )}
      {backup.suggested_folder && !changing && (
        <p className="mt-3 rounded-md bg-house-raised px-4 py-3">
          Save them to OneDrive instead, so they survive losing this computer?{' '}
          <button
            type="button"
            disabled={choose.isPending}
            onClick={() => choose.mutate(backup.suggested_folder!)}
            className="cursor-pointer text-brass underline underline-offset-4"
          >
            Use OneDrive
          </button>
          {choose.isError && (
            <span role="alert" className="mt-1 block text-sm text-warn">
              {fieldErrors(choose.error, { folder: 'folder' }).folder ?? errorMessage(choose.error)}
            </span>
          )}
        </p>
      )}
      {changing ? (
        <FolderForm folder={backup.folder} onDone={() => setChanging(false)} />
      ) : (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            className={secondaryButton}
            disabled={run.isPending}
            onClick={() => run.mutate()}
          >
            Back up now
          </button>
          <a href="/api/v1/export" download className={secondaryButton}>
            Download as spreadsheets
          </a>
          <button type="button" className={quietButton} onClick={() => setChanging(true)}>
            Change folder
          </button>
        </div>
      )}
    </div>
  )
}

function FolderForm({ folder, onDone }: { folder: string; onDone: () => void }) {
  const choose = useChooseBackupFolder()
  const [typed, setTyped] = useState(folder)
  const errors = choose.isError ? fieldErrors(choose.error, { folder: 'folder' }) : {}

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    try {
      await choose.mutateAsync(typed)
      onDone()
    } catch {
      // Shown beside the field.
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="mt-4 flex flex-col gap-3">
      <Field
        label="Backup folder"
        value={typed}
        onChange={(e) => setTyped(e.target.value)}
        error={errors.folder ?? errors.form}
        spellCheck={false}
        autoFocus
      />
      <p className="text-sm text-dim">Copies you already have stay where they are.</p>
      <div className="flex gap-2">
        <button type="submit" className={secondaryButton} disabled={choose.isPending}>
          Use this folder
        </button>
        <button type="button" className={quietButton} onClick={onDone}>
          Cancel
        </button>
      </div>
    </form>
  )
}

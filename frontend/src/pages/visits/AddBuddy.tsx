import { useState, type FormEvent } from 'react'
import { errorMessage } from '../../api/errors'
import { useSaveVisit, useVisit, type Visit } from '../../api/visits'
import { BuddyField } from '../../components/BuddyField'
import { primaryButton, quietButton } from '../../components/buttons'
import { ErrorText } from '../../components/ErrorText'
import { Popup } from '../../components/Overlay'
import { SelectField } from '../../components/SelectField'
import { everyone, type Named, type Outing } from '../../lib/buddies'
import { longDate } from '../../lib/dates'
import { guestsOf } from '../../lib/guests'
import { plural } from '../../lib/plural'

type AddBuddyProps = { outings: Outing[]; onClosed: () => void }

/** Name who came on any visit, whether or not you'd counted them. */
export function AddBuddy({ outings, onClosed }: AddBuddyProps) {
  const [id, setId] = useState(outings[0].visit.id)
  const visit = useVisit(id)
  return (
    <Popup title="Add a buddy" onClosed={onClosed}>
      {(close) => (
        <div className="flex flex-col gap-5 p-5 sm:p-6">
          <SelectField
            label="Which visit did they come to?"
            value={String(id)}
            options={outings.map(({ film, visit: { id: value, date } }) => ({
              value: String(value),
              label: `${film.title}, ${longDate(date)}`,
            }))}
            onChange={(e) => setId(Number(e.target.value))}
          />
          {visit.isError ? (
            <ErrorText>{errorMessage(visit.error)}</ErrorText>
          ) : visit.data ? (
            <Names key={id} visit={visit.data} onDone={close} />
          ) : (
            <p className="text-dim">Loading…</p>
          )}
        </div>
      )}
    </Popup>
  )
}

function Names({ visit, onDone }: { visit: Visit; onDone: () => void }) {
  const [named, setNamed] = useState<Named>({ picked: visit.buddies, typed: '' })
  const [asked, setAsked] = useState(false)
  const save = useSaveVisit(visit.id)
  const names = everyone(named)
  const uncounted = Math.max(0, names.length - guestsOf(visit))
  const nobody = names.length === 0 && visit.buddies.length === 0

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setAsked(true)
    if (nobody) return
    const { id: _id, poster_url: _poster, ...body } = visit
    try {
      await save.mutateAsync({ ...body, buddies: names, joined_count: visit.joined_count + uncounted })
      onDone()
    } catch {
      // Shown below, from the mutation.
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <BuddyField value={named} onChange={setNamed} />
      {uncounted > 0 && (
        <p role="status" className="text-sm text-dim">
          This adds {plural(uncounted, 'guest')} to the visit, as paying their own way.
        </p>
      )}
      {asked && nobody && <ErrorText>Add a name first</ErrorText>}
      {save.isError && <ErrorText>{errorMessage(save.error)}</ErrorText>}
      <div className="flex gap-2">
        <button type="submit" disabled={save.isPending} className={primaryButton}>
          Save
        </button>
        <button type="button" className={quietButton} onClick={onDone}>
          Cancel
        </button>
      </div>
    </form>
  )
}

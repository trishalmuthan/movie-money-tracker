import { useFilms } from '../api/films'
import { buddiesOf, everyone, sameName, type Named } from '../lib/buddies'
import { secondaryButton } from './buttons'
import { Field } from './Field'

const OFFERED = 8

type BuddyFieldProps = { value: Named; onChange: (value: Named) => void }

/** Who came: tap someone you've named before, or type someone new. */
export function BuddyField({ value, onChange }: BuddyFieldProps) {
  const { picked, typed } = value
  const films = useFilms()
  const known = buddiesOf(films.data ?? []).map((buddy) => buddy.name)
  const offered = [
    ...known.filter((name, i) => i < OFFERED || picked.some((p) => sameName(p, name))),
    ...picked.filter((name) => !known.some((k) => sameName(k, name))),
  ]

  function addTyped() {
    const names = everyone(value).map((name) => known.find((k) => sameName(k, name)) ?? name)
    onChange({ picked: names, typed: '' })
  }

  function toggle(name: string) {
    const without = picked.filter((p) => !sameName(p, name))
    onChange({ typed, picked: without.length < picked.length ? without : [...picked, name] })
  }

  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 text-sm text-dim">Who came (optional)</legend>
      {offered.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-2">
          {offered.map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={picked.some((p) => sameName(p, name))}
              onClick={() => toggle(name)}
              className="max-w-full cursor-pointer truncate rounded-full border border-line px-3.5 py-1 text-sm text-dim hover:border-brass/60 hover:text-screen hover:shadow-glow-soft active:scale-97 aria-pressed:border-brass aria-pressed:bg-brass/15 aria-pressed:text-brass"
            >
              {name}
            </button>
          ))}
        </div>
      )}
      <div className="flex items-end gap-2">
        <div className="min-w-0 grow">
          <Field
            label="Add a name"
            value={typed}
            maxLength={200}
            autoComplete="off"
            onChange={(e) => onChange({ picked, typed: e.target.value })}
            onKeyDown={(e) => {
              if ((e.key !== 'Enter' && e.key !== ',') || !typed.trim() || e.nativeEvent.isComposing) return
              e.preventDefault() // add them; don't submit the form
              addTyped()
            }}
          />
        </div>
        <button type="button" disabled={!typed.trim()} onClick={addTyped} className={`mb-1 shrink-0 ${secondaryButton}`}>
          Add
        </button>
      </div>
    </fieldset>
  )
}

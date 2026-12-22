import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { Popup } from '../../components/Overlay'
import { RadioGroup } from '../../components/RadioGroup'
import type { EditType, LogType } from '../../lib/logLinks'
import { withParams } from '../../lib/params'
import { FeeEntry } from './FeeEntry'
import { GiftCardEntry } from './GiftCardEntry'
import { RefundEntry } from './RefundEntry'
import { VisitEntry } from './VisitEntry'

/** What every entry form in the pop-up is given. */
export type EntryProps = {
  /** The entry to edit, or undefined for a new one. */
  id: number | undefined
  /** For a new visit: an earlier one to the same film. */
  againId?: number
  /** For a new visit: the TMDB id of a film in theaters now. */
  pickId?: number
  /** Put the cursor in the first field. */
  autoFocus?: boolean
  onSaved: (message: string) => void
  onCancel: () => void
}

const TYPES: { value: LogType; label: string; title: string }[] = [
  { value: 'movie', label: 'Movie', title: 'Log a visit' },
  { value: 'gift-card', label: 'Gift card', title: 'Add a gift card' },
  { value: 'refund', label: 'Refund', title: 'Add a refund' },
]

const EDIT_TITLE: Record<EditType, string> = {
  visit: 'Edit visit',
  'gift-card': 'Edit gift card',
  refund: 'Edit refund',
  fee: 'Edit fee',
}

const FORMS = {
  movie: VisitEntry,
  visit: VisitEntry,
  'gift-card': GiftCardEntry,
  refund: RefundEntry,
  fee: FeeEntry,
}

type Target = {
  type: LogType | EditType
  id: number | undefined
  againId?: number
  pickId?: number
  title: string
}

function readTarget(params: URLSearchParams): Target | undefined {
  const edit = /^(visit|gift-card|refund|fee)-(\d+)$/.exec(params.get('edit') ?? '')
  if (edit) {
    const type = edit[1] as EditType
    return { type, id: Number(edit[2]), title: EDIT_TITLE[type] }
  }
  const log = TYPES.find((t) => t.value === params.get('log'))
  if (!log) return undefined
  const againId = Number(params.get('again')) || undefined
  const pickId = Number(params.get('pick')) || undefined
  return { type: log.value, id: undefined, againId, pickId, title: log.title }
}

const NOTICE_MS = 4000

/** Logging and editing, over whichever page you're on: ?log=movie or ?edit=visit-7 in the URL. */
export function LogPopup() {
  const [params, setParams] = useSearchParams()
  const [notice, setNotice] = useState('')
  const target = readTarget(params)

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(''), NOTICE_MS)
    return () => clearTimeout(timer)
  }, [notice])

  const change = (changes: Record<string, string | null>) =>
    setParams((current) => withParams(current, changes), { replace: true, preventScrollReset: true })

  return (
    <>
      {target && (
        <OpenPopup
          target={target}
          onType={(type) => change({ log: type })}
          onClosed={(message) => {
            change({ log: null, again: null, pick: null, edit: null })
            setNotice(message)
          }}
        />
      )}
      <div
        role="status"
        className="pointer-events-none fixed inset-x-0 bottom-20 z-20 flex justify-center px-4 md:bottom-8"
      >
        {notice && (
          <p className="animate-reveal rounded-md border border-brass/50 bg-house-raised px-5 py-2.5 shadow-lg shadow-black/50">
            {notice}
          </p>
        )}
      </div>
    </>
  )
}

type OpenPopupProps = {
  target: Target
  onType: (type: LogType) => void
  /** The message is empty when nothing was saved. */
  onClosed: (message: string) => void
}

function OpenPopup({ target, onType, onClosed }: OpenPopupProps) {
  const message = useRef('')
  // Switching type with the arrow keys shouldn't throw you into the form.
  const [switched, setSwitched] = useState(false)
  const Form = FORMS[target.type]
  return (
    <Popup title={target.title} onClosed={() => onClosed(message.current)}>
      {(close) => (
        <div className="p-5 sm:p-6">
          {target.id === undefined && (
            <div className="mb-6">
              <RadioGroup
                label="What to log"
                hideLabel
                value={target.type as LogType}
                options={TYPES}
                onChange={(type) => {
                  setSwitched(true)
                  onType(type)
                }}
              />
            </div>
          )}
          <Form
            key={`${target.type}-${target.id}`}
            id={target.id}
            againId={target.againId}
            pickId={target.pickId}
            // The film may be filled in already.
            autoFocus={!(target.id ?? target.againId ?? target.pickId) && !switched}
            onSaved={(saved) => {
              message.current = saved
              close()
            }}
            onCancel={close}
          />
        </div>
      )}
    </Popup>
  )
}

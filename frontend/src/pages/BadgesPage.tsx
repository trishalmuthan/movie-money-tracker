import { useState } from 'react'
import { useBadges } from '../api/badges'
import { errorMessage } from '../api/errors'
import { BackLink } from '../components/BackLink'
import { Coin } from '../components/Coin'
import { ErrorText } from '../components/ErrorText'
import { RadioGroup } from '../components/RadioGroup'
import { secondaryButton } from '../components/buttons'
import { earnedOf, KINDS, toCome, type Badge, type Kind } from '../lib/badges'
import { longDate, monthLabel } from '../lib/dates'

const EARNED_AT_FIRST = 12
const NEXT_AT_FIRST = 6

/** What you've earned at the movies, and what's next. */
export function BadgesPage() {
  const { badges, error } = useBadges()
  const [kind, setKind] = useState<Kind | 'All'>('All')
  if (error) {
    return (
      <>
        <BackLink to="/">Dashboard</BackLink>
        <ErrorText>{errorMessage(error)}</ErrorText>
      </>
    )
  }
  if (!badges) return <p className="text-dim">Loading…</p>
  const shown = badges.filter((badge) => kind === 'All' || badge.kind === kind)
  const total = earnedOf(badges).length
  return (
    <>
      <BackLink to="/">Dashboard</BackLink>
      <h1 className="font-display text-4xl leading-none font-bold md:text-[2.75rem]">
        {total === badges.length ? `All ${total} badges` : `${total} of ${badges.length} badges`}
      </h1>
      <div className="mt-5">
        <RadioGroup
          label="Show"
          hideLabel
          value={kind}
          options={(['All', ...KINDS] as const).map((value) => ({ value, label: value }))}
          onChange={setKind}
        />
      </div>
      <Earned key={`earned-${kind}`} badges={earnedOf(shown)} />
      <ToCome key={`next-${kind}`} badges={toCome(shown)} />
    </>
  )
}

/** Latest first. */
function Earned({ badges }: { badges: Badge[] }) {
  const [all, setAll] = useState(false)
  if (badges.length === 0) return null
  return (
    <>
      <ul
        aria-label="Earned"
        className="mt-8 grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6"
      >
        {(all ? badges : badges.slice(0, EARNED_AT_FIRST)).map((badge, i) => (
          <li key={badge.id} className="flex flex-col items-center text-center">
            <span className="relative block animate-drop" style={{ animationDelay: `${Math.min(i, 12) * 60}ms` }}>
              <Coin
                badge={badge}
                className="w-28 drop-shadow-lg transition-transform duration-300 ease-out hover:scale-105 hover:-rotate-12"
              />
              {(badge.times ?? 0) > 1 && (
                <span
                  aria-hidden
                  className="absolute -top-1 -right-2 rounded-full bg-velvet px-2.5 py-1 font-display text-lg leading-none font-bold tabular-nums ring-4 ring-house"
                >
                  {badge.times}×
                </span>
              )}
            </span>
            <h2 className="mt-3 font-display text-xl leading-tight font-bold text-balance">{badge.name}</h2>
            <p className="mt-1 text-sm text-balance text-dim">{badge.how}</p>
            <p className="mt-1 text-sm text-balance">{earnedText(badge)}</p>
          </li>
        ))}
      </ul>
      {!all && badges.length > EARNED_AT_FIRST && (
        <ShowAll count={badges.length} onClick={() => setAll(true)} />
      )}
    </>
  )
}
/** Closest first. */
function ToCome({ badges }: { badges: Badge[] }) {
  const [all, setAll] = useState(false)
  if (badges.length === 0) return null
  return (
    <section aria-labelledby="to-come" className="mt-12">
      <h2 id="to-come" className="font-display text-2xl leading-tight font-bold">
        Still to come
      </h2>
      <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {(all ? badges : badges.slice(0, NEXT_AT_FIRST)).map((badge) => (
          <li key={badge.id} className="flex items-center gap-4 rounded-lg bg-house-raised/80 p-4">
            <Coin badge={badge} className="w-18 shrink-0" />
            <div>
              <h3 className="font-display text-xl leading-tight font-bold">{badge.name}</h3>
              <p className="text-sm text-dim">{badge.how}</p>
              {badge.now ? (
                <>
                  <p className="mt-1 text-sm font-semibold tabular-nums">{badge.now.text}</p>
                  <p className="text-sm text-dim tabular-nums">{badge.standing}</p>
                </>
              ) : (
                <p className="mt-1 text-sm font-semibold tabular-nums">{badge.standing}</p>
              )}
            </div>
          </li>
        ))}
      </ul>
      {!all && badges.length > NEXT_AT_FIRST && (
        <ShowAll count={badges.length} onClick={() => setAll(true)} />
      )}
    </section>
  )
}
type ShowAllProps = { count: number; onClick: () => void }

const ShowAll = ({ count, onClick }: ShowAllProps) => (
  <div className="mt-6 text-center">
    <button type="button" onClick={onClick} className={secondaryButton}>
      Show all {count}
    </button>
  </div>
)

const earnedOn = (when: string) => (when.length === 7 ? monthLabel(when) : longDate(when))

function earnedText({ earned, times }: Badge): string {
  const when = earnedOn(earned!)
  return times !== null && times > 1 ? `Earned ${times} times, first ${when}` : `Earned ${when}`
}

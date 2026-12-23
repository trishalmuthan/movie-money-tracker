import { useBadges } from '../api/badges'
import { errorMessage } from '../api/errors'
import { BackLink } from '../components/BackLink'
import { Coin } from '../components/Coin'
import { ErrorText } from '../components/ErrorText'
import { earnedOf, toCome, type Badge } from '../lib/badges'
import { longDate, monthLabel } from '../lib/dates'

/** What you've earned at the movies, and what's next. */
export function BadgesPage() {
  const { badges, error } = useBadges()
  if (error) {
    return (
      <>
        <BackLink to="/">Dashboard</BackLink>
        <ErrorText>{errorMessage(error)}</ErrorText>
      </>
    )
  }
  if (!badges) return <p className="text-dim">Loading…</p>
  const earned = earnedOf(badges)
  const next = toCome(badges)
  return (
    <>
      <BackLink to="/">Dashboard</BackLink>
      <h1 className="font-display text-4xl leading-none font-bold md:text-[2.75rem]">
        {next.length === 0 ? `All ${badges.length} badges` : `${earned.length} of ${badges.length} badges`}
      </h1>
      {earned.length > 0 && (
        <ul
          aria-label="Earned"
          className="mt-8 grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6"
        >
          {earned.map((badge, i) => (
            <li key={badge.id} className="flex flex-col items-center text-center">
              <span className="relative block animate-drop" style={{ animationDelay: `${i * 60}ms` }}>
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
      )}
      {next.length > 0 && (
        <section aria-labelledby="to-come" className="mt-12">
          <h2 id="to-come" className="font-display text-2xl leading-tight font-bold">
            Still to come
          </h2>
          <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {next.map((badge) => (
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
        </section>
      )}
    </>
  )
}

const earnedOn = (when: string) => (when.length === 7 ? monthLabel(when) : longDate(when))

function earnedText({ earned, times }: Badge): string {
  const when = earnedOn(earned!)
  return times !== null && times > 1 ? `Earned ${times} times, first ${when}` : `Earned ${when}`
}

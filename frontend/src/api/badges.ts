import { useMemo } from 'react'
import { badgesFor, type Badge } from '../lib/badges'
import { useBreakEven } from './breakEven'
import { useFilms } from './films'

/** Undefined until everything they're worked out from has loaded. */
export function useBadges(): { badges: Badge[] | undefined; error: Error | null } {
  const films = useFilms()
  const months = useBreakEven()
  const badges = useMemo(
    () => films.data && months.data && badgesFor(films.data, months.data),
    [films.data, months.data],
  )
  return { badges, error: films.error ?? months.error }
}

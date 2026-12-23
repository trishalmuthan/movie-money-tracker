const KEY = 'admit-one-best-guesses'

export type Score = { right: number; total: number }

/** Your best game in this browser, or null before the first (or if storage is off). */
export function readBest(): Score | null {
  try {
    const { right, total } = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    return Number.isInteger(right) && total > 0 ? { right, total } : null
  } catch {
    return null
  }
}

export function saveBest(score: Score) {
  try {
    localStorage.setItem(KEY, JSON.stringify(score))
  } catch {
    // Nothing to keep it in; the game still works.
  }
}

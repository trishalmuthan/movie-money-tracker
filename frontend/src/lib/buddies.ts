import type { FilmSeen } from '../api/films'
import { guestsOf } from './guests'

export type Outing = { film: FilmSeen; visit: FilmSeen['log'][number] }
export type Buddy = { name: string; outings: Outing[] }

/** Every visit, newest first. */
export const outingsOf = (films: FilmSeen[]): Outing[] =>
  films
    .flatMap((film) => film.log.map((visit) => ({ film, visit })))
    .toSorted((a, b) => b.visit.date.localeCompare(a.visit.date) || b.visit.id - a.visit.id)

/** Everyone you've named, whoever came most first, with your visits together newest first. */
export function buddiesOf(films: FilmSeen[]): Buddy[] {
  const buddies = new Map<string, Outing[]>()
  for (const outing of outingsOf(films)) {
    for (const name of outing.visit.buddies) {
      buddies.set(name, [...(buddies.get(name) ?? []), outing])
    }
  }
  return [...buddies]
    .map(([name, outings]) => ({ name, outings }))
    .toSorted((a, b) => b.outings.length - a.outings.length || a.name.localeCompare(b.name))
}

/** Visits where someone came and nobody is named, newest first. */
export const unnamedOf = (films: FilmSeen[]): Outing[] =>
  outingsOf(films).filter(({ visit }) => guestsOf(visit) > 0 && visit.buddies.length === 0)

/** Names picked so far, and whatever is still being typed. */
export type Named = { picked: string[]; typed: string }

export const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

/** Everyone named, counting whoever is still being typed. "Sam, Alex" is two people. */
export function everyone({ picked, typed }: Named): string[] {
  const names = [...picked]
  for (const name of typed.split(',').map((part) => part.trim())) {
    if (name && !names.some((n) => sameName(n, name))) names.push(name)
  }
  return names
}

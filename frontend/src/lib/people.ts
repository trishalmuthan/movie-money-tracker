import type { FilmSeen, Person } from '../api/films'
import { plural } from './plural'

export type Role = 'actor' | 'director'

/** Someone's work on one film you've seen. */
export type Part = { film: FilmSeen; roles: Role[]; character: string | null }

/** Someone you've seen at the theater, and how much of them. */
export type Face = {
  id: number
  name: string
  photo: string | null
  /** Most recently seen first. */
  parts: Part[]
  visits: number
  /** Time in a theater seat with them, repeat visits included. */
  minutes: number
  first: string
  last: string
}

/** Everyone in your films; with a `role`, only for the films they did that on. */
export function facesOf(people: Person[], films: FilmSeen[], role?: Role): Face[] {
  const byId = new Map(films.map((film) => [film.tmdb_id, film]))
  return people.flatMap((person) => {
    const parts = new Map<number, Part>()
    for (const credit of person.credits) {
      const film = byId.get(credit.film_id)
      if (!film || (role && credit.role !== role)) continue
      const part = parts.get(credit.film_id) ?? { film, roles: [], character: null }
      part.roles.push(credit.role)
      part.character ??= credit.character
      parts.set(credit.film_id, part)
    }
    if (parts.size === 0) return []
    const seen = [...parts.values()].toSorted((a, b) => b.film.last_seen.localeCompare(a.film.last_seen))
    const dates = seen.flatMap((part) => part.film.log.map((visit) => visit.date)).toSorted()
    return {
      id: person.tmdb_id,
      name: person.name,
      photo: person.photo_url,
      parts: seen,
      visits: dates.length,
      minutes: seen.reduce((total, { film }) => total + (film.runtime ?? 0) * film.log.length, 0),
      first: dates[0],
      last: dates.at(-1)!,
    }
  })
}

export const byFilms = (a: Face, b: Face) =>
  b.parts.length - a.parts.length || byTime(a, b)
export const byTime = (a: Face, b: Face) =>
  b.minutes - a.minutes || b.visits - a.visits || a.name.localeCompare(b.name)
export const byLatest = (a: Face, b: Face) => b.last.localeCompare(a.last) || byFilms(a, b)

/** "10 hours", or "" when no film's length is known. */
export const timeWith = ({ minutes }: Face) =>
  minutes === 0 ? '' : plural(Math.max(1, Math.round(minutes / 60)), 'hour')

const keyOf = (film: FilmSeen) => film.tmdb_id!

/** Films both of them worked on. */
export function shared(a: Face, b: Face): FilmSeen[] {
  const theirs = new Set(b.parts.map((part) => keyOf(part.film)))
  return a.parts.map((part) => part.film).filter((film) => theirs.has(keyOf(film)))
}

/** Who they share the most of your films with. */
export function companions(face: Face, faces: Face[]): { face: Face; films: FilmSeen[] }[] {
  return faces
    .filter((other) => other.id !== face.id)
    .map((other) => ({ face: other, films: shared(face, other) }))
    .filter(({ films }) => films.length > 0)
    .toSorted((a, b) => b.films.length - a.films.length || byFilms(a.face, b.face))
}

/** One person in a chain, and the film that links them to the one before. */
export type Link = { face: Face; via: FilmSeen | null }

/** The shortest chain of shared films from `from` to everyone they can reach, nearest first. */
export function chainsFrom(from: Face, faces: Face[]): Map<number, Link[]> {
  const casts = new Map<number, Face[]>()
  for (const face of faces) {
    for (const { film } of face.parts) casts.set(keyOf(film), [...(casts.get(keyOf(film)) ?? []), face])
  }
  const chains = new Map<number, Link[]>([[from.id, [{ face: from, via: null }]]])
  // A Map keeps the order things were added, so this visits the ones it adds along the way.
  for (const chain of chains.values()) {
    for (const { film } of chain.at(-1)!.face.parts) {
      for (const face of casts.get(keyOf(film))!) {
        if (!chains.has(face.id)) chains.set(face.id, [...chain, { face, via: film }])
      }
    }
  }
  return chains
}

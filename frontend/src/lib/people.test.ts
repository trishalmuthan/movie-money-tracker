import { describe, expect, it } from 'vitest'
import type { FilmSeen, Person } from '../api/films'
import { byFilms, chainsFrom, companions, facesOf, timeWith } from './people'

const film = (tmdb_id: number, dates: string[], runtime: number | null = 90) =>
  ({ tmdb_id, title: `Film ${tmdb_id}`, runtime, last_seen: dates[0], log: dates.map((date) => ({ date })) }) as FilmSeen
const person = (tmdb_id: number, name: string, ...films: number[]): Person => ({
  tmdb_id, name, photo_url: null,
  credits: films.map((film_id) => ({ film_id, role: 'actor' as const, character: `${name} in ${film_id}` })),
})

const FILMS = [film(1, ['2026-03-01', '2026-01-01']), film(2, ['2026-02-01']), film(3, ['2026-04-01']), film(4, ['2026-05-01'], null)]
const ANA = person(10, 'Ana', 1, 2)
const BO = person(11, 'Bo', 2, 3)
const CY = person(12, 'Cy', 3)
const DEE = person(13, 'Dee', 4)
const PEOPLE = [CY, DEE, BO, ANA]

describe('people', () => {
  it('adds up your time with someone, counting repeat visits', () => {
    const [ana] = facesOf([ANA], FILMS)
    expect(ana).toMatchObject({ visits: 3, minutes: 270, first: '2026-01-01', last: '2026-03-01' })
    expect(ana.parts.map((part) => part.character)).toEqual(['Ana in 1', 'Ana in 2'])
    expect(timeWith(ana)).toBe('5 hours')
    expect(timeWith(facesOf([DEE], FILMS)[0])).toBe('')
  })

  it('keeps acting and directing on one film together, unless asked for one', () => {
    const both: Person = { ...ANA, credits: [...ANA.credits, { film_id: 1, role: 'director', character: null }] }
    expect(facesOf([both], FILMS)[0].parts[0]).toMatchObject({ roles: ['actor', 'director'], character: 'Ana in 1' })
    expect(facesOf([both], FILMS, 'director')[0].parts).toHaveLength(1)
    expect(facesOf([BO], FILMS, 'director')).toEqual([])
  })

  it('ranks by films, then time', () => {
    expect(facesOf(PEOPLE, FILMS).toSorted(byFilms).map((f) => f.name)).toEqual(['Ana', 'Bo', 'Cy', 'Dee'])
  })

  it('links people through films you have seen, or not at all', () => {
    const faces = facesOf(PEOPLE, FILMS)
    const ana = faces.find((f) => f.name === 'Ana')!
    expect(companions(ana, faces).map((c) => c.face.name)).toEqual(['Bo'])
    const chains = chainsFrom(ana, faces)
    expect(chains.get(12)!.map((link) => [link.face.name, link.via?.title])).toEqual([
      ['Ana', undefined], ['Bo', 'Film 2'], ['Cy', 'Film 3'],
    ])
    expect(chains.has(13)).toBe(false)
  })
})

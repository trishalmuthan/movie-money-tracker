import { useMutation, useQuery } from '@tanstack/react-query'
import { api } from './client'
import { unwrap } from './errors'
import { useInvalidateAll } from './invalidate'
import type { components } from './schema'

export type FilmResult = components['schemas']['FilmResult']
export type FilmSeen = components['schemas']['FilmSeen']
export type Facts = components['schemas']['FactsOut']
export type Showing = components['schemas']['ShowingOut']
export type Regular = components['schemas']['PersonOut']
export type MatchGroup = components['schemas']['MatchGroup']
export type LinkedFilm = components['schemas']['LinkedFilm']
export type TmdbStatus = components['schemas']['TmdbStatusOut']['status']

/** Films matching `query`; pass an empty string to not search. */
export function useFilmSearch(query: string) {
  return useQuery({
    queryKey: ['film-search', query],
    queryFn: () => unwrap(api.GET('/api/v1/films/search', { params: { query: { q: query } } })),
    enabled: query !== '',
    staleTime: 60_000,
    retry: false,
  })
}

/** Every film you've seen, most recent first. */
export function useFilms() {
  return useQuery({
    queryKey: ['films', 'seen'],
    queryFn: () => unwrap(api.GET('/api/v1/films')),
  })
}

/** Time and genres for one year, or for everything. */
export function useFacts(year?: number) {
  return useQuery({
    queryKey: ['films', 'facts', year ?? 'all'],
    queryFn: () => unwrap(api.GET('/api/v1/facts', { params: { query: { year } } })),
  })
}

/** Films in theaters now that you haven't seen. */
export function useInTheaters(enabled = true) {
  return useQuery({
    queryKey: ['films', 'in-theaters'],
    queryFn: () => unwrap(api.GET('/api/v1/films/in-theaters')),
    enabled,
  })
}

/** Actors and directors you've seen in at least two films. */
export function usePeople() {
  return useQuery({
    queryKey: ['films', 'people'],
    queryFn: () => unwrap(api.GET('/api/v1/people')),
  })
}

/** How many visits have no film yet. */
export function useUnmatched() {
  return useQuery({
    queryKey: ['films', 'unmatched'],
    queryFn: () => unwrap(api.GET('/api/v1/films/match')),
  })
}

/** Link every visit we're certain about; returns what was linked and what needs an answer. */
export function useMatchVisits() {
  const onSuccess = useInvalidateAll()
  return useMutation({ mutationFn: () => unwrap(api.POST('/api/v1/films/match')), onSuccess })
}

/** Answer for some visits: their film, or null for "not on TMDB". */
export function useAnswerMatch() {
  const onSuccess = useInvalidateAll()
  return useMutation({
    mutationFn: (body: components['schemas']['MatchAnswer']) =>
      unwrap(api.PUT('/api/v1/films/match', { body })),
    onSuccess,
  })
}

export function useTmdbStatus() {
  return useQuery({
    queryKey: ['tmdb-status'],
    queryFn: () => unwrap(api.GET('/api/v1/tmdb/status')),
  })
}

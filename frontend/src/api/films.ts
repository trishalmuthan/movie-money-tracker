import { useQuery } from '@tanstack/react-query'
import { api } from './client'
import { unwrap } from './errors'
import type { components } from './schema'

export type FilmResult = components['schemas']['FilmResult']
export type FilmSeen = components['schemas']['FilmSeen']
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

export function useTmdbStatus() {
  return useQuery({
    queryKey: ['tmdb-status'],
    queryFn: () => unwrap(api.GET('/api/v1/tmdb/status')),
  })
}

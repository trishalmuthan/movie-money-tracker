import { useMutation, useQuery } from '@tanstack/react-query'
import { api } from './client'
import { unwrap } from './errors'
import { useInvalidateAll } from './invalidate'
import type { components } from './schema'

export type ComingFilm = components['schemas']['ComingFilm']

/** The films you want to see, and popular ones on their way. */
export function useComingSoon() {
  return useQuery({
    queryKey: ['coming-soon'],
    queryFn: () => unwrap(api.GET('/api/v1/coming-soon')),
  })
}

/** Put a film on your list, or take it off. */
export function useWantFilm() {
  const onSuccess = useInvalidateAll()
  return useMutation({
    mutationFn: async ({ tmdbId, want }: { tmdbId: number; want: boolean }) => {
      const film = { params: { path: { tmdb_id: tmdbId } } }
      if (want) await unwrap(api.PUT('/api/v1/coming-soon/{tmdb_id}', film))
      else await unwrap(api.DELETE('/api/v1/coming-soon/{tmdb_id}', film))
    },
    onSuccess,
  })
}

import { useMutation } from '@tanstack/react-query'
import { api } from './client'
import { unwrap } from './errors'
import { useInvalidateAll } from './invalidate'

/** Say who came on a visit, and change nothing else about it. */
export function useTagBuddies() {
  const onSuccess = useInvalidateAll()
  return useMutation({
    mutationFn: ({ visitId, buddies }: { visitId: number; buddies: string[] }) =>
      unwrap(
        api.PUT('/api/v1/visits/{visit_id}/buddies', {
          params: { path: { visit_id: visitId } },
          body: { buddies },
        }),
      ),
    onSuccess,
  })
}

/** Rename someone on every visit. A name someone else has merges the two. */
export function useRenameBuddy() {
  const onSuccess = useInvalidateAll()
  return useMutation({
    mutationFn: (body: { name: string; new_name: string }) =>
      unwrap(api.POST('/api/v1/buddies/rename', { body })),
    onSuccess,
  })
}

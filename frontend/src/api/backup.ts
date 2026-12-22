import { useMutation, useQuery } from '@tanstack/react-query'
import { api } from './client'
import { unwrap } from './errors'
import { useInvalidateAll } from './invalidate'
import type { components } from './schema'

export type BackupStatus = components['schemas']['BackupOut']

export function useBackup() {
  return useQuery({ queryKey: ['backup'], queryFn: () => unwrap(api.GET('/api/v1/backup')) })
}

export function useBackUpNow() {
  const onSettled = useInvalidateAll()
  return useMutation({ mutationFn: () => unwrap(api.POST('/api/v1/backup')), onSettled })
}

/** Send copies to another folder from now on. It saves the first one there straight away. */
export function useChooseBackupFolder() {
  const onSuccess = useInvalidateAll()
  return useMutation({
    mutationFn: (folder: string) => unwrap(api.PUT('/api/v1/backup', { body: { folder } })),
    onSuccess,
  })
}

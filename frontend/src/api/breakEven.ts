import { useQuery } from '@tanstack/react-query'
import { api } from './client'
import { unwrap } from './errors'
import type { components } from './schema'

export type PlanMonth = components['schemas']['PlanMonthOut']

/** Every subscription month, newest first: its fee against the tickets it replaced. */
export function useBreakEven() {
  return useQuery({
    queryKey: ['break-even'],
    queryFn: () => unwrap(api.GET('/api/v1/break-even')),
  })
}

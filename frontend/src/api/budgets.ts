import { useMutation, useQuery } from '@tanstack/react-query'
import { api } from './client'
import { unwrap } from './errors'
import { useInvalidateAll } from './invalidate'
import type { components } from './schema'

export type Budget = components['schemas']['BudgetOut']

export function useBudget(year: number) {
  return useQuery({
    queryKey: ['budgets', year],
    queryFn: () => unwrap(api.GET('/api/v1/budgets/{year}', { params: { path: { year } } })),
  })
}

/** Set a year's budget in cents, or remove it with null. */
export function useSetBudget(year: number) {
  const onSuccess = useInvalidateAll()
  return useMutation({
    mutationFn: async (amount: number | null) => {
      const params = { path: { year } }
      if (amount === null) await unwrap(api.DELETE('/api/v1/budgets/{year}', { params }))
      else await unwrap(api.PUT('/api/v1/budgets/{year}', { params, body: { amount } }))
    },
    onSuccess,
  })
}

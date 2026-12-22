import { useQuery } from '@tanstack/react-query'
import { api } from './client'
import { unwrap } from './errors'
import type { components } from './schema'

export type Dashboard = components['schemas']['DashboardOut']
export type Figures = components['schemas']['Figures']
export type YearFigures = components['schemas']['YearFigures']

export function useDashboard() {
  return useQuery({
    queryKey: ['dashboard'],
    queryFn: () => unwrap(api.GET('/api/v1/dashboard')),
  })
}

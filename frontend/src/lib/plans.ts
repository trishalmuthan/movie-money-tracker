import type { Plan } from '../api/plans'

/** A subscription period that's over; the last day itself still counts as current. */
export const hasEnded = (plan: Plan, today: string): boolean =>
  plan.end_date != null && plan.end_date < today

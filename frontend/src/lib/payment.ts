/** Where a payment that cost something came from. */
export type PaidFrom = 'gift_card' | 'bank'

export const PAID_FROM: { value: PaidFrom; label: string }[] = [
  { value: 'gift_card', label: 'Gift card' },
  { value: 'bank', label: 'Bank' },
]

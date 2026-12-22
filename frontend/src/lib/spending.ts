import type { Figures } from '../api/dashboard'
import { formatCents } from './money'

type Spending = Figures['spending']

/** Where money went, in display order. Colours are checked for colour blindness and contrast. */
const PARTS = [
  { key: 'gift_cards', label: 'Gift cards', color: 'bg-chart-cards' },
  { key: 'subscription', label: 'Subscription', color: 'bg-chart-fees' },
  { key: 'tickets', label: 'Tickets', color: 'bg-chart-tickets' },
] as const

/** A type of spending's chart colour. Refunds have none. */
export const partColor = (key: string): string | undefined =>
  PARTS.find((part) => part.key === key)?.color

/** Spending split for a chart: my tickets and guests' together. Refunds aren't a part. */
export function spendingParts(spending: Spending) {
  const amounts = {
    gift_cards: spending.gift_cards,
    subscription: spending.subscription,
    tickets: spending.my_tickets + spending.guest_tickets,
  }
  return PARTS.map((part) => ({ ...part, amount: amounts[part.key] }))
}

/** Money out before refunds, which is what the parts add up to. */
export const outgoing = (spending: Spending) =>
  spendingParts(spending).reduce((total, part) => total + part.amount, 0)

/** "Gift cards $40.00, subscription $5.99", or an empty string when nothing moved. */
export function describeSpending(spending: Spending): string {
  const words = spendingParts(spending)
    .filter((part) => part.amount > 0)
    .map((part) => `${part.label.toLowerCase()} ${formatCents(part.amount)}`)
  if (spending.refunds < 0) words.push(`refunds ${formatCents(spending.refunds)}`)
  const list = words.join(', ')
  return list && list[0].toUpperCase() + list.slice(1)
}

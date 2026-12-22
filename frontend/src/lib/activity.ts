import type { components } from '../api/schema'

export type ActivityEntry = components['schemas']['ActivityEntry']

/**
 * Money that left (or came back to) the bank across these entries: gift card purchases,
 * bank-paid visits and fees, bank refunds. Spending *from* a gift card isn't counted again: that
 * money already left when the card was bought. Same rule as backend cash_out (spec §4).
 */
export function cashOut(entries: ActivityEntry[]): number {
  return entries.filter(leftBank).reduce((total, entry) => total + entry.amount, 0)
}

/** Whether an entry moved bank money, either way. */
export const leftBank = (entry: ActivityEntry) =>
  entry.kind === 'gift_card' || entry.payment_source === 'bank'

const RESOURCE = { visit: 'visits', fee: 'fees', gift_card: 'gift-cards', credit: 'credits' } as const

/** Where an entry is edited. */
export const editPath = (entry: Pick<ActivityEntry, 'kind' | 'id'>) =>
  `/${RESOURCE[entry.kind]}/${entry.id}/edit`

/** Newest-first entries split into months, keeping their order. */
export function groupByMonth(entries: ActivityEntry[]): { month: string; entries: ActivityEntry[] }[] {
  const groups: { month: string; entries: ActivityEntry[] }[] = []
  for (const entry of entries) {
    const month = entry.date.slice(0, 7)
    const last = groups.at(-1)
    if (last?.month === month) last.entries.push(entry)
    else groups.push({ month, entries: [entry] })
  }
  return groups
}

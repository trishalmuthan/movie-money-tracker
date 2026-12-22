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

/** An entry worth listing as spending. A gift card always is, even one you got for nothing. */
export const movedMoney = (entry: ActivityEntry) =>
  entry.kind === 'gift_card' || (leftBank(entry) && entry.amount !== 0)

export type MoneyType = 'gift_cards' | 'subscription' | 'tickets' | 'refunds'

export const MONEY_TYPES: { value: MoneyType; label: string }[] = [
  { value: 'gift_cards', label: 'Gift cards' },
  { value: 'subscription', label: 'Subscription' },
  { value: 'tickets', label: 'Tickets' },
  { value: 'refunds', label: 'Refunds' },
]

const TYPE = { gift_card: 'gift_cards', fee: 'subscription', visit: 'tickets', credit: 'refunds' } as const

/** Which total an entry counts toward: the dashboard's split. */
export const moneyType = (entry: ActivityEntry): MoneyType => TYPE[entry.kind]

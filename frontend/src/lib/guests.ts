import { plural } from './plural'

/** Who came with you: guests whose tickets you paid for, and ones who paid their own way. */
type Party = { guest_count: number; joined_count: number }

/** Everyone who came along, whoever paid. */
export const guestsOf = (visit: Party) => visit.guest_count + visit.joined_count

/** "2 guests", "1 guest who paid their own way", or "2 guests and 1 who paid their own way". */
export function describeGuests({ guest_count: paidFor, joined_count: joined }: Party): string | null {
  const own = 'who paid their own way'
  if (joined === 0) return paidFor === 0 ? null : plural(paidFor, 'guest')
  if (paidFor === 0) return `${plural(joined, 'guest')} ${own}`
  return `${plural(paidFor, 'guest')} and ${joined} ${own}`
}

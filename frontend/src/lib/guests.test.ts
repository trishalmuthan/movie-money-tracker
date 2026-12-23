import { expect, it } from 'vitest'
import { describeGuests, guestsOf } from './guests'

it('says who came, and who paid their own way', () => {
  const say = (guest_count: number, joined_count: number) => describeGuests({ guest_count, joined_count })
  expect(say(0, 0)).toBeNull()
  expect(say(2, 0)).toBe('2 guests')
  expect(say(0, 1)).toBe('1 guest who paid their own way')
  expect(say(2, 1)).toBe('2 guests and 1 who paid their own way')
  expect(guestsOf({ guest_count: 2, joined_count: 1 })).toBe(3)
})

/**
 * Money is integer cents everywhere, matching backend/app/domain/money.py.
 * These functions are the only place dollar text and cents meet.
 */

const DOLLARS = /^(-)?\$?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?$/

/** Parse "$1,234.56", "0.5", "-7.17" and the like into cents; throw on anything else. */
export function parseDollars(text: string): number {
  const match = DOLLARS.exec(text.trim())
  if (match === null) {
    throw new Error(`Not a dollar amount: ${JSON.stringify(text)}`)
  }
  const [, sign, whole, fraction = '0'] = match
  const cents = Number(whole.replaceAll(',', '')) * 100 + Number(fraction.padEnd(2, '0'))
  return sign ? -cents : cents
}

/** Cents from a field, or undefined while what's typed isn't an amount. */
export function tryCents(text: string): number | undefined {
  try {
    return parseDollars(text)
  } catch {
    return undefined
  }
}

/** The same, for an amount that has to be above $0. */
export function tryPositiveCents(text: string): number | undefined {
  const cents = tryCents(text)
  return cents !== undefined && cents > 0 ? cents : undefined
}

export function formatCents(amount: number): string {
  const sign = amount < 0 ? '-' : ''
  const abs = Math.abs(amount)
  const dollars = Math.floor(abs / 100).toLocaleString('en-US')
  const cents = String(abs % 100).padStart(2, '0')
  return `${sign}$${dollars}.${cents}`
}

/** An amount as a field shows it, without the sign: 599 → "5.99". */
export const centsToField = (cents: number): string => formatCents(cents).replace('$', '')

/** Whole-percent discount when `face` value was bought for `price` (both cents, face > 0). */
export function discountPercent(price: number, face: number): number {
  return Math.round(((face - price) * 100) / face)
}

/** To the nearest dollar, for tight spaces: 599 → "$6". */
export function formatDollars(cents: number): string {
  return formatCents(Math.round(cents / 100) * 100).replace(/\.00$/, '')
}

import type { FilmSeen } from '../api/films'
import { longDate } from './dates'
import { COLORS, cover, DISPLAY, fontsReady, loadPoster, TEXT, titleCard, wrap } from './draw'
import { formatCents } from './money'

export type Ticket = {
  /** The visit's id. */
  id: number
  /** Your 1st, 2nd, 3rd visit… */
  number: number
  title: string
  poster: string | null
  date: string
  theater: string
  /** Everyone it let in, you included. */
  admits: number
  price: number
}

/** A ticket for every visit, oldest first. */
export function ticketsFor(films: FilmSeen[], theaters: Map<number, string>): Ticket[] {
  return films
    .flatMap((film) => film.log.map((visit) => ({ film, visit })))
    .toSorted((a, b) => a.visit.date.localeCompare(b.visit.date) || a.visit.id - b.visit.id)
    .map(({ film, visit }, i) => ({
      id: visit.id,
      number: i + 1,
      title: film.title,
      poster: film.poster_url,
      date: visit.date,
      theater: theaters.get(visit.chain_id) ?? '',
      admits: visit.guest_count + 1,
      price: visit.amount,
    }))
}

export const priceOf = (ticket: Ticket) => (ticket.price === 0 ? 'Free' : formatCents(ticket.price))
export const numberOf = (ticket: Ticket) => `No. ${String(ticket.number).padStart(4, '0')}`

export const TICKET = { width: 760, height: 1320 }

const POSTER_HEIGHT = 850
const TEAR = 1110
const MARGIN = 48
const NOTCH = 26
const FAINT = '#6b696e'

/** Draw a ticket, unless `stale` says another one is wanted by the time its poster arrives. */
export async function drawTicket(
  canvas: HTMLCanvasElement,
  ticket: Ticket,
  stale: () => boolean,
): Promise<void> {
  const context = canvas.getContext('2d')
  if (!context) return
  const [poster] = await Promise.all([loadPoster(ticket.poster), fontsReady()])
  if (stale()) return
  const { width, height } = TICKET
  const inner = width - MARGIN * 2
  context.clearRect(0, 0, width, height)
  context.save()
  context.beginPath()
  context.roundRect(0, 0, width, height, 22)
  context.clip()
  context.fillStyle = COLORS.screen
  context.fillRect(0, 0, width, height)
  if (poster) cover(context, poster, 0, 0, width, POSTER_HEIGHT)
  else titleCard(context, ticket.title, 0, 0, width, POSTER_HEIGHT)

  // The title, as large as two lines allow.
  context.fillStyle = COLORS.house
  let size = 92
  let lines: string[]
  do {
    size -= 6
    context.font = `700 ${size}px ${DISPLAY}`
    lines = wrap(context, ticket.title, inner)
  } while (lines.length > 2 && size > 44)
  lines = lines.slice(0, 2)
  const titleTop = POSTER_HEIGHT + (lines.length === 1 ? 118 : 88)
  lines.forEach((line, i) => context.fillText(line, MARGIN, titleTop + i * size * 0.96, inner))
  context.font = `400 32px ${TEXT}`
  context.fillText(
    [longDate(ticket.date), ticket.theater].filter(Boolean).join(', '),
    MARGIN,
    TEAR - 34,
    inner,
  )

  // The stub.
  context.strokeStyle = FAINT
  context.lineWidth = 4
  context.lineCap = 'round'
  context.setLineDash([2, 15])
  context.beginPath()
  context.moveTo(NOTCH + 18, TEAR)
  context.lineTo(width - NOTCH - 18, TEAR)
  context.stroke()
  context.fillStyle = COLORS.velvet
  context.font = `700 84px ${DISPLAY}`
  context.fillText(`Admit ${ticket.admits}`, MARGIN, TEAR + 104)
  context.fillStyle = COLORS.house
  context.font = `400 32px ${TEXT}`
  context.fillText(priceOf(ticket), MARGIN, TEAR + 160)
  barcode(context, ticket, width - MARGIN - 300, TEAR + 44, 300, 84)
  context.textAlign = 'right'
  context.fillText(numberOf(ticket), width - MARGIN, TEAR + 172)
  context.textAlign = 'left'
  context.restore()

  // Bites out of both edges, where it tears.
  context.save()
  context.globalCompositeOperation = 'destination-out'
  for (const x of [0, width]) {
    context.beginPath()
    context.arc(x, TEAR, NOTCH, 0, Math.PI * 2)
    context.fill()
  }
  context.restore()
}

/** Bars that are always the same for the same visit. They don't scan as anything. */
function barcode(
  context: CanvasRenderingContext2D,
  ticket: Ticket,
  x: number,
  y: number,
  width: number,
  height: number,
) {
  let seed = Number(ticket.date.replaceAll('-', '')) + ticket.id * 7919
  const right = x + width
  while (x < right) {
    seed = (seed * 48271) % 2147483647
    const bar = 3 + (seed % 3) * 3
    context.fillRect(x, y, Math.min(bar, right - x), height)
    x += bar + 3 + (Math.floor(seed / 7) % 3) * 3
  }
}

import { useEffect, useRef, useState, type ReactNode, type RefObject, type TouchEvent } from 'react'
import { useSearchParams } from 'react-router'
import { useChains } from '../../api/chains'
import type { FilmSeen } from '../../api/films'
import { primaryButton, secondaryButton } from '../../components/buttons'
import { Poster } from '../../components/Poster'
import { longDate } from '../../lib/dates'
import { savePicture } from '../../lib/draw'
import { withParams } from '../../lib/params'
import { plural } from '../../lib/plural'
import { drawTicket, numberOf, priceOf, TICKET, ticketsFor, type Ticket } from '../../lib/ticket'

const SWIPE_PX = 45

type TicketsProps = { films: FilmSeen[]; viewPicker: ReactNode }

/** A ticket for every visit, to flip through and keep. */
export function Tickets({ films, viewPicker }: TicketsProps) {
  const [params, setParams] = useSearchParams()
  const chains = useChains()
  const [forward, setForward] = useState(true)
  const touchedAt = useRef<number | null>(null)
  const canvas = useRef<HTMLCanvasElement>(null)

  const theaters = new Map(chains.data?.map((chain) => [chain.id, chain.name]))
  const tickets = ticketsFor(films, theaters)
  const asked = tickets.findIndex((ticket) => String(ticket.id) === params.get('ticket'))
  const at = asked === -1 ? tickets.length - 1 : asked
  const ticket = tickets[at]

  function show(index: number) {
    if (index === at || !tickets[index]) return
    setForward(index > at)
    setParams((current) => withParams(current, { ticket: tickets[index].id }), {
      replace: true,
      preventScrollReset: true,
    })
  }

  // Always the latest `show`, without listening afresh on every render.
  const step = useRef<(by: number) => void>(() => {})
  useEffect(() => {
    step.current = (by) => show(at + by)
  })
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement
      // Arrows mean something else in a field, or in a window over this page.
      if (target.closest?.('input, select, textarea, [role="dialog"]')) return
      if (event.key === 'ArrowRight') step.current(1)
      else if (event.key === 'ArrowLeft') step.current(-1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  function handleTouchEnd(event: TouchEvent) {
    const moved = event.changedTouches[0].clientX - (touchedAt.current ?? 0)
    if (touchedAt.current !== null && Math.abs(moved) > SWIPE_PX) show(at + (moved < 0 ? 1 : -1))
    touchedAt.current = null
  }

  return (
    // Clipped, or a ticket sliding in would widen the page on a phone.
    <section className="-mx-4 overflow-x-clip px-4 md:-mx-7 md:px-7">
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <h1 className="mr-auto font-display text-4xl leading-none font-bold md:text-[2.75rem]">
          {plural(tickets.length, 'ticket stub')}
        </h1>
        {viewPicker}
      </div>
      <div className="grid gap-8 md:grid-cols-[minmax(0,24rem)_1fr] md:gap-14">
        <div className="flex flex-col items-center gap-6">
          <div
            onTouchStart={(event) => {
              touchedAt.current = event.touches[0].clientX
            }}
            onTouchEnd={handleTouchEnd}
            className="relative isolate w-full max-w-72 touch-pan-y md:max-w-none"
          >
            <span aria-hidden className="absolute inset-0 -z-10 rotate-3 rounded-xl bg-screen/15" />
            <span aria-hidden className="absolute inset-0 -z-10 -rotate-2 rounded-xl bg-screen/25" />
            {chains.isSuccess && (
              <Stub key={ticket.id} ticket={ticket} canvas={canvas} forward={forward} />
            )}
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            <button
              type="button"
              className={secondaryButton}
              disabled={at === 0}
              onClick={() => show(at - 1)}
            >
              Earlier
            </button>
            <button
              type="button"
              className={primaryButton}
              onClick={() =>
                canvas.current && savePicture(canvas.current, `ticket-${ticket.date}-${ticket.number}`)
              }
            >
              Save image
            </button>
            <button
              type="button"
              className={secondaryButton}
              disabled={at === tickets.length - 1}
              onClick={() => show(at + 1)}
            >
              Later
            </button>
          </div>
        </div>
        <ul
          aria-label="All tickets"
          className="grid grid-cols-[repeat(auto-fill,minmax(3.75rem,1fr))] content-start gap-2"
        >
          {tickets
            .map((each, i) => (
              <li key={each.id}>
                <button
                  type="button"
                  aria-label={`${each.title}, ${longDate(each.date)}`}
                  aria-current={i === at}
                  title={each.title}
                  onClick={() => show(i)}
                  className="block w-full cursor-pointer rounded-sm outline-offset-2 transition-[opacity,scale] duration-200 hover:scale-105 hover:opacity-100 aria-[current=false]:opacity-55 aria-[current=true]:outline-2 aria-[current=true]:outline-brass"
                >
                  <Poster url={each.poster} className="w-full" />
                </button>
              </li>
            ))
            .toReversed()}
        </ul>
      </div>
    </section>
  )
}

type StubProps = {
  ticket: Ticket
  canvas: RefObject<HTMLCanvasElement | null>
  forward: boolean
}

function Stub({ ticket, canvas, forward }: StubProps) {
  const drawn = JSON.stringify(ticket)
  useEffect(() => {
    let stale = false
    if (canvas.current) void drawTicket(canvas.current, JSON.parse(drawn) as Ticket, () => stale)
    return () => {
      stale = true
    }
  }, [canvas, drawn])
  const label = [
    numberOf(ticket),
    ticket.title,
    longDate(ticket.date),
    ticket.theater,
    `admit ${ticket.admits}`,
    priceOf(ticket),
  ]
  return (
    <>
      <canvas
        ref={canvas}
        {...TICKET}
        role="img"
        aria-label={label.filter(Boolean).join(', ')}
        className={`w-full drop-shadow-2xl ${forward ? 'animate-deal-next' : 'animate-deal-back'}`}
      />
      <p aria-live="polite" className="sr-only">
        {ticket.title}
      </p>
    </>
  )
}

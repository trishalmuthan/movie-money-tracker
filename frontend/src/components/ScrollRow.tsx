import { useEffect, useRef, useState, type ReactNode } from 'react'
import { scrollBehavior } from '../lib/motion'
import { BackIcon } from './icons'

const MOST_OF_IT = 0.8 // of the row's width a press, so you keep your place

type ScrollRowProps = { label: string; children: ReactNode }

/** A row that runs off the page's edges, with an arrow at each end that has more. It also swipes. */
export function ScrollRow({ label, children }: ScrollRowProps) {
  const row = useRef<HTMLUListElement>(null)
  const [more, setMore] = useState({ before: false, after: false })

  function measure() {
    const { scrollLeft, clientWidth, scrollWidth } = row.current!
    // Zoomed pages can stop a fraction of a pixel short of the end.
    const next = { before: scrollLeft > 1, after: scrollLeft + clientWidth < scrollWidth - 1 }
    setMore((now) => (now.before === next.before && now.after === next.after ? now : next))
  }

  useEffect(() => {
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [children])

  const turn = (direction: 1 | -1) =>
    row.current!.scrollBy({
      left: direction * row.current!.clientWidth * MOST_OF_IT,
      behavior: scrollBehavior(),
    })

  return (
    <div className="relative -mx-4 md:-mx-7">
      {/* A row that scrolls cuts off whatever leaves it, so its padding leaves room for a glow. */}
      <ul
        ref={row}
        aria-label={label}
        onScroll={measure}
        className="-mt-5 flex snap-x scroll-px-4 gap-2.5 overflow-x-auto px-4 pt-8 pb-6 [scrollbar-width:none] md:scroll-px-7 md:px-7"
      >
        {children}
      </ul>
      <Arrow label={`${label}: back`} side="left-2 md:left-3" shown={more.before} onClick={() => turn(-1)} />
      <Arrow
        label={`${label}: more`}
        side="right-2 md:right-3 [&>svg]:rotate-180"
        shown={more.after}
        onClick={() => turn(1)}
      />
    </div>
  )
}

type ArrowProps = { label: string; side: string; shown: boolean; onClick: () => void }

function Arrow({ label, side, shown, onClick }: ArrowProps) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={!shown}
      onClick={onClick}
      className={`absolute top-1/2 z-2 grid size-11 -translate-y-1/2 cursor-pointer place-items-center rounded-full border border-line bg-house/90 text-screen shadow-lg shadow-black/60 hover:scale-110 hover:border-brass hover:text-brass hover:shadow-glow active:scale-95 disabled:pointer-events-none disabled:opacity-0 ${side}`}
    >
      <BackIcon className="size-5" />
    </button>
  )
}

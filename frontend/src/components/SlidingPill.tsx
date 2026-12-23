import { useLayoutEffect, useRef } from 'react'

/**
 * The highlight behind the chosen one of several tabs, sliding when the choice changes.
 * Goes inside a positioned box; the chosen item carries `data-chosen` and sits above it (z-1).
 */
export function SlidingPill({ chosen }: { chosen: string }) {
  const pill = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const mark = pill.current!
    const box = mark.parentElement!
    const place = () => {
      const item = box.querySelector<HTMLElement>('[data-chosen]')
      mark.style.opacity = item ? '1' : '0'
      if (!item) return
      mark.style.width = `${item.offsetWidth}px`
      mark.style.height = `${item.offsetHeight}px`
      mark.style.translate = `${item.offsetLeft}px ${item.offsetTop}px`
    }
    place()
    if (typeof ResizeObserver === 'undefined') return
    // Fonts arriving and windows resizing move the tabs.
    const watcher = new ResizeObserver(place)
    watcher.observe(box)
    return () => watcher.disconnect()
  }, [chosen])
  return (
    <span
      ref={pill}
      aria-hidden
      className="pointer-events-none absolute top-0 left-0 rounded-md bg-velvet opacity-0 shadow-glow-soft transition-[translate,width,height,opacity] duration-300 ease-out"
    />
  )
}

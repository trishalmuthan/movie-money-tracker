import { useLayoutEffect, useRef, type RefObject } from 'react'

/**
 * When `order` changes, children of `list` glide from where they were to where they are now.
 * Each child needs a stable data-key.
 */
export function useGlide(list: RefObject<HTMLElement | null>, order: string) {
  const places = useRef(new Map<string, { x: number; y: number }>())

  useLayoutEffect(() => {
    const before = places.current
    const after = new Map<string, { x: number; y: number }>()
    const moves =
      typeof matchMedia === 'function' &&
      matchMedia('(prefers-reduced-motion: no-preference)').matches
    for (const child of (list.current?.children ?? []) as Iterable<HTMLElement>) {
      const key = child.dataset.key!
      const now = { x: child.offsetLeft, y: child.offsetTop }
      after.set(key, now)
      const old = before.get(key)
      if (moves && old && (old.x !== now.x || old.y !== now.y)) {
        child.animate([{ translate: `${old.x - now.x}px ${old.y - now.y}px` }, { translate: '0 0' }], {
          duration: 450,
          easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
        })
      }
    }
    places.current = after
  }, [list, order])
}

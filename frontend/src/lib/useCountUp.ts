import { useEffect, useRef, useState } from 'react'

const DURATION_MS = 650

const allowsMotion = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: no-preference)').matches

/** `target`, rolling up from the last value shown. Jumps straight there if motion is turned off. */
export function useCountUp(target: number): number {
  const [shown, setShown] = useState(() => (allowsMotion() ? 0 : target))
  const latest = useRef(shown)

  useEffect(() => {
    const from = latest.current
    const show = (value: number) => {
      latest.current = value
      setShown(value)
    }
    if (from === target) return
    if (!allowsMotion()) return show(target)
    let frame = 0
    const start = performance.now()
    const tick = (now: number) => {
      const progress = Math.min(1, Math.max(0, now - start) / DURATION_MS)
      show(Math.round(from + (target - from) * (1 - (1 - progress) ** 3)))
      if (progress < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    // A hidden tab gets no frames, so make sure the real figure always lands.
    const settle = setTimeout(() => show(target), DURATION_MS + 200)
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(settle)
    }
  }, [target])

  return shown
}

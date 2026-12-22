import confetti from 'canvas-confetti'
import { useEffect, useRef, useState } from 'react'
import { useBreakEven } from '../api/breakEven'

const NOTICE_MS = 6000

/** Celebrates the movie that makes this month's subscription pay for itself. */
export function PayoffParty() {
  const { data } = useBreakEven()
  const stillShort = useRef(new Set<string>())
  const [winner, setWinner] = useState('')

  useEffect(() => {
    if (!data) return
    const before = stillShort.current
    stillShort.current = new Set()
    for (const month of data.filter((m) => m.ongoing)) {
      const key = `${month.month}-${month.chain_id}`
      if (month.more_needed > 0) stillShort.current.add(key)
      else if (before.has(key)) {
        setWinner(month.chain_name)
        void confetti({
          particleCount: 140,
          spread: 100,
          origin: { y: 0.7 },
          colors: ['#d6a94f', '#eee7d7', '#c0567a', '#4f8fd0'],
          disableForReducedMotion: true,
          zIndex: 60,
        })
      }
    }
  }, [data])

  useEffect(() => {
    if (!winner) return
    const timer = setTimeout(() => setWinner(''), NOTICE_MS)
    return () => clearTimeout(timer)
  }, [winner])

  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 top-20 z-20 flex justify-center px-4">
      {winner && (
        <p className="animate-drop rounded-md bg-brass px-6 py-3 font-display text-2xl leading-tight font-bold text-house shadow-xl shadow-black/50">
          {winner} just paid for itself this month!
        </p>
      )}
    </div>
  )
}

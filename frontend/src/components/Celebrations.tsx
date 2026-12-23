import confetti from 'canvas-confetti'
import { useEffect, useRef, useState } from 'react'
import { useBadges } from '../api/badges'
import { useBreakEven, type PlanMonth } from '../api/breakEven'

const NOTICE_MS = 6000

/** Celebrates a subscription month that has just paid off, and badges you've just earned. */
export function Celebrations() {
  const { data: months } = useBreakEven()
  const { badges } = useBadges()
  const stillShort = useRef(new Set<string>())
  const notEarned = useRef(new Set<string>())
  const [notices, setNotices] = useState<string[]>([])

  useEffect(() => {
    const news: string[] = []
    if (months) {
      const ongoing = months.filter((m) => m.ongoing)
      const key = (m: PlanMonth) => `${m.month}-${m.chain_id}`
      const won = ongoing.filter((m) => m.more_needed === 0 && stillShort.current.has(key(m)))
      stillShort.current = new Set(ongoing.filter((m) => m.more_needed > 0).map(key))
      news.push(...won.map((m) => `${m.chain_name} just paid for itself this month!`))
    }
    if (badges) {
      const won = badges.filter((b) => b.earned !== null && notEarned.current.has(b.id))
      notEarned.current = new Set(badges.filter((b) => b.earned === null).map((b) => b.id))
      news.push(...won.map((b) => `New badge: ${b.name}`))
    }
    if (news.length === 0) return
    setNotices((shown) => [...shown, ...news])
    void confetti({
      particleCount: 140,
      spread: 100,
      origin: { y: 0.7 },
      colors: ['#f3bd4d', '#f5f3ef', '#c8283c', '#4a8fd8'],
      disableForReducedMotion: true,
      zIndex: 60,
    })
  }, [months, badges])

  useEffect(() => {
    if (notices.length === 0) return
    const timer = setTimeout(() => setNotices([]), NOTICE_MS)
    return () => clearTimeout(timer)
  }, [notices])

  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 top-20 z-20 flex flex-col items-center gap-2 px-4"
    >
      {notices.map((notice) => (
        <p
          key={notice}
          className="animate-drop rounded-md bg-brass px-6 py-3 font-display text-2xl leading-tight font-bold text-house shadow-xl shadow-black/50"
        >
          {notice}
        </p>
      ))}
    </div>
  )
}

import { headway, type Badge } from '../lib/badges'

const SCALLOPS = Array.from({ length: 24 }, (_, i) => {
  const angle = (i / 24) * Math.PI * 2
  return { x: 50 + 43 * Math.cos(angle), y: 50 + 43 * Math.sin(angle) }
})

/**
 * A badge: a brass coin once earned, and until then an outline that fills as you get closer.
 * For one that starts over, a fainter line behind shows your best.
 */
export function Coin({ badge, className = '' }: { badge: Badge; className?: string }) {
  const earned = badge.earned !== null
  const size = badge.mark.length > 4 ? 20 : badge.mark.length > 3 ? 24 : badge.mark.length > 2 ? 29 : 38
  return (
    <svg aria-hidden viewBox="0 0 100 100" className={className}>
      {earned ? (
        <g className="fill-brass">
          <circle cx="50" cy="50" r="43" />
          {SCALLOPS.map(({ x, y }) => (
            <circle key={`${x},${y}`} cx={x} cy={y} r="5.5" />
          ))}
          <circle cx="50" cy="50" r="35" className="fill-none stroke-house/45" strokeWidth="2" />
        </g>
      ) : (
        <g className="fill-none" strokeWidth="5">
          <circle cx="50" cy="50" r="43" className="stroke-line" />
          {badge.have > headway(badge) && <Arc part={badge.have} whole={badge.need} className="stroke-brass/25" />}
          {headway(badge) > 0 && <Arc part={headway(badge)} whole={badge.need} className="stroke-brass" />}
        </g>
      )}
      <text
        x="50"
        y="51"
        textAnchor="middle"
        dominantBaseline="central"
        fontSize={size}
        className={`font-display font-bold ${earned ? 'fill-house' : 'fill-dim'}`}
      >
        {badge.mark}
      </text>
    </svg>
  )
}

function Arc({ part, whole, className }: { part: number; whole: number; className: string }) {
  return (
    <circle
      cx="50"
      cy="50"
      r="43"
      pathLength={whole}
      strokeDasharray={`${part} ${whole}`}
      transform="rotate(-90 50 50)"
      className={className}
    />
  )
}

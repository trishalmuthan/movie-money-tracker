import type { Badge } from '../lib/badges'

const SCALLOPS = Array.from({ length: 24 }, (_, i) => {
  const angle = (i / 24) * Math.PI * 2
  return { x: 50 + 43 * Math.cos(angle), y: 50 + 43 * Math.sin(angle) }
})

/** A badge: a brass coin once earned, and until then an outline that fills as you get closer. */
export function Coin({ badge, className = '' }: { badge: Badge; className?: string }) {
  const earned = badge.earned !== null
  const size = badge.mark.length > 3 ? 24 : badge.mark.length > 2 ? 29 : 38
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
          {badge.have > 0 && (
            <circle
              cx="50"
              cy="50"
              r="43"
              pathLength={badge.need}
              strokeDasharray={`${badge.have} ${badge.need}`}
              transform="rotate(-90 50 50)"
              className="stroke-brass/80"
            />
          )}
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

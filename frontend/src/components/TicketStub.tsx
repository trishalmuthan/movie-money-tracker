type TicketStubProps = { used: boolean; className?: string; delay?: number }

/** A cinema ticket: brass once it's used, an outline while it's still to come. */
export function TicketStub({ used, className = '', delay = 0 }: TicketStubProps) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 50 30"
      style={{ animationDelay: `${delay}ms` }}
      className={`animate-drop ${used ? 'fill-brass stroke-brass' : 'fill-transparent stroke-dim/60'} ${className}`}
    >
      <path
        strokeWidth="1.5"
        strokeDasharray={used ? undefined : '3 2.5'}
        d="M4 2h42a2 2 0 0 1 2 2v6a5 5 0 0 0 0 10v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-6a5 5 0 0 0 0-10V4a2 2 0 0 1 2-2z"
      />
      {used && (
        <path
          className="fill-none stroke-house"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M18 15.500l5 5 9.500-10.500"
        />
      )}
    </svg>
  )
}

import type { ReactNode } from 'react'

function Icon({ children, className = 'size-4' }: { children: ReactNode; className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 16 16"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`${className} fill-none stroke-current stroke-[1.5]`}
    >
      {children}
    </svg>
  )
}

/** Its lid lifts while a button in the `group/delete` group is hovered. */
export const BinIcon = () => (
  <Icon>
    <path
      d="M2.5 4.5h11M6 4.5v-2h4v2"
      className="origin-[13px_4px] transition-[rotate,translate] duration-200 group-hover/delete:-translate-y-px group-hover/delete:rotate-14"
    />
    <path d="M4 6.5l.5 7h7l.5-7M6.8 8.5v3M9.2 8.5v3" />
  </Icon>
)

export const PencilIcon = () => (
  <Icon>
    <path d="M10.8 2.7l2.5 2.5-7.8 7.8-3.1.6.6-3.1zM9.2 4.3l2.5 2.5" />
  </Icon>
)

export const SearchIcon = ({ className }: { className?: string }) => (
  <Icon className={className}>
    <path d="M7 12A5 5 0 1 0 7 2a5 5 0 0 0 0 10zM10.7 10.7L14 14" />
  </Icon>
)

export const BackIcon = ({ className }: { className?: string }) => (
  <Icon className={className}>
    <path d="M10 3L5 8l5 5" />
  </Icon>
)

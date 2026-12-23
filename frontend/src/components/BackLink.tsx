import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { quietButton } from './buttons'
import { BackIcon } from './icons'

/** The way back from a page that isn't in the main menu. */
export function BackLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} viewTransition className={`group -ml-2.5 mb-4 inline-flex items-center gap-1.5 ${quietButton}`}>
      <BackIcon className="size-3.5 transition-[translate] duration-200 group-hover:-translate-x-1" />
      {children}
    </Link>
  )
}

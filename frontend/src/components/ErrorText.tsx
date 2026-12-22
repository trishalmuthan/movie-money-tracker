import type { ReactNode } from 'react'

/** Something went wrong: shown in the warning colour and read out by screen readers. */
export function ErrorText({ className = '', children }: { className?: string; children: ReactNode }) {
  return (
    <p role="alert" className={`${className} text-warn`.trim()}>
      {children}
    </p>
  )
}

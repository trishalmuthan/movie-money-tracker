import type { ReactNode } from 'react'

type SectionProps = { id: string; title: string; action?: ReactNode; children: ReactNode }

/** One group of settings. */
export function Section({ id, title, action, children }: SectionProps) {
  return (
    <section aria-labelledby={id} className="rounded-xl bg-house-raised/70 p-5 md:p-6">
      <div className="mb-3 flex min-h-9 items-center justify-between gap-4">
        <h2 id={id} className="font-display text-2xl leading-tight font-bold">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  )
}

import type { ReactNode } from 'react'

/** A page's title and intro. Every route renders one, so each page has exactly one h1. */
export function Page({ title, intro, back, children }: { title: string; intro?: ReactNode; back?: ReactNode; children?: ReactNode }) {
  return (
    <section>
      {back}
      <h1 className="font-display text-4xl leading-none font-bold md:text-[2.75rem]">
        {title}
      </h1>
      {intro && <p className="mt-3 max-w-prose text-dim">{intro}</p>}
      {children && <div className="mt-6">{children}</div>}
    </section>
  )
}

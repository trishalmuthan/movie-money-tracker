import { useState } from 'react'

type PortraitProps = { name: string; url: string | null; className?: string }

/** Someone's photo, or their initials. Decorative: their name is always written nearby. */
export function Portrait({ name, url, className = '' }: PortraitProps) {
  const [failed, setFailed] = useState<string>()
  const box = `aspect-[2/3] overflow-hidden rounded-sm ${className}`
  if (url && failed !== url) {
    return (
      <img
        src={url}
        alt=""
        loading="lazy"
        onError={() => setFailed(url)}
        className={`${box} bg-house-raised object-cover`}
      />
    )
  }
  const words = name.split(' ')
  const initials = words[0][0] + (words.length > 1 ? words.at(-1)![0] : '')
  return (
    <div aria-hidden className={`${box} @container grid place-items-center bg-velvet`}>
      <span className="font-display text-[40cqw] leading-none font-bold">{initials}</span>
    </div>
  )
}

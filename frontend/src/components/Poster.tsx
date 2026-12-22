import { useState, type CSSProperties } from 'react'

type PosterProps = {
  url: string | null | undefined
  /** Shown on a title card when there's no poster. Leave it out where the title is beside it. */
  title?: string
  className?: string
  style?: CSSProperties
}

/** A film's poster, or a card in its place. Decorative: the film's name is always written nearby. */
export function Poster({ url, title, className = '', style }: PosterProps) {
  const [failed, setFailed] = useState<string>()
  const box = `aspect-[2/3] shrink-0 overflow-hidden rounded-sm ${className}`
  if (url && failed !== url) {
    return (
      <img
        src={url}
        alt=""
        loading="lazy"
        onError={() => setFailed(url)}
        style={style}
        className={`${box} bg-house-raised object-cover`}
      />
    )
  }
  return (
    <div aria-hidden="true" style={style} className={`${box} flex items-end bg-velvet`}>
      {title && (
        <span className="line-clamp-5 p-3 font-display text-2xl leading-none font-bold break-words">
          {title}
        </span>
      )}
    </div>
  )
}

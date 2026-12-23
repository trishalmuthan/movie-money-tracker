import { motion, type Variants } from 'motion/react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { FilmSeen } from '../../api/films'
import { primaryButton } from '../../components/buttons'
import { Poster } from '../../components/Poster'
import { savePicture } from '../../lib/draw'
import { plural } from '../../lib/plural'
import { useCountUp } from '../../lib/useCountUp'
import { COLLAGE, drawCollage, type Picture } from './collage'

const RISE: Variants = {
  hidden: { opacity: 0, y: 36 },
  shown: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 170, damping: 20 } },
}

/** Rises into place with the rest of its slide. */
export function Rise({ className, children }: { className: string; children: ReactNode }) {
  return (
    <motion.div variants={RISE} className={className}>
      {children}
    </motion.div>
  )
}

export function Big({ as = 'h2', children }: { as?: 'h1' | 'h2'; children: ReactNode }) {
  const Heading = motion[as]
  return (
    <Heading
      variants={RISE}
      className="font-display text-6xl leading-[0.95] font-bold text-balance md:text-[7.5rem]"
    >
      {children}
    </Heading>
  )
}

export const Hero = ({ children }: { children: ReactNode }) => (
  <span className="text-brass tabular-nums">{children}</span>
)

export function Small({ children }: { children: ReactNode }) {
  return (
    <motion.p variants={RISE} className="my-4 max-w-prose text-lg text-screen/80 md:text-2xl">
      {children}
    </motion.p>
  )
}

export function Count({ to }: { to: number }) {
  const shown = useCountUp(to)
  return (
    <>
      <span aria-hidden>{shown}</span>
      <span className="sr-only">{to}</span>
    </>
  )
}

/** A hand of posters, spreading as it lands. */
export function Fan({ films }: { films: FilmSeen[] }) {
  const middle = (films.length - 1) / 2
  return (
    <div aria-hidden className="mb-14 flex pl-4">
      {films.map((film, i) => (
        <motion.div
          key={film.log[0].id}
          variants={{
            hidden: { opacity: 0, x: (middle - i) * 60, rotate: 0 },
            shown: {
              opacity: 1,
              x: 0,
              y: Math.abs(i - middle) * 10,
              rotate: (i - middle) * 7,
              transition: { type: 'spring', stiffness: 120, damping: 14 },
            },
          }}
          className="-mr-8 w-24 origin-bottom md:-mr-12 md:w-40"
        >
          <Poster url={film.poster_url} title={film.title} className="w-full shadow-xl shadow-black/60" />
        </motion.div>
      ))}
    </div>
  )
}

export function Row({ films }: { films: FilmSeen[] }) {
  return (
    <motion.div
      aria-hidden
      variants={{ shown: { transition: { staggerChildren: 0.09 } } }}
      className="mt-6 flex flex-wrap gap-2 md:gap-3"
    >
      {films.slice(0, 10).map((film) => (
        <motion.div key={film.log[0].id} variants={RISE} className="w-14 md:w-28">
          <Poster url={film.poster_url} title={film.title} className="w-full" />
        </motion.div>
      ))}
    </motion.div>
  )
}

type CollageProps = {
  picture: Picture
  /** "2026" or "November 2026" */
  when: string
  /** What to call the saved image. */
  file: string
}

export function Collage({ picture, when, file }: CollageProps) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let current = true
    if (canvas.current) {
      void drawCollage(canvas.current, picture).then(() => current && setReady(true))
    }
    return () => {
      current = false
    }
  }, [picture])

  return (
    <div className="flex min-h-0 grow flex-col items-center justify-center gap-5 py-4 md:flex-row md:gap-14">
      <motion.canvas
        ref={canvas}
        {...COLLAGE}
        role="img"
        aria-label={`Posters of the ${plural(picture.films.length, 'film')} you saw in ${when}`}
        variants={RISE}
        className="max-h-full min-h-0 max-w-full rounded-md object-contain shadow-2xl shadow-black/60"
      />
      <div className="shrink-0 text-center md:text-left">
        <motion.h2 variants={RISE} className="hidden font-display text-6xl leading-none font-bold md:block">
          That's a wrap
        </motion.h2>
        <motion.div variants={RISE} className="md:mt-6">
          <button
            type="button"
            className={primaryButton}
            disabled={!ready}
            onClick={() => canvas.current && savePicture(canvas.current, file)}
          >
            Save as an image
          </button>
        </motion.div>
      </div>
    </div>
  )
}

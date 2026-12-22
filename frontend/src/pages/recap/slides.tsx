import { motion, type Variants } from 'motion/react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { FilmSeen } from '../../api/films'
import { primaryButton } from '../../components/buttons'
import { Money } from '../../components/Money'
import { Poster } from '../../components/Poster'
import { isCurrentYear, longDate, monthLabel, todayIso } from '../../lib/dates'
import { savePicture } from '../../lib/draw'
import { formatCents } from '../../lib/money'
import { plural } from '../../lib/plural'
import { useCountUp } from '../../lib/useCountUp'
import { COLLAGE, drawCollage } from './collage'
import type { Recap } from './recap'

export type Slide = { key: string; poster: string | null; content: ReactNode }

const RISE: Variants = {
  hidden: { opacity: 0, y: 36 },
  shown: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 170, damping: 20 } },
}

const month = (yearMonth: string) => monthLabel(yearMonth).split(' ')[0]

/** The slides worth showing: one with nothing to say is left out. */
export function slidesFor(recap: Recap): Slide[] {
  const { year, figures, films, bestMonth, priciest, busiest, genres, longest, theaters } = recap
  const hours = Math.round(recap.minutes / 60)
  const posterOf = (i: number) => films[i % films.length]?.poster_url ?? null
  const slides: (Slide | false | undefined)[] = [
    {
      key: 'title',
      poster: posterOf(films.length - 1),
      content: (
        <>
          <Fan films={films.slice(-5)} />
          <Big as="h1">Your {year} at the theater</Big>
          <Small>{isCurrentYear(year) ? `So far, through ${longDate(todayIso())}` : 'The whole year'}</Small>
        </>
      ),
    },
    {
      key: 'movies',
      poster: posterOf(0),
      content: (
        <>
          <Big>
            <Hero><Count to={figures.movies} /></Hero> {figures.movies === 1 ? 'visit' : 'visits'}
          </Big>
          {hours > 0 && (
            <Small>
              That's {plural(hours, 'hour')} in the dark.
              {longest && ` Your longest sit was ${longest.title}, at ${Math.floor(longest.minutes / 60)}h ${longest.minutes % 60}m.`}
            </Small>
          )}
        </>
      ),
    },
    theaters.length > 0 && {
      key: 'theater',
      poster: posterOf(4),
      content: (
        <>
          <Small>Your home theater</Small>
          <Big><Hero>{theaters[0].name}</Hero></Big>
          <Small>
            {theaters.length === 1
              ? 'You went nowhere else.'
              : `${theaters[0].visits} of your ${plural(figures.movies, 'visit')}. The rest were at ${theaters
                  .slice(1)
                  .map((theater) => theater.name)
                  .join(' and ')}.`}
          </Small>
        </>
      ),
    },
    {
      key: 'spent',
      poster: posterOf(1),
      content: (
        <>
          <Big>
            You spent <Hero><Money cents={figures.spent} /></Hero>
          </Big>
          {figures.cost_per_movie !== null && figures.full_price_per_movie !== null && (
            <Small>
              Your own seat came to {formatCents(figures.cost_per_movie)} a visit, against{' '}
              {formatCents(figures.full_price_per_movie)} at full price.
            </Small>
          )}
        </>
      ),
    },
    bestMonth && {
      key: 'best',
      poster: posterOf(2),
      content: (
        <>
          <Small>Your best-value month</Small>
          <Big><Hero>{month(bestMonth.month)}</Hero></Big>
          <Small>
            {plural(bestMonth.movies, 'visit')} worth {formatCents(bestMonth.worth)}, for a{' '}
            {formatCents(bestMonth.fee)} fee at {bestMonth.chain_name}.
          </Small>
        </>
      ),
    },
    busiest.months.length > 0 && {
      key: 'busiest',
      poster: busiest.films[0]?.poster_url ?? null,
      content: (
        <>
          <Small>You couldn't stay away in</Small>
          <Big><Hero>{busiest.months.map(month).join(' and ')}</Hero></Big>
          <Small>
            {plural(busiest.movies, 'visit')}
            {busiest.months.length > 1 ? ' in each month.' : ' in one month.'}
          </Small>
          <Row films={busiest.films} />
        </>
      ),
    },
    priciest && {
      key: 'priciest',
      poster: priciest.film.poster_url,
      content: (
        <div className="flex flex-col gap-8 md:flex-row md:items-center md:gap-14">
          <motion.div variants={RISE} className="w-36 md:w-64">
            <Poster url={priciest.film.poster_url} title={priciest.film.title} className="w-full shadow-2xl shadow-black/60" />
          </motion.div>
          <div>
            <Small>Your priciest outing</Small>
            <Big>
              {priciest.film.title} <Hero><Money cents={priciest.visit.amount} /></Hero>
            </Big>
            <Small>
              On {longDate(priciest.visit.date)}
              {priciest.visit.guest_count > 0 && `, with ${plural(priciest.visit.guest_count, 'guest')}`}.
            </Small>
          </div>
        </div>
      ),
    },
    genres.length > 0 && {
      key: 'genre',
      poster: posterOf(3),
      content: (
        <>
          <Small>What got you to the theater</Small>
          <Big><Hero>{genres.map((genre) => genre.name).join(' and ')}</Hero></Big>
          <Small>
            {genres[0].movies} of your {plural(figures.movies, 'visit')}
            {genres.length > 1 && ' each'}.
          </Small>
        </>
      ),
    },
    { key: 'collage', poster: null, content: <Collage recap={recap} /> },
  ]
  return slides.filter((slide) => !!slide)
}

function Big({ as = 'h2', children }: { as?: 'h1' | 'h2'; children: ReactNode }) {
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

const Hero = ({ children }: { children: ReactNode }) => (
  <span className="text-brass tabular-nums">{children}</span>
)

function Small({ children }: { children: ReactNode }) {
  return (
    <motion.p variants={RISE} className="my-4 max-w-prose text-lg text-screen/80 md:text-2xl">
      {children}
    </motion.p>
  )
}

function Count({ to }: { to: number }) {
  const shown = useCountUp(to)
  return (
    <>
      <span aria-hidden>{shown}</span>
      <span className="sr-only">{to}</span>
    </>
  )
}

/** A hand of posters, spreading as it lands. */
function Fan({ films }: { films: FilmSeen[] }) {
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

function Row({ films }: { films: FilmSeen[] }) {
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

function Collage({ recap }: { recap: Recap }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let current = true
    if (canvas.current) {
      void drawCollage(canvas.current, recap).then(() => current && setReady(true))
    }
    return () => {
      current = false
    }
  }, [recap])

  return (
    <div className="flex min-h-0 grow flex-col items-center justify-center gap-5 py-4 md:flex-row md:gap-14">
      <motion.canvas
        ref={canvas}
        {...COLLAGE}
        role="img"
        aria-label={`Posters of the ${plural(recap.films.length, 'film')} you saw in ${recap.year}`}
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
            onClick={() => canvas.current && savePicture(canvas.current, `my-${recap.year}-at-the-theater`)}
          >
            Save as an image
          </button>
        </motion.div>
      </div>
    </div>
  )
}

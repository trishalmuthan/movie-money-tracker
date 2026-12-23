import type { ReactNode } from 'react'
import { Money } from '../../components/Money'
import { Poster } from '../../components/Poster'
import { isCurrentYear, longDate, monthLabel, todayIso } from '../../lib/dates'
import { formatCents } from '../../lib/money'
import { plural } from '../../lib/plural'
import type { Recap } from './recap'
import { Big, Collage, Count, Fan, Hero, Rise, Row, Small } from './slideParts'

export type Slide = { key: string; poster: string | null; content: ReactNode }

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
          <Rise className="w-36 md:w-64">
            <Poster url={priciest.film.poster_url} title={priciest.film.title} className="w-full shadow-2xl shadow-black/60" />
          </Rise>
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
    { key: 'collage', poster: null, content: (
        <Collage
          picture={{ title: `My ${year} at the theater`, films, visits: figures.movies, minutes: recap.minutes }}
          when={String(year)}
          file={`my-${year}-at-the-theater`}
        />
      ) },
  ]
  return slides.filter((slide) => !!slide)
}

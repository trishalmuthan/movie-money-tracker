import { Money } from '../../components/Money'
import { monthBefore, monthLabel } from '../../lib/dates'
import { formatCents } from '../../lib/money'
import { plural } from '../../lib/plural'
import type { MonthRecap } from './month'
import { Big, Collage, Count, Fan, Hero, Row, Small } from './slideParts'
import type { Slide } from './slides'

const nameOf = (month: string) => monthLabel(month).split(' ')[0]

/** A month in a handful of slides: one with nothing to say is left out. */
export function monthSlides(recap: MonthRecap): Slide[] {
  const { month, films, visits, minutes, spent, plan, together, buddy } = recap
  const name = nameOf(month)
  const hours = Math.round(minutes / 60)
  const posterOf = (i: number) => films[i % films.length].poster_url
  const paidOff = plan?.more_needed === 0
  const slides: (Slide | false | undefined)[] = [
    {
      key: 'title',
      poster: posterOf(films.length - 1),
      content: (
        <>
          <Fan films={films.slice(-5)} />
          <Big as="h1">Your {name} at the theater</Big>
          <Small>{monthLabel(month)}</Small>
        </>
      ),
    },
    {
      key: 'visits',
      poster: posterOf(0),
      content: (
        <>
          <Big>
            <Hero><Count to={visits} /></Hero> {visits === 1 ? 'visit' : 'visits'}
          </Big>
          <Small>
            {[hours > 0 && `That's ${plural(hours, 'hour')} in the dark.`, compared(recap)]
              .filter(Boolean)
              .join(' ')}
          </Small>
          <Row films={films} />
        </>
      ),
    },
    plan && {
      key: 'plan',
      poster: posterOf(1),
      content: (
        <>
          <Big>
            {plan.chain_name} <Hero>{paidOff ? 'paid for itself' : `was ${plural(plan.more_needed, 'visit')} short`}</Hero>
          </Big>
          <Small>
            {plural(plan.movies, 'visit')} there, worth {formatCents(plan.worth)}, for a{' '}
            {formatCents(plan.fee)} fee.
          </Small>
        </>
      ),
    },
    together > 0 && {
      key: 'company',
      poster: posterOf(2),
      content: (
        <>
          <Big>
            {buddy ? <>You went with <Hero>{buddy.name}</Hero></> : <>You had <Hero>company</Hero></>}
          </Big>
          <Small>
            {buddy
              ? `${buddy.visits} of your ${plural(visits, 'visit')}, together.`
              : `Someone came along on ${together} of your ${plural(visits, 'visit')}.`}
          </Small>
        </>
      ),
    },
    {
      key: 'spent',
      poster: posterOf(3),
      content: (
        <>
          <Big>
            {spent === 0 ? (
              <>You spent <Hero>nothing</Hero></>
            ) : (
              <>
                You {spent < 0 ? 'got back' : 'spent'} <Hero><Money cents={Math.abs(spent)} /></Hero>
              </>
            )}
          </Big>
          <Small>
            {spent < 0 ? 'More came back to your bank than left it.' : 'What left your bank, gift cards you bought included.'}
          </Small>
        </>
      ),
    },
    {
      key: 'collage',
      poster: null,
      content: (
        <Collage
          picture={{ title: `My ${name} at the theater`, films, visits, minutes }}
          when={monthLabel(month)}
          file={`my-${month}-at-the-theater`}
        />
      ),
    },
  ]
  return slides.filter((slide) => !!slide)
}

function compared({ month, visits, before, asBusy }: MonthRecap): string {
  if (before === null) return ''
  if (asBusy === null) return visits > 1 ? 'Your busiest month yet.' : ''
  const last = nameOf(monthBefore(month))
  if (visits > before) {
    return asBusy < monthBefore(monthBefore(month))
      ? `Your most since ${monthLabel(asBusy)}.`
      : `${visits - before} more than in ${last}.`
  }
  return visits === before ? `The same as ${last}.` : `${before - visits} fewer than in ${last}.`
}

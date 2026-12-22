import type { ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import type { FilmSeen } from '../api/films'
import { Poster } from '../components/Poster'
import { RadioGroup } from '../components/RadioGroup'
import { longDate, monthLabel, todayIso } from '../lib/dates'
import { withParams } from '../lib/params'
import { plural } from '../lib/plural'

type Seen = { id: number; title: string; poster: string | null }

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

type FilmCalendarProps = { films: FilmSeen[]; viewPicker: ReactNode }

/** A year at a glance, with a poster on every day you went. */
export function FilmCalendar({ films, viewPicker }: FilmCalendarProps) {
  const [params, setParams] = useSearchParams()
  const byDay = new Map<string, Seen[]>()
  for (const film of films) {
    for (const visit of film.log) {
      const seen = { id: visit.id, title: film.title, poster: film.poster_url }
      byDay.set(visit.date, [...(byDay.get(visit.date) ?? []), seen])
    }
  }
  const years = [...new Set([...byDay.keys()].map((day) => day.slice(0, 4)))].toSorted().toReversed()
  const asked = params.get('year')
  const year = asked !== null && years.includes(asked) ? asked : years[0]
  const days = [...byDay].filter(([day]) => day.startsWith(year))
  const movies = days.reduce((total, [, seen]) => total + seen.length, 0)
  // Months that haven't come yet would only be empty boxes.
  const today = todayIso()
  const months = Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`)
    .filter((month) => month <= today.slice(0, 7) || days.some(([day]) => day.startsWith(month)))

  return (
    <section>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <h1 className="font-display text-4xl leading-none font-bold md:text-[2.75rem]">
            {plural(movies, 'movie')} in {year}
          </h1>
          <p className="mt-2 text-dim">{habit(days)}</p>
        </div>
        <RadioGroup
          label="Year"
          hideLabel
          value={year}
          options={years.map((value) => ({ value, label: value }))}
          onChange={(value) => setParams((current) => withParams(current, { year: value }))}
        />
        {viewPicker}
      </div>
      <div key={year} className="grid gap-x-8 gap-y-9 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {months.map((month, i) => (
          <Month
            key={month}
            month={month}
            today={today}
            byDay={byDay}
            delay={i * 45}
            linkTo={(id) => withParams(params, { film: id })}
          />
        ))}
      </div>
    </section>
  )
}

type MonthProps = {
  month: string
  today: string
  byDay: Map<string, Seen[]>
  delay: number
  linkTo: (visitId: number) => string
}

function Month({ month, today, byDay, delay, linkTo }: MonthProps) {
  const [year, number] = month.split('-').map(Number)
  const length = new Date(year, number, 0).getDate()
  const days = Array.from({ length }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)
  const movies = days.reduce((total, day) => total + (byDay.get(day)?.length ?? 0), 0)
  const name = monthLabel(month).split(' ')[0]
  return (
    <section aria-label={`${name}, ${plural(movies, 'movie')}`}>
      <h2 className="flex items-baseline justify-between">
        <span className="font-display text-2xl font-bold">{name}</span>
        {movies > 0 && <span className="money text-xl">{movies}</span>}
      </h2>
      <div className="mt-2 grid grid-cols-7 gap-1">
        {WEEKDAYS.map((day) => (
          <span key={day} aria-hidden className="text-center text-xs text-dim">
            {day[0]}
          </span>
        ))}
        {days.map((day, i) => {
          const seen = byDay.get(day) // a week without one stays short, so a year fits
          // The first day starts under its weekday; the rest follow.
          const style = i === 0 ? { gridColumnStart: weekday(day) + 1 } : undefined
          return seen ? (
            <div
              key={day}
              style={{ ...style, animationDelay: `${delay + i * 12}ms` }}
              className="flex aspect-2/3 animate-drop gap-px"
            >
              {seen.map((film) => (
                <Link
                  key={film.id}
                  to={linkTo(film.id)}
                  preventScrollReset
                  title={film.title}
                  aria-label={`${film.title}, ${longDate(day)}`}
                  className="relative h-full min-w-0 flex-1 rounded-sm transition-transform duration-200 ease-out hover:z-10 hover:scale-150 hover:shadow-lg hover:shadow-black/70 focus-visible:z-10"
                >
                  <Poster url={film.poster} className="aspect-auto! size-full" />
                </Link>
              ))}
            </div>
          ) : (
            <span
              key={day}
              aria-hidden
              style={style}
              className={`flex min-h-6 items-center justify-center rounded-sm text-xs tabular-nums ${
                day === today
                  ? 'font-bold text-brass outline outline-brass'
                  : `bg-house-raised/50 text-dim ${day > today ? 'opacity-40' : ''}`
              }`}
            >
              {i + 1}
            </span>
          )
        })}
      </div>
    </section>
  )
}

function weekday(iso: string): number {
  const [year, month, day] = iso.split('-').map(Number)
  return new Date(year, month - 1, day).getDay()
}

/** "Mostly on Tuesdays: 12 of 32.", when one weekday clearly leads. */
function habit(days: [string, Seen[]][]): string {
  const counts = WEEKDAYS.map(() => 0)
  for (const [day, seen] of days) counts[weekday(day)] += seen.length
  const total = counts.reduce((a, b) => a + b, 0)
  const most = Math.max(...counts)
  const leaders = counts.filter((count) => count === most).length
  if (total < 5 || leaders > 1) return 'Pick a poster for its visit.'
  return `Most often on a ${WEEKDAYS[counts.indexOf(most)]}: ${most} of ${total}.`
}

import { useFacts, type FilmSeen } from '../../api/films'
import { formatCents } from '../../lib/money'
import { plural } from '../../lib/plural'

const MOST_GENRES = 8

type FactsStripProps = {
  films: FilmSeen[]
  genre: string | null
  onGenre: (genre: string | null) => void
}

/** How long you've sat in a theater and what an hour cost, over genres that filter the wall. */
export function FactsStrip({ films, genre, onGenre }: FactsStripProps) {
  const { data } = useFacts()
  if (!data || data.minutes === 0) return null
  const missing = data.movies - data.timed_movies
  const genres = favourites(films)
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
      <div>
        <p className="font-display text-2xl leading-tight font-bold text-balance">
          {plural(Math.round(data.minutes / 60), 'hour')} in a theater seat
          {data.cost_per_hour !== null && `, at ${formatCents(data.cost_per_hour)} an hour`}
        </p>
        <p className="mt-1 text-sm text-dim">
          {data.longest && `Longest sit: ${data.longest.title}, ${duration(data.longest.minutes)}.`}
          {missing > 0 && ` Leaves out ${plural(missing, 'visit')} with no known length.`}
        </p>
      </div>
      <div role="group" aria-label="Show one genre" className="flex flex-wrap gap-1.5">
        {genres.map(([name, count]) => (
          <button
            key={name}
            type="button"
            aria-pressed={name === genre}
            aria-label={`${name}, ${plural(count, 'film')}`}
            onClick={() => onGenre(name === genre ? null : name)}
            className={`cursor-pointer rounded-full border px-3 py-1 text-sm transition-colors ${
              name === genre
                ? 'border-brass bg-brass text-house'
                : 'border-line hover:border-brass'
            }`}
          >
            {name} <span className="tabular-nums opacity-70">{count}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

/** 166 → "2h 46m" */
function duration(minutes: number): string {
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`
}

/** The genres you've seen the most films of. */
function favourites(films: FilmSeen[]): [string, number][] {
  const counts = new Map<string, number>()
  for (const name of films.flatMap((film) => film.genres)) {
    counts.set(name, (counts.get(name) ?? 0) + 1)
  }
  return [...counts]
    .toSorted((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, MOST_GENRES)
}

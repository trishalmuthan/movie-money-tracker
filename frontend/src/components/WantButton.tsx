import { useComingSoon, useWantFilm } from '../api/comingSoon'
import { errorMessage } from '../api/errors'
import { secondaryButton } from './buttons'
import { ErrorText } from './ErrorText'

type WantButtonProps = { tmdbId: number; title: string; className?: string }

/** Puts a film on your Coming soon list, or takes it off. */
export function WantButton({ tmdbId, title, className = '' }: WantButtonProps) {
  const { data } = useComingSoon()
  const save = useWantFilm()
  if (!data) return null
  const wanted = data.wanted.some((film) => film.tmdb_id === tmdbId)
  return (
    <>
      <button
        type="button"
        aria-pressed={wanted}
        aria-label={`Want to see ${title}`}
        disabled={save.isPending}
        onClick={() => save.mutate({ tmdbId, want: !wanted })}
        className={`${secondaryButton} aria-pressed:border-brass aria-pressed:bg-brass/15 aria-pressed:text-brass ${className}`}
      >
        {wanted ? 'On your list' : 'Want to see'}
      </button>
      {save.isError && <ErrorText className="mt-2">{errorMessage(save.error)}</ErrorText>}
    </>
  )
}

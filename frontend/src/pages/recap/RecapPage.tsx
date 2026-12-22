import { MotionConfig, motion } from 'motion/react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useChains } from '../../api/chains'
import { useBreakEven } from '../../api/breakEven'
import { useDashboard } from '../../api/dashboard'
import { errorMessage } from '../../api/errors'
import { useFacts, useFilms } from '../../api/films'
import { quietButton, secondaryButton } from '../../components/buttons'
import { buildRecap, type Recap } from './recap'
import { slidesFor } from './slides'

/** A year told one big fact at a time, ending with a picture to keep. */
export function RecapPage() {
  const year = Number(useParams().year)
  const dashboard = useDashboard()
  const films = useFilms()
  const plans = useBreakEven()
  const facts = useFacts(year)
  const chains = useChains()
  const failed = [dashboard, films, plans, facts, chains].find((query) => query.isError)
  const figures = dashboard.data?.years.find((y) => y.year === year)

  const recap = useMemo(
    () =>
      figures && films.data && plans.data && facts.data && chains.data
        ? buildRecap(figures, films.data, plans.data, facts.data, chains.data)
        : undefined,
    [figures, films.data, plans.data, facts.data, chains.data],
  )
  if (recap && recap.figures.movies > 0) return <Show recap={recap} />
  const message = failed
    ? errorMessage(failed.error)
    : dashboard.data && (!figures || figures.movies === 0)
      ? `You have no visits logged for ${year}.`
      : 'Loading…'
  return (
    <main className="flex min-h-dvh flex-col items-start justify-center gap-4 p-8">
      <h1 className="font-display text-4xl font-bold">Your year at the theater</h1>
      <p role={failed ? 'alert' : undefined}>{message}</p>
      <Link to="/" className="text-brass underline underline-offset-4">
        Back to the dashboard
      </Link>
    </main>
  )
}

function Show({ recap }: { recap: Recap }) {
  const navigate = useNavigate()
  const [at, setAt] = useState(0)
  const slides = useMemo(() => slidesFor(recap), [recap])
  const slide = slides[at]
  const last = at === slides.length - 1
  const home = `/?year=${recap.year}`

  useEffect(() => {
    const go = (step: number) =>
      setAt((now) => Math.min(slides.length - 1, Math.max(0, now + step)))
    function onKey(event: KeyboardEvent) {
      if (event.key === 'ArrowRight') go(1)
      else if (event.key === 'ArrowLeft') go(-1)
      else if (event.key === 'Escape') void navigate(home)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [slides.length, navigate, home])

  return (
    <MotionConfig reducedMotion="user">
      <main className="relative isolate flex h-dvh flex-col overflow-hidden">
        {slide.poster && (
          <img
            key={slide.poster}
            src={slide.poster}
            alt=""
            className="pointer-events-none absolute inset-0 -z-10 size-full scale-125 animate-glow object-cover opacity-25 blur-3xl"
          />
        )}
        <header className="flex items-center gap-4 px-5 pt-5 md:px-10">
          <div
            role="progressbar"
            aria-label="Slide"
            aria-valuemin={1}
            aria-valuemax={slides.length}
            aria-valuenow={at + 1}
            className="flex grow gap-1.5"
          >
            {slides.map((s, i) => (
              <span
                key={s.key}
                className={`h-1 grow rounded-full transition-colors duration-300 ${i <= at ? 'bg-brass' : 'bg-screen/20'}`}
              />
            ))}
          </div>
          <Link to={home} className={quietButton}>
            Close
          </Link>
        </header>
        <motion.section
          key={slide.key}
          aria-live="polite"
          initial="hidden"
          animate="shown"
          variants={{ shown: { transition: { staggerChildren: 0.14 } } }}
          className="flex min-h-0 grow flex-col justify-center px-6 md:px-[10vw]"
        >
          {slide.content}
        </motion.section>
        <footer className="flex justify-between px-5 pb-6 md:px-10">
          <button
            type="button"
            className={`${quietButton} disabled:invisible`}
            disabled={at === 0}
            onClick={() => setAt(at - 1)}
          >
            Back
          </button>
          {last ? (
            <button type="button" className={quietButton} onClick={() => setAt(0)}>
              Watch again
            </button>
          ) : (
            <button type="button" className={secondaryButton} autoFocus onClick={() => setAt(at + 1)}>
              Next
            </button>
          )}
        </footer>
      </main>
    </MotionConfig>
  )
}

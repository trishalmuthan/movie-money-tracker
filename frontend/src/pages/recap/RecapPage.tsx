import { MotionConfig, motion } from 'motion/react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useChains } from '../../api/chains'
import { useBreakEven } from '../../api/breakEven'
import { useDashboard } from '../../api/dashboard'
import { errorMessage } from '../../api/errors'
import { useFacts, useFilms } from '../../api/films'
import { quietButton, secondaryButton } from '../../components/buttons'
import { buildMonth } from './month'
import { monthSlides } from './monthSlides'
import { buildRecap } from './recap'
import { slidesFor, type Slide } from './slides'

/** A year ("2026") or a month ("2026-11") told one big fact at a time, ending with a picture to keep. */
export function RecapPage() {
  const period = useParams().period ?? ''
  return /^\d{4}-\d{2}$/.test(period) ? <MonthPage month={period} /> : <YearPage year={Number(period)} />
}

function MonthPage({ month }: { month: string }) {
  const dashboard = useDashboard()
  const films = useFilms()
  const plans = useBreakEven()
  const failed = [dashboard, films, plans].find((query) => query.isError)
  const recap = useMemo(
    () =>
      dashboard.data && films.data && plans.data
        ? buildMonth(month, dashboard.data, films.data, plans.data)
        : undefined,
    [month, dashboard.data, films.data, plans.data],
  )
  const slides = useMemo(() => recap && monthSlides(recap), [recap])
  if (slides) return <Show slides={slides} home={`/?year=${month.slice(0, 4)}`} />
  const none = recap === null && 'You have no visits logged for that month.'
  return <Waiting title="Your month at the theater" error={failed?.error} message={none || 'Loading…'} />
}

function YearPage({ year }: { year: number }) {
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
  const slides = useMemo(() => recap && slidesFor(recap), [recap])
  if (slides && recap!.figures.movies > 0) return <Show slides={slides} home={`/?year=${year}`} />
  const none = dashboard.data && (!figures || figures.movies === 0) && `You have no visits logged for ${year}.`
  return <Waiting title="Your year at the theater" error={failed?.error} message={none || 'Loading…'} />
}

function Waiting({ title, error, message }: { title: string; error: unknown; message: string }) {
  return (
    <main className="flex min-h-dvh flex-col items-start justify-center gap-4 p-8">
      <h1 className="font-display text-4xl font-bold">{title}</h1>
      <p role={error ? 'alert' : undefined}>{error ? errorMessage(error) : message}</p>
      <Link to="/" className="text-link">
        Back to the dashboard
      </Link>
    </main>
  )
}

function Show({ slides, home }: { slides: Slide[]; home: string }) {
  const navigate = useNavigate()
  const [at, setAt] = useState(0)
  const slide = slides[at]
  const last = at === slides.length - 1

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

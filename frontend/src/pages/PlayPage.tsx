import { useEffect, useRef, useState } from 'react'
import { useChains } from '../api/chains'
import { errorMessage } from '../api/errors'
import { useFilms } from '../api/films'
import { BackLink } from '../components/BackLink'
import { primaryButton } from '../components/buttons'
import { ErrorText } from '../components/ErrorText'
import { Page } from '../components/Page'
import { Poster } from '../components/Poster'
import { readBest, saveBest } from '../lib/bestScore'
import { buildRounds, type Round } from '../lib/quiz'

const ENOUGH = 4
const back = <BackLink to="/">Dashboard</BackLink>

/** How well do you remember your own visits? */
export function PlayPage() {
  const films = useFilms()
  const chains = useChains()
  const [game, setGame] = useState(1)
  const error = films.error ?? chains.error
  if (error) return <>{back}<ErrorText>{errorMessage(error)}</ErrorText></>
  if (!films.data || !chains.data) return <p className="text-dim">Loading…</p>
  return (
    <>
      {back}
      <Game
        key={game}
        deal={() => buildRounds(films.data, chains.data)}
        onAgain={() => setGame(game + 1)}
      />
    </>
  )
}

function Game({ deal, onAgain }: { deal: () => Round[]; onAgain: () => void }) {
  const [rounds] = useState(deal) // dealt once, so new data can't change a game under way
  const [guesses, setGuesses] = useState<number[]>([])
  const [at, setAt] = useState(0)
  if (rounds.length < ENOUGH) {
    return <Page title="How well do you remember?" intro="Log a few more visits and there'll be enough to ask you about." />
  }
  const right = guesses.filter((guess, i) => guess === rounds[i].answer).length
  if (at === rounds.length) return <Result right={right} total={rounds.length} onAgain={onAgain} />
  return (
    <section className="mx-auto max-w-2xl">
      <ol aria-label={`Question ${at + 1} of ${rounds.length}, ${right} right`} className="flex gap-1.5">
        {rounds.map((round, i) => (
          <li
            key={round.question + round.reveal}
            className={`h-1.5 grow rounded-full transition-colors duration-300 ${
              guesses[i] === undefined ? (i === at ? 'bg-screen/40' : 'bg-line') : guesses[i] === round.answer ? 'bg-correct' : 'bg-warn'
            }`}
          />
        ))}
      </ol>
      <Question
        key={at}
        round={rounds[at]}
        guess={guesses[at]}
        last={at === rounds.length - 1}
        onGuess={(guess) => setGuesses([...guesses, guess])}
        onNext={() => setAt(at + 1)}
      />
    </section>
  )
}

type QuestionProps = {
  round: Round
  guess: number | undefined
  last: boolean
  onGuess: (option: number) => void
  onNext: () => void
}

function Question({ round, guess, last, onGuess, onNext }: QuestionProps) {
  const heading = useRef<HTMLHeadingElement>(null)
  const next = useRef<HTMLButtonElement>(null)
  const guessed = guess !== undefined
  // Keep the keyboard on what matters: the new question, then the way on.
  useEffect(() => (guessed ? next : heading).current?.focus(), [guessed])
  const pictures = !round.film
  return (
    <div className="mt-8 animate-reveal">
      <div className="flex items-center gap-5">
        {round.film && (
          <Poster url={round.film.poster_url} title={round.film.title} className="w-24 shadow-lg shadow-black/50 sm:w-32" />
        )}
        <h1 ref={heading} tabIndex={-1} className="font-display text-3xl leading-tight font-bold text-balance outline-none md:text-4xl">
          {round.question}
        </h1>
      </div>
      <ul className={`mt-7 grid grid-cols-2 gap-3 ${pictures ? 'sm:gap-5' : ''}`}>
        {round.options.map(({ label, film }, i) => {
          const mark = !guessed ? undefined : i === round.answer ? 'right' : i === guess ? 'wrong' : 'other'
          return (
            <li key={label + i} className="flex justify-center">
              <button
                type="button"
                disabled={guessed}
                onClick={() => onGuess(i)}
                className={`h-full w-full rounded-lg border bg-house-raised p-3 font-semibold sm:p-4 sm:text-lg break-words enabled:cursor-pointer enabled:hover:border-brass/60 enabled:hover:shadow-glow enabled:active:scale-97 ${
                  mark === 'right'
                    ? 'border-correct bg-correct/15 text-correct shadow-glow-correct'
                    : mark === 'wrong'
                      ? 'border-warn text-warn'
                      : mark === 'other'
                        ? 'border-line opacity-50'
                        : 'border-line'
                }`}
              >
                {film && <Poster url={film.poster_url} className="mx-auto mb-3 w-full max-w-48" />}
                {mark === 'right' && <span aria-hidden>✓ </span>}
                {mark === 'wrong' && <span aria-hidden>✕ </span>}
                {label}
                {mark === 'right' && <span className="sr-only"> (right answer)</span>}
                {mark === 'wrong' && <span className="sr-only"> (your guess)</span>}
              </button>
            </li>
          )
        })}
      </ul>
      <div className="mt-6 flex min-h-14 items-center justify-between gap-4">
        <p role="status">
          {guessed && (
            <>
              <strong className={guess === round.answer ? 'text-correct' : 'text-warn'}>
                {guess === round.answer ? 'Right!' : 'Not quite.'}
              </strong>{' '}
              {round.reveal}
            </>
          )}
        </p>
        {guessed && (
          <button ref={next} type="button" onClick={onNext} className={`shrink-0 ${primaryButton}`}>
            {last ? 'See your score' : 'Next'}
          </button>
        )}
      </div>
    </div>
  )
}

function Result({ right, total, onAgain }: { right: number; total: number; onAgain: () => void }) {
  const [before] = useState(readBest)
  const share = right / total
  const best = before === null || share > before.right / before.total
  useEffect(() => {
    if (best) saveBest({ right, total })
  }, [best, right, total])
  return (
    <section className="mx-auto max-w-2xl animate-reveal py-10 text-center">
      <h1 className="font-display text-5xl leading-none font-bold md:text-6xl">
        <span className="text-brass tabular-nums">{right}</span> of {total}
      </h1>
      <p role="status" className="mt-4 text-lg">
        {share === 1
          ? 'You remember every one.'
          : share >= 0.75
            ? 'You were paying attention.'
            : share >= 0.5
              ? 'More than a few stuck with you.'
              : 'Maybe the seats were too comfortable.'}
      </p>
      {before && (
        <p className="mt-1 text-dim">
          {best ? `A new best, up from ${before.right} of ${before.total}` : `Your best is ${before.right} of ${before.total}`}
        </p>
      )}
      <button type="button" autoFocus onClick={onAgain} className={`mt-8 ${primaryButton}`}>
        Play again
      </button>
    </section>
  )
}

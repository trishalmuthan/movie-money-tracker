import type { Chain } from '../api/chains'
import type { FilmSeen } from '../api/films'
import { buddiesOf, outingsOf, type Outing } from './buddies'
import { daysBetween, longDate, monthLabel } from './dates'
import { guestsOf } from './guests'

export type Round = {
  question: string
  /** The film it's about, unless the films are the choices. */
  film?: FilmSeen
  options: { label: string; film?: FilmSeen }[]
  /** Which option is right. */
  answer: number
  /** What really happened, for once you've guessed. */
  reveal: string
}

export const ROUNDS = 8
const CHOICES = 4
/** Two visits closer than this are a coin toss, not a memory. */
const DAYS_APART = 21

type Random = () => number

function shuffle<T>(items: T[], random: Random): T[] {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

/** Questions about your own visits, each film coming up once. Fewer when there's little to ask. */
export function buildRounds(films: FilmSeen[], chains: Chain[], random: Random = Math.random): Round[] {
  const outings = outingsOf(films)
  const months = [...new Set(outings.map(({ visit }) => visit.date.slice(0, 7)))]
  const chainNames = new Map(chains.map((chain) => [chain.id, chain.name]))
  const visited = [...new Set(outings.map(({ visit }) => chainNames.get(visit.chain_id)))].filter((n) => n !== undefined)
  const buddies = buddiesOf(films).map((buddy) => buddy.name)
  const firstSeen = (film: FilmSeen) => film.log.map((visit) => visit.date).toSorted()[0]

  // Seen once, so there's one right answer about when, where and with whom.
  let once: Outing[] = shuffle(outings.filter(({ film }) => film.log.length === 1), random)
  let unused = shuffle(films, random)
  const spend = (...used: FilmSeen[]) => {
    once = once.filter(({ film }) => !used.includes(film))
    unused = unused.filter((film) => !used.includes(film))
  }

  function choose(outing: Outing, question: string, right: string, others: string[], reveal: string): Round {
    spend(outing.film)
    const wrong = shuffle(others.filter((other) => other !== right), random).slice(0, CHOICES - 1)
    const labels = shuffle([right, ...wrong], random)
    return {
      question, film: outing.film, options: labels.map((label) => ({ label })), answer: labels.indexOf(right), reveal,
    }
  }

  const askFirst = (): Round | undefined => {
    for (const one of unused) {
      const other = unused.find((film) => Math.abs(daysBetween(firstSeen(one), firstSeen(film))) >= DAYS_APART)
      if (!other) continue
      spend(one, other)
      const [first, second] = firstSeen(one) < firstSeen(other) ? [one, other] : [other, one]
      const options = shuffle([one, other], random)
      return {
        question: 'Which did you see first?',
        options: options.map((film) => ({ label: film.title, film })),
        answer: options.indexOf(first),
        reveal: `${first.title} was ${longDate(firstSeen(first))}, and ${second.title} was ${longDate(firstSeen(second))}.`,
      }
    }
  }
  const askMonth = (): Round | undefined => {
    const [outing] = once
    if (!outing || months.length < 3) return
    const { film, visit } = outing
    return choose(
      outing, `When did you see ${film.title}?`, monthLabel(visit.date), months.map(monthLabel), `It was ${longDate(visit.date)}.`,
    )
  }
  const askChain = (): Round | undefined => {
    const outing = once.find(({ visit }) => chainNames.has(visit.chain_id))
    if (!outing || visited.length < 2) return
    const { film, visit } = outing
    const chain = chainNames.get(visit.chain_id)!
    return choose(outing, `Where did you see ${film.title}?`, chain, visited, `${chain}, on ${longDate(visit.date)}.`)
  }
  const askCompany = (): Round | undefined => {
    // Settle the answer first, so "alone" isn't always the safe guess.
    const together = random() < 0.5
    const outing = once.find(({ visit }) => guestsOf(visit) > 0 === together)
    if (!outing) return
    const { film, visit } = outing
    const labels = ['I went alone', 'Someone came along']
    spend(film)
    const who = visit.buddies.length > 0 ? visit.buddies.join(', ') : 'Someone'
    return {
      question: `Did anyone come to ${film.title} with you?`,
      film,
      options: labels.map((label) => ({ label })),
      answer: together ? 1 : 0,
      reveal: together ? `${who} came along on ${longDate(visit.date)}.` : `Just you, on ${longDate(visit.date)}.`,
    }
  }
  const askBuddy = (): Round | undefined => {
    const outing = once.find(({ visit }) => visit.buddies.length > 0 && visit.buddies.length < buddies.length)
    if (!outing) return
    const { film, visit } = outing
    const [right] = shuffle(visit.buddies, random)
    const absent = buddies.filter((name) => !visit.buddies.includes(name))
    return choose(
      outing, `Who came to ${film.title} with you?`, right, absent, `${visit.buddies.join(', ')}, on ${longDate(visit.date)}.`,
    )
  }

  const rounds: Round[] = []
  // Buddies go first: few visits have names, so the others mustn't use them up.
  let kinds = [askBuddy, ...shuffle([askFirst, askMonth, askChain, askCompany], random)]
  while (rounds.length < ROUNDS && kinds.length > 0) {
    // A kind with nothing left to ask drops out.
    kinds = kinds.filter((ask) => {
      if (rounds.length === ROUNDS) return true
      const round = ask()
      if (round) rounds.push(round)
      return round !== undefined
    })
  }
  return shuffle(rounds, random)
}

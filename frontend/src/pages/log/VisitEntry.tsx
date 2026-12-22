import { useState, type FormEvent } from 'react'
import { useChains, type Chain } from '../../api/chains'
import { fieldErrors } from '../../api/errors'
import { useInTheaters } from '../../api/films'
import {
  useSaveVisit,
  useVisit,
  useVisits,
  type PaymentSource,
  type Visit,
  type VisitInput,
} from '../../api/visits'
import { primaryButton, quietButton } from '../../components/buttons'
import { Field } from '../../components/Field'
import { FilmField, type PickedFilm } from '../../components/FilmField'
import { LoadMessage, NeedsChainMessage } from '../../components/LoadProblem'
import { RadioGroup } from '../../components/RadioGroup'
import { SelectField } from '../../components/SelectField'
import { shortDate, todayIso } from '../../lib/dates'
import { formatCents, parseDollars } from '../../lib/money'
import { plural } from '../../lib/plural'
import type { EntryProps } from './LogPopup'

const PAYMENT_OPTIONS: { value: PaymentSource; label: string }[] = [
  { value: 'free', label: 'Free' },
  { value: 'gift_card', label: 'Gift card' },
  { value: 'bank', label: 'Bank' },
]

/** The form for logging a movie, or editing one. */
export function VisitEntry({ id, againId, pickId, ...form }: EntryProps) {
  const chains = useChains()
  const visits = useVisits()
  const visit = useVisit(id)
  const showings = useInTheaters(pickId !== undefined)

  if (visit.isError) return <LoadMessage what="visit" error={visit.error} />
  if (chains.isError) return <LoadMessage what="visit" error={chains.error} />
  if (chains.isPending || visits.isPending || showings.isLoading || (id !== undefined && visit.isPending)) {
    return <p className="text-dim">Loading…</p>
  }
  if (chains.data.length === 0) return <NeedsChainMessage what="Visits" />

  return (
    <VisitForm
      id={id}
      chains={chains.data}
      visit={visit.data}
      film={
        visit.data ??
        visits.data?.find((v) => v.id === againId) ??
        showings.data?.films.find((f) => f.tmdb_id === pickId)
      }
      last={visits.data?.[0]}
      {...form}
    />
  )
}

type Errors = Partial<
  Record<'date' | 'chain' | 'film' | 'myCost' | 'guests' | 'guestCost' | 'payment' | 'note' | 'form', string>
>

// API field name → form field, for errors the server reports.
const API_FIELDS: Record<string, Exclude<keyof Errors, 'form'>> = {
  date: 'date',
  chain_id: 'chain',
  title: 'film',
  my_cost: 'myCost',
  guest_count: 'guests',
  guest_cost: 'guestCost',
  payment_source: 'payment',
  note: 'note',
}

const dollars = (cents: number) => formatCents(cents).replace('$', '')

/** Cents for a cost field, or undefined while it doesn't parse. */
function tryCents(text: string): number | undefined {
  try {
    return parseDollars(text)
  } catch {
    return undefined
  }
}

/** Where the filled-in guests and prices came from, so they're never a surprise. */
function describeLast(last: Visit): string {
  const cost = last.my_cost + last.guest_cost
  const what = [
    last.guest_count > 0 && plural(last.guest_count, 'guest'),
    cost > 0 && formatCents(cost),
  ].filter(Boolean)
  return `Filled in from ${last.title} on ${shortDate(last.date)}: ${what.join(', ')}.`
}

type VisitFormProps = EntryProps & {
  chains: Chain[]
  visit: Visit | undefined
  /** What to fill the film in from: this visit, an earlier one, or one in theaters now. */
  film: Pick<Visit, 'title' | 'tmdb_id' | 'poster_url'> | undefined
  /** Your latest visit. A new one starts from where you went, with whom and what it cost. */
  last: Visit | undefined
}

function VisitForm({
  id,
  chains,
  visit,
  film: filmFrom,
  last,
  autoFocus,
  onSaved,
  onCancel,
}: VisitFormProps) {
  const save = useSaveVisit(id)
  const usual = visit ?? last

  const [date, setDate] = useState(visit?.date ?? todayIso())
  const [chainId, setChainId] = useState(String(usual?.chain_id ?? chains[0].id))
  const [filmTitle, setFilmTitle] = useState(filmFrom?.title ?? '')
  const [film, setFilm] = useState<PickedFilm | null>(
    filmFrom?.tmdb_id ? { tmdb_id: filmFrom.tmdb_id, poster_url: filmFrom.poster_url } : null,
  )
  const [myCost, setMyCost] = useState(dollars(usual?.my_cost ?? 0))
  const [guests, setGuests] = useState(String(usual?.guest_count ?? 0))
  const [guestCost, setGuestCost] = useState(dollars(usual?.guest_cost ?? 0))
  const [note, setNote] = useState(visit?.note ?? '')
  const [copied, setCopied] = useState(
    !visit && last !== undefined && last.my_cost + last.guest_cost + last.guest_count > 0,
  )
  // The payment source follows the costs (free at $0, otherwise bank or as last time) until you
  // pick one.
  const [chosenSource, setChosenSource] = useState<PaymentSource | undefined>(
    visit?.payment_source,
  )
  const [errors, setErrors] = useState<Errors>({})

  const total = (tryCents(myCost) ?? 0) + (tryCents(guestCost) ?? 0)
  const source: PaymentSource = chosenSource ?? (total === 0 ? 'free' : copied && last?.payment_source === 'gift_card' ? 'gift_card' : 'bank')

  function startBlank() {
    setMyCost(dollars(0))
    setGuests('0')
    setGuestCost(dollars(0))
    setCopied(false)
  }

  function validate(): { input?: VisitInput; errors: Errors } {
    const next: Errors = {}
    if (!date) next.date = 'Enter the date'
    if (!filmTitle.trim()) next.film = 'Enter the film'
    const my = tryCents(myCost)
    if (my === undefined || my < 0) next.myCost = 'Enter an amount like 6.50'
    const guestCents = tryCents(guestCost)
    if (guestCents === undefined || guestCents < 0) next.guestCost = 'Enter an amount like 13.00'
    const guestCount = Number(guests)
    if (!Number.isInteger(guestCount) || guestCount < 0) next.guests = 'Enter a whole number'
    else if ((guestCents ?? 0) > 0 && guestCount === 0) next.guests = 'Enter how many guests'
    if (my !== undefined && guestCents !== undefined) {
      const cost = my + guestCents
      if (source === 'free' && cost > 0) next.payment = "A visit that cost something can't be free"
      if (source !== 'free' && cost === 0) next.payment = 'Choose Free for a $0 visit'
    }
    if (Object.keys(next).length > 0) return { errors: next }
    return {
      errors: next,
      input: {
        date,
        chain_id: Number(chainId),
        title: filmTitle.trim(),
        my_cost: my!,
        guest_count: guestCount,
        guest_cost: guestCents!,
        payment_source: source,
        note: note.trim() || null,
        tmdb_id: film?.tmdb_id ?? null,
      },
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const { input, errors: found } = validate()
    setErrors(found)
    if (!input) return
    try {
      await save.mutateAsync(input)
      onSaved(`Saved ${input.title}`)
    } catch (error) {
      setErrors(fieldErrors(error, API_FIELDS))
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-6">
      <FilmField
        title={filmTitle}
        film={film}
        onChange={(title, picked) => {
          setFilmTitle(title)
          setFilm(picked)
        }}
        error={errors.film}
        autoFocus={autoFocus}
      />
      <div className="grid gap-6 sm:grid-cols-2">
        <Field
          label="Date"
          type="date"
          value={date}
          max={todayIso()}
          onChange={(e) => setDate(e.target.value)}
          error={errors.date}
        />
        <SelectField
          label="Chain"
          value={chainId}
          onChange={(e) => setChainId(e.target.value)}
          options={chains.map((c) => ({ value: String(c.id), label: c.name }))}
          error={errors.chain}
        />
      </div>
      {copied && last && (
        <p className="-mb-2 rounded-md bg-house-raised px-4 py-2.5 text-sm">
          {describeLast(last)}{' '}
          <button
            type="button"
            onClick={startBlank}
            className="cursor-pointer text-brass underline underline-offset-4"
          >
            Clear
          </button>
        </p>
      )}
      <div className="grid grid-cols-3 gap-4">
        <Field
          label="My ticket"
          value={myCost}
          onChange={(e) => setMyCost(e.target.value)}
          error={errors.myCost}
          inputMode="decimal"
        />
        <Field
          label="Guests"
          type="number"
          min={0}
          step={1}
          value={guests}
          onChange={(e) => setGuests(e.target.value)}
          error={errors.guests}
          inputMode="numeric"
        />
        <Field
          label="Guest tickets"
          value={guestCost}
          onChange={(e) => setGuestCost(e.target.value)}
          error={errors.guestCost}
          inputMode="decimal"
        />
      </div>
      <RadioGroup
        label="Paid with"
        value={source}
        options={PAYMENT_OPTIONS}
        onChange={setChosenSource}
        error={errors.payment}
      />
      <Field
        label="Note (optional)"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        error={errors.note}
        maxLength={200}
      />
      {errors.form && (
        <p role="alert" className="text-sm text-warn">
          {errors.form}
        </p>
      )}
      <div className="flex items-center gap-3">
        <button type="submit" className={primaryButton} disabled={save.isPending}>
          {id === undefined ? 'Save visit' : 'Save changes'}
        </button>
        <button type="button" className={quietButton} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  )
}

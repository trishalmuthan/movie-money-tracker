import { useState, type FormEvent } from 'react'
import { chainOptions, useChains, type Chain } from '../../api/chains'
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
import { Field } from '../../components/Field'
import { FilmField, type PickedFilm } from '../../components/FilmField'
import { LoadMessage, NeedsChainMessage } from '../../components/LoadProblem'
import { RadioGroup } from '../../components/RadioGroup'
import { SelectField } from '../../components/SelectField'
import { shortDate, todayIso } from '../../lib/dates'
import { describeGuests, guestsOf } from '../../lib/guests'
import { centsToField, formatCents, tryCents } from '../../lib/money'
import { PAID_FROM } from '../../lib/payment'
import { EntryFooter } from './EntryFooter'
import type { EntryProps } from './LogPopup'

const PAYMENT_OPTIONS: { value: PaymentSource; label: string }[] = [
  { value: 'free', label: 'Free' },
  ...PAID_FROM,
]

/** The form for a trip to the theater. */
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
  Record<'date' | 'chain' | 'film' | 'myCost' | 'guests' | 'guestCost' | 'joined' | 'payment' | 'note' | 'form', string>
>

// API field name → form field, for errors the server reports.
const API_FIELDS: Record<string, Exclude<keyof Errors, 'form'>> = {
  date: 'date',
  chain_id: 'chain',
  title: 'film',
  my_cost: 'myCost',
  guest_count: 'guests',
  guest_cost: 'guestCost',
  joined_count: 'joined',
  payment_source: 'payment',
  note: 'note',
}

/** Where the filled-in guests and prices came from, so they're never a surprise. */
function describeLast(last: Visit): string {
  const cost = last.my_cost + last.guest_cost
  const what = [describeGuests(last), cost > 0 && formatCents(cost)].filter(Boolean)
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
  const [myCost, setMyCost] = useState(centsToField(usual?.my_cost ?? 0))
  const [guests, setGuests] = useState(String(usual?.guest_count ?? 0))
  const [guestCost, setGuestCost] = useState(centsToField(usual?.guest_cost ?? 0))
  const [joined, setJoined] = useState(String(usual?.joined_count ?? 0))
  const [note, setNote] = useState(visit?.note ?? '')
  const [copied, setCopied] = useState(
    !visit && last !== undefined && last.my_cost + last.guest_cost + guestsOf(last) > 0,
  )
  // The payment source follows the costs (free at $0, otherwise bank or as last time) until you
  // pick one.
  const [chosenSource, setChosenSource] = useState<PaymentSource | undefined>(
    visit?.payment_source,
  )
  const [errors, setErrors] = useState<Errors>({})

  const total = (tryCents(myCost) ?? 0) + (tryCents(guestCost) ?? 0)
  const usualSource = copied && last?.payment_source === 'gift_card' ? 'gift_card' : 'bank'
  const source: PaymentSource = chosenSource ?? (total === 0 ? 'free' : usualSource)

  function startBlank() {
    setMyCost(centsToField(0))
    setGuests('0')
    setGuestCost(centsToField(0))
    setJoined('0')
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
    const joinedCount = Number(joined)
    if (!Number.isInteger(joinedCount) || joinedCount < 0) next.joined = 'Enter a whole number'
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
        joined_count: joinedCount,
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
          options={chainOptions(chains)}
          error={errors.chain}
        />
      </div>
      {copied && last && (
        <p className="-mb-2 rounded-md bg-house-raised px-4 py-2.5 text-sm">
          {describeLast(last)}{' '}
          <button
            type="button"
            onClick={startBlank}
            className="cursor-pointer text-link"
          >
            Clear
          </button>
        </p>
      )}
      <div className="grid grid-cols-2 items-start gap-4">
        <Field
          label="My ticket"
          value={myCost}
          onChange={(e) => setMyCost(e.target.value)}
          error={errors.myCost}
          inputMode="decimal"
        />
        <Field
          label="Guest tickets"
          value={guestCost}
          onChange={(e) => setGuestCost(e.target.value)}
          error={errors.guestCost}
          inputMode="decimal"
        />
        <Field
          label="Guests I paid for"
          type="number"
          min={0}
          step={1}
          value={guests}
          onChange={(e) => setGuests(e.target.value)}
          error={errors.guests}
          inputMode="numeric"
        />
        <Field
          label="Paid their own way"
          type="number"
          min={0}
          step={1}
          value={joined}
          onChange={(e) => setJoined(e.target.value)}
          error={errors.joined}
          inputMode="numeric"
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
      <EntryFooter
        error={errors.form}
        submitLabel={id === undefined ? 'Save visit' : 'Save changes'}
        busy={save.isPending}
        onCancel={onCancel}
      />
    </form>
  )
}

import { useState, type FormEvent } from 'react'
import {
  useChains,
  useCreateChain,
  useDeleteChain,
  useUpdateChain,
  type Chain,
  type ChainInput,
} from '../../api/chains'
import { ApiError, errorMessage } from '../../api/errors'
import { deleteButton, quietButton, secondaryButton } from '../../components/buttons'
import { ConfirmDelete } from '../../components/ConfirmDelete'
import { ErrorText } from '../../components/ErrorText'
import { Field } from '../../components/Field'
import { BinIcon, PencilIcon } from '../../components/icons'
import { centsToField, formatCents, tryCents } from '../../lib/money'
import { Section } from './Section'

/** What a ticket costs at each chain you go to, which is what your savings are measured against. */
export function ChainsSection() {
  const chains = useChains()
  const create = useCreateChain()
  const [adding, setAdding] = useState(false)
  const none = chains.data?.length === 0
  const open = adding || none

  return (
    <Section
      id="chains-heading"
      title="Ticket prices"
      action={
        !open && (
          <button type="button" aria-label="Add a chain" className={secondaryButton} onClick={() => setAdding(true)}>
            Add
          </button>
        )
      }
    >
      {chains.isPending ? (
        <p className="text-dim">Loading…</p>
      ) : chains.isError ? (
        <ErrorText>{errorMessage(chains.error)}</ErrorText>
      ) : none ? (
        <p className="text-dim">No chains yet. Add the one you go to and what a ticket costs there.</p>
      ) : (
        <ul className="divide-y divide-line">
          {chains.data.map((chain) => (
            <ChainRow key={chain.id} chain={chain} />
          ))}
        </ul>
      )}
      {open && (
        <div className="mt-4 animate-reveal">
          <ChainForm
            submitLabel="Add chain"
            onSubmit={async (input) => {
              await create.mutateAsync(input)
              setAdding(false)
            }}
            onCancel={none ? undefined : () => setAdding(false)}
          />
        </div>
      )}
    </Section>
  )
}

type RowMode = 'view' | 'edit' | 'confirm-delete'

function ChainRow({ chain }: { chain: Chain }) {
  const [mode, setMode] = useState<RowMode>('view')
  const update = useUpdateChain()
  const remove = useDeleteChain()

  return (
    <li aria-label={chain.name} className="py-2">
      {mode === 'edit' ? (
        <ChainForm
          initial={chain}
          submitLabel="Save"
          onSubmit={async (input) => {
            await update.mutateAsync({ id: chain.id, body: input })
            setMode('view')
          }}
          onCancel={() => setMode('view')}
        />
      ) : (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className="mr-auto">{chain.name}</span>
          <span className="tabular-nums">{formatCents(chain.standard_ticket_price)}</span>
          {mode === 'view' ? (
            <div className="-mr-2.5 flex">
              <button
                type="button"
                className={quietButton}
                title="Edit"
                aria-label={`Edit ${chain.name}`}
                onClick={() => setMode('edit')}
              >
                <PencilIcon />
              </button>
              <button
                type="button"
                className={deleteButton}
                title="Delete"
                aria-label={`Delete ${chain.name}`}
                onClick={() => {
                  remove.reset()
                  setMode('confirm-delete')
                }}
              >
                <BinIcon />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <span className="text-sm">Delete {chain.name}?</span>
              <ConfirmDelete
                busy={remove.isPending}
                onConfirm={() => remove.mutate(chain.id)}
                onCancel={() => setMode('view')}
              />
            </div>
          )}
        </div>
      )}
      {remove.isError && (
        <ErrorText className="mt-2 text-sm">{errorMessage(remove.error)}</ErrorText>
      )}
    </li>
  )
}

type ChainFormProps = {
  initial?: Chain
  submitLabel: string
  onSubmit: (input: ChainInput) => Promise<unknown>
  onCancel?: () => void
}

/** Add or edit a chain. Prices are typed in dollars and sent as cents. */
function ChainForm({ initial, submitLabel, onSubmit, onCancel }: ChainFormProps) {
  const [name, setName] = useState(initial?.name ?? '')
  const [price, setPrice] = useState(initial ? centsToField(initial.standard_ticket_price) : '')
  const [errors, setErrors] = useState<{ name?: string; price?: string; form?: string }>({})
  const [saving, setSaving] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const next: typeof errors = {}
    if (!name.trim()) next.name = 'Enter a name'
    const cents = tryCents(price)
    if (cents === undefined) next.price = 'Enter an amount like 15.00'
    else if (cents < 0) next.price = "A ticket price can't be negative"
    setErrors(next)
    if (Object.keys(next).length > 0 || cents === undefined) return

    setSaving(true)
    try {
      await onSubmit({ name: name.trim(), standard_ticket_price: cents })
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        setErrors({ name: error.message })
      } else if (error instanceof ApiError && Object.keys(error.fields).length > 0) {
        setErrors({ name: error.fields.name, price: error.fields.standard_ticket_price })
      } else {
        setErrors({ form: errorMessage(error) })
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-wrap items-start gap-3">
      <Field
        label="Chain name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        error={errors.name}
        maxLength={80}
        className="min-w-48 flex-1"
      />
      <Field
        label="Ticket price"
        value={price}
        onChange={(e) => setPrice(e.target.value)}
        error={errors.price}
        inputMode="decimal"
        placeholder="15.00"
        className="w-32"
      />
      <div className="flex gap-2 self-end pb-0.5">
        <button type="submit" className={secondaryButton} disabled={saving}>
          {submitLabel}
        </button>
        {onCancel && (
          <button type="button" className={quietButton} onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
      {errors.form && (
        <ErrorText className="w-full text-sm">{errors.form}</ErrorText>
      )}
    </form>
  )
}

import { useState } from 'react'
import { useChains, type Chain } from '../../api/chains'
import { errorMessage } from '../../api/errors'
import { useCreatePlan, usePlans, type Plan } from '../../api/plans'
import { quietButton, secondaryButton } from '../../components/buttons'
import { ErrorText } from '../../components/ErrorText'
import { todayIso } from '../../lib/dates'
import { hasEnded } from '../../lib/plans'
import { PlanForm } from './PlanForm'
import { PlanRow } from './PlanRow'
import { Section } from './Section'

/** What you pay now, with what you used to pay a click away. */
export function SubscriptionsSection() {
  const chains = useChains()
  const plans = usePlans()
  const [adding, setAdding] = useState(false)
  const ready = chains.data && plans.data
  const open = adding || plans.data?.length === 0

  return (
    <Section
      id="subscriptions-heading"
      title="Subscriptions"
      action={
        ready &&
        chains.data.length > 0 &&
        !open && (
          <button type="button" aria-label="Add a subscription" className={secondaryButton} onClick={() => setAdding(true)}>
            Add
          </button>
        )
      }
    >
      {ready ? (
        <Plans
          chains={chains.data}
          plans={plans.data}
          adding={open}
          onAdded={() => setAdding(false)}
        />
      ) : chains.isError || plans.isError ? (
        <ErrorText>{errorMessage(chains.error ?? plans.error)}</ErrorText>
      ) : (
        <p className="text-dim">Loading…</p>
      )}
    </Section>
  )
}

type PlansProps = { chains: Chain[]; plans: Plan[]; adding: boolean; onAdded: () => void }

function Plans({ chains, plans, adding, onAdded }: PlansProps) {
  const create = useCreatePlan()
  const [showPast, setShowPast] = useState(false)
  if (chains.length === 0) {
    return (
      <p>
        A subscription belongs to a theater chain.{' '}
        <a href="#chains-heading" className="text-link">
          Add a theater chain
        </a>{' '}
        first.
      </p>
    )
  }
  const nameOf = new Map(chains.map((c) => [c.id, c.name]))
  const newestFirst = plans.toSorted((a, b) => b.start_date.localeCompare(a.start_date))
  const today = todayIso()
  const past = newestFirst.filter((plan) => hasEnded(plan, today))
  const current = newestFirst.filter((plan) => !hasEnded(plan, today))
  const rows = (list: Plan[]) =>
    list.map((plan) => <PlanRow key={plan.id} plan={plan} chainName={nameOf.get(plan.chain_id) ?? ''} />)

  return (
    <>
      {current.length > 0 ? (
        <ul aria-label="Current subscriptions" className="divide-y divide-line">
          {rows(current)}
        </ul>
      ) : (
        <p className="text-dim">{past.length > 0 ? 'No current subscription.' : 'No subscriptions yet.'}</p>
      )}
      {adding && (
        <div className="mt-4 animate-reveal border-t border-line pt-4">
          <PlanForm
            chains={chains}
            onSubmit={async (input) => {
              await create.mutateAsync(input)
              onAdded()
            }}
            onCancel={plans.length > 0 ? onAdded : undefined}
          />
        </div>
      )}
      {past.length > 0 && (
        <div className="mt-3 border-t border-line pt-3">
          <button
            type="button"
            aria-expanded={showPast}
            className={`-ml-2.5 ${quietButton}`}
            onClick={() => setShowPast(!showPast)}
          >
            {showPast ? 'Hide past ones' : `Show ${past.length} past`}
          </button>
          {showPast && (
            <ul aria-label="Past subscriptions" className="mt-1 animate-reveal divide-y divide-line">
              {rows(past)}
            </ul>
          )}
        </div>
      )}
    </>
  )
}

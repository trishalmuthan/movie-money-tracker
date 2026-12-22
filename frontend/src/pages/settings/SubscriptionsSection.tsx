import type { ReactNode } from 'react'
import { useChains } from '../../api/chains'
import { errorMessage } from '../../api/errors'
import { useCreatePlan, usePlans } from '../../api/plans'
import { ErrorText } from '../../components/ErrorText'
import { PlanForm } from './PlanForm'
import { PlanRow } from './PlanRow'

export function SubscriptionsSection() {
  const chains = useChains()
  const plans = usePlans()
  const create = useCreatePlan()

  let body: ReactNode
  if (chains.isPending || plans.isPending) {
    body = <p className="mt-6 text-dim">Loading subscriptions…</p>
  } else if (chains.isError || plans.isError) {
    body = (
      <ErrorText className="mt-6">{errorMessage(chains.error ?? plans.error)}</ErrorText>
    )
  } else if (chains.data.length === 0) {
    body = (
      <p className="mt-6">
        A subscription belongs to a theater chain.{' '}
        <a href="#chains-heading" className="text-brass underline underline-offset-4">
          Add a theater chain
        </a>{' '}
        first.
      </p>
    )
  } else {
    const chainNames = new Map(chains.data.map((c) => [c.id, c.name]))
    // Same order as the chains above; a chain's periods oldest first.
    const sorted = [...plans.data].sort(
      (a, b) =>
        (chainNames.get(a.chain_id) ?? '').localeCompare(chainNames.get(b.chain_id) ?? '') ||
        a.start_date.localeCompare(b.start_date),
    )
    body = (
      <>
        {plans.data.length === 0 ? (
          <p className="mt-6">No subscriptions yet.</p>
        ) : (
          <ul className="mt-4 divide-y divide-velvet/60 border-y border-velvet/60">
            {sorted.map((plan) => (
              <PlanRow key={plan.id} plan={plan} chainName={chainNames.get(plan.chain_id) ?? ''} />
            ))}
          </ul>
        )}
        <div className="mt-6">
          <h3 className="mb-3 font-semibold">Add a subscription</h3>
          <PlanForm chains={chains.data} onSubmit={(input) => create.mutateAsync(input)} />
        </div>
      </>
    )
  }

  return (
    <section aria-labelledby="subscriptions-heading" className="max-w-2xl">
      <h2 id="subscriptions-heading" className="font-display text-3xl font-bold">
        Subscriptions
      </h2>
      <p className="mt-2 text-dim">
        Describe your subscription once and each month's fee is added to Money on its billing
        day. A price change starts a new period, so earlier months keep the price you paid.
      </p>
      {body}
    </section>
  )
}

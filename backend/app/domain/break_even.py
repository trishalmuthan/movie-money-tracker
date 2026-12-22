"""Did a subscription pay for itself? Its price against the tickets it replaced, by month. Pure.

This compares list prices. The dashboard's "saved vs. full price" also counts gift card discounts.
"""

import datetime as dt
from collections import defaultdict
from collections.abc import Sequence
from dataclasses import dataclass

from app.domain.fees import month_key
from app.domain.money import Cents
from app.domain.types import Ledger


@dataclass(frozen=True, slots=True)
class PlanSpan:
    chain_id: int
    amount: Cents
    start: dt.date
    end: dt.date | None

    def covers(self, day: dt.date) -> bool:
        return self.start <= day and (self.end is None or day <= self.end)


@dataclass(frozen=True, slots=True)
class PlanMonth:
    month: str  # YYYY-MM
    chain_id: int
    chain_name: str
    fee: Cents
    ticket_price: Cents
    movies: int  # mine, while subscribed
    worth: Cents  # full-price tickets for them, minus anything I still paid
    more_needed: int  # movies left to break even; 0 once it has paid off
    ongoing: bool


def break_even(ledger: Ledger, plans: Sequence[PlanSpan], today: dt.date) -> list[PlanMonth]:
    """Every month with a fee, newest first. The current one counts even before its fee is due."""
    fees: dict[tuple[str, int], Cents] = defaultdict(int)
    for fee in ledger.fees:
        fees[month_key(fee.date), fee.chain_id] += fee.amount
    now = month_key(today)
    for plan in plans:
        if plan.covers(today) and (now, plan.chain_id) not in fees:
            fees[now, plan.chain_id] = plan.amount

    chains = {chain.id: chain for chain in ledger.chains}
    months: list[PlanMonth] = []
    for (month, chain_id), fee in fees.items():
        chain = chains[chain_id]
        price = chain.standard_ticket_price
        if fee == 0 or price == 0:  # skipped, or nothing to compare with
            continue
        seen = [
            visit
            for visit in ledger.visits
            if visit.chain_id == chain_id
            and month_key(visit.date) == month
            and any(plan.chain_id == chain_id and plan.covers(visit.date) for plan in plans)
        ]
        worth = sum(max(0, price - visit.my_cost) for visit in seen)
        months.append(
            PlanMonth(
                month=month,
                chain_id=chain_id,
                chain_name=chain.name,
                fee=fee,
                ticket_price=price,
                movies=len(seen),
                worth=worth,
                more_needed=max(0, -((worth - fee) // price)),
                ongoing=month == now,
            )
        )
    return sorted(months, key=lambda m: (m.month, m.chain_name), reverse=True)

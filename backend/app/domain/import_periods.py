"""The subscription periods behind a sheet's fees: proposed, checked, and matched to each fee."""

import calendar
import datetime as dt
from collections import Counter
from collections.abc import Mapping, Sequence
from dataclasses import replace

from app.domain.import_types import Blocker, Existing, PlanPeriod, ProposedFee
from app.domain.types import PaymentSource


def propose_periods(fees: Sequence[ProposedFee]) -> tuple[PlanPeriod, ...]:
    """Consecutive fees with the same chain and amount form a period; the newest stays open."""
    groups: list[tuple[int, list[ProposedFee]]] = []  # (chain, its consecutive fees)
    for fee in sorted(fees, key=lambda f: f.date):
        if fee.chain_id is None:
            continue
        last = groups[-1][1][-1] if groups else None
        if last is not None and (last.chain_id, last.amount) == (fee.chain_id, fee.amount):
            groups[-1][1].append(fee)
        else:
            groups.append((fee.chain_id, [fee]))
    periods: list[PlanPeriod] = []
    for number, (chain_id, group) in enumerate(groups):
        first, last = group[0], group[-1]
        newest = number == len(groups) - 1
        # Most common billing day; a tie goes to the earliest fee's day.
        billing_day = Counter(min(f.date.day, 28) for f in group).most_common(1)[0][0]
        periods.append(
            PlanPeriod(
                chain_id=chain_id,
                amount=first.amount,
                billing_day=billing_day,
                start_date=first.date.replace(day=1),
                end_date=None if newest else _month_end(last.date),
                payment_source=last.payment_source,
            )
        )
    return tuple(periods)


def period_problems(
    periods: Sequence[PlanPeriod], existing: Existing, names: Mapping[int, str]
) -> list[Blocker]:
    problems: list[Blocker] = []
    for index, period in enumerate(periods):
        label = f"The {names.get(period.chain_id, 'unknown chain')} period from {day_label(period.start_date)}"
        if not 1 <= period.billing_day <= 28:
            problems.append(Blocker(None, f"{label} needs a billing day from 1 to 28"))
        if period.amount <= 0:
            problems.append(Blocker(None, f"{label} needs a price above $0.00"))
        if period.end_date is not None and period.end_date < period.start_date:
            problems.append(Blocker(None, f"{label} ends before it starts"))
        if period.payment_source is PaymentSource.FREE:
            problems.append(Blocker(None, f"{label} is paid by gift card or bank, not free"))
        for other in periods[index + 1 :]:
            if other.chain_id == period.chain_id and _overlaps(
                period, other.start_date, other.end_date
            ):
                problems.append(Blocker(None, f"{label} overlaps another imported period"))
        for plan in existing.plans:
            if plan.chain_id == period.chain_id and _overlaps(
                period, plan.start_date, plan.end_date
            ):
                problems.append(
                    Blocker(
                        None,
                        f"{label} overlaps a {names.get(plan.chain_id, '')} subscription already "
                        f"in the app (from {day_label(plan.start_date)})",
                    )
                )
    return problems


def assign_periods(
    fees: Sequence[ProposedFee],
    periods: Sequence[PlanPeriod],
    names: Mapping[int, str],
    blockers: list[Blocker],
) -> list[ProposedFee]:
    """Each imported fee becomes an edited charge of the period covering it; one per month."""
    assigned: list[ProposedFee] = []
    months: set[tuple[int, int, int]] = set()  # (period, year, month)
    for fee in sorted(fees, key=lambda f: f.key):
        if fee.chain_id is None:
            assigned.append(fee)
            continue
        chain = names.get(fee.chain_id, "")
        index = next(
            (
                i
                for i, p in enumerate(periods)
                if p.chain_id == fee.chain_id and _overlaps(p, fee.date, fee.date)
            ),
            None,
        )
        month = f"{calendar.month_name[fee.date.month]} {fee.date.year}"
        if index is None:
            blockers.append(
                Blocker(fee.key, f"No subscription period covers the {chain} fee in {month}")
            )
        elif (index, fee.date.year, fee.date.month) in months:
            blockers.append(Blocker(fee.key, f"Two {chain} fees in {month}: skip one"))
        else:
            months.add((index, fee.date.year, fee.date.month))
        assigned.append(replace(fee, period_index=index))
    return assigned


def _overlaps(period: PlanPeriod, start: dt.date, end: dt.date | None) -> bool:
    period_ends_first = period.end_date is not None and period.end_date < start
    other_ends_first = end is not None and end < period.start_date
    return not (period_ends_first or other_ends_first)


def _month_end(day: dt.date) -> dt.date:
    return day.replace(day=calendar.monthrange(day.year, day.month)[1])


def day_label(day: dt.date) -> str:
    return f"{day:%b} {day.day}, {day.year}"

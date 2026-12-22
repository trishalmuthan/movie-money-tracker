"""What the sheet import's review screen chooses, and what an import would write (spec §5.8)."""

import datetime as dt
from collections.abc import Mapping
from dataclasses import dataclass, field
from typing import Literal

from app.domain.importing import RowError
from app.domain.money import Cents
from app.domain.types import Chain, CreditDestination, PaymentSource

type RowKey = tuple[int, int]  # (file index, CSV line)


@dataclass(frozen=True, slots=True)
class SheetFile:
    name: str
    text: str


@dataclass(frozen=True, slots=True)
class ChainSpan:
    """Rows dated up to and including `until` belong to `chain_id`; None covers every later date."""

    until: dt.date | None
    chain_id: int


@dataclass(frozen=True, slots=True)
class RowChoice:
    skip: bool = False
    chain_id: int | None = None
    face_value: Cents | None = None  # giving a value confirms the card
    my_cost: Cents | None = None
    guest_cost: Cents | None = None
    payment_source: PaymentSource | None = None
    refund_destination: CreditDestination | None = None


@dataclass(frozen=True, slots=True)
class PlanPeriod:
    chain_id: int
    amount: Cents
    billing_day: int
    start_date: dt.date
    end_date: dt.date | None
    payment_source: PaymentSource


@dataclass(frozen=True, slots=True)
class Choices:
    cutoff: dt.date  # rows on or after it are the app's, not the sheet's
    chain_rule: tuple[ChainSpan, ...]
    rows: Mapping[RowKey, RowChoice] = field(default_factory=dict)
    fixes: Mapping[tuple[int, int, str], str] = field(default_factory=dict)  # (file, line, column)
    periods: tuple[PlanPeriod, ...] | None = None  # None: use the proposed periods


@dataclass(frozen=True, slots=True)
class ExistingPlan:
    chain_id: int
    start_date: dt.date
    end_date: dt.date | None


@dataclass(frozen=True, slots=True)
class Existing:
    chains: tuple[Chain, ...]
    plans: tuple[ExistingPlan, ...] = ()


@dataclass(frozen=True, slots=True)
class ProposedVisit:
    key: RowKey
    date: dt.date
    chain_id: int | None
    title: str
    my_cost: Cents
    guest_count: int
    guest_cost: Cents
    payment_source: PaymentSource


@dataclass(frozen=True, slots=True)
class ProposedCredit:
    key: RowKey
    date: dt.date
    chain_id: int | None
    amount: Cents
    destination: CreditDestination


@dataclass(frozen=True, slots=True)
class ProposedCard:
    key: RowKey
    date: dt.date
    chain_id: int | None
    price_paid: Cents
    face_value: Cents
    confirmed: bool


@dataclass(frozen=True, slots=True)
class ProposedFee:
    key: RowKey
    date: dt.date
    chain_id: int | None
    amount: Cents
    payment_source: PaymentSource
    period_index: int | None  # into Proposal.periods


@dataclass(frozen=True, slots=True)
class LeftOut:
    key: RowKey
    item: str
    date: dt.date | None
    reason: Literal["after_cutoff", "skipped"]


@dataclass(frozen=True, slots=True)
class Blocker:
    key: RowKey | None
    message: str


@dataclass(frozen=True, slots=True)
class FileTotals:
    name: str
    rows: int  # every non-blank row after the header, readable or not
    legacy_total: Cents  # every readable row, cutoff or not: compare with the sheet's own total
    tickets: int
    imported_total: Cents
    imported_tickets: int


@dataclass(frozen=True, slots=True)
class Proposal:
    visits: tuple[ProposedVisit, ...]
    credits: tuple[ProposedCredit, ...]
    cards: tuple[ProposedCard, ...]
    fees: tuple[ProposedFee, ...]
    periods: tuple[PlanPeriod, ...]
    left_out: tuple[LeftOut, ...]
    errors: tuple[tuple[int, RowError], ...]  # (file index, error), not fixed or skipped
    blockers: tuple[Blocker, ...]
    totals: tuple[FileTotals, ...]

    @property
    def ready(self) -> bool:
        return not self.errors and not self.blockers

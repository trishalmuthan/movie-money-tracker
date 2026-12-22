"""What a sheet import would write, given the files and the review screen's choices (spec §5.8).

Pure; no I/O. The API previews this as often as the review changes and commits it once.
"""

import datetime as dt
from collections.abc import Sequence
from dataclasses import dataclass, field

from app.domain.import_periods import assign_periods, day_label, period_problems, propose_periods
from app.domain.import_types import (
    Blocker,
    Choices,
    Existing,
    FileTotals,
    LeftOut,
    Proposal,
    ProposedCard,
    ProposedCredit,
    ProposedFee,
    ProposedVisit,
    RowChoice,
    RowKey,
    SheetFile,
)
from app.domain.importing import (
    FeeRow,
    GiftCardRow,
    RowError,
    SheetRow,
    VisitRow,
    classify,
    legacy_total,
    parse_sheet_csv,
    ticket_total,
)
from app.domain.money import format_cents
from app.domain.types import Chain, CreditDestination, PaymentSource


def build_proposal(files: Sequence[SheetFile], choices: Choices, existing: Existing) -> Proposal:
    read = _Reading()
    for index, file in enumerate(files):
        _read_file(read, index, file, choices)

    review = _Review(choices, existing)
    # Cards first: they decide whether later spending defaults to the card or the bank.
    cards = [review.card(key, row) for key, _, row in read.rows if isinstance(row, GiftCardRow)]
    visits: list[ProposedVisit] = []
    credits: list[ProposedCredit] = []
    fees: list[ProposedFee] = []
    for key, sheet_row, row in read.rows:
        if isinstance(row, FeeRow):
            fees.append(review.fee(key, row))
        elif isinstance(row, VisitRow):
            visit = review.visit(key, sheet_row, row)
            visits.append(visit)
            if row.refund:
                destination = review.choice(key).refund_destination or CreditDestination.BANK
                credits.append(
                    ProposedCredit(key, row.date, visit.chain_id, row.refund, destination)
                )

    blockers = review.blockers
    periods = choices.periods if choices.periods is not None else propose_periods(fees)
    blockers.extend(period_problems(periods, existing, review.chain_names))
    fees = assign_periods(fees, periods, review.chain_names, blockers)

    return Proposal(
        visits=tuple(visits),
        credits=tuple(credits),
        cards=tuple(cards),
        fees=tuple(fees),
        periods=tuple(periods),
        left_out=tuple(sorted(read.left_out, key=lambda o: o.key)),
        errors=tuple(read.errors),
        blockers=tuple(sorted(blockers, key=lambda b: (b.key is None, b.key or (0, 0)))),
        totals=tuple(read.totals),
    )


@dataclass(slots=True)
class _Reading:
    """Every file's rows, sorted into what to import, what to leave out and what can't be read."""

    rows: list[tuple[RowKey, SheetRow, FeeRow | GiftCardRow | VisitRow]] = field(
        default_factory=list
    )
    left_out: list[LeftOut] = field(default_factory=list)
    errors: list[tuple[int, RowError]] = field(default_factory=list)
    totals: list[FileTotals] = field(default_factory=list)


def _read_file(read: _Reading, index: int, file: SheetFile, choices: Choices) -> None:
    fixes = {(line, col): v for (f, line, col), v in choices.fixes.items() if f == index}
    parsed = parse_sheet_csv(file.text, fixes)
    skipped = {line for (f, line), c in choices.rows.items() if f == index and c.skip}

    skipped_errors: set[int] = set()  # a line can have several errors, but is left out once
    for error in parsed.errors:
        if error.line not in skipped:
            read.errors.append((index, error))
        elif error.line not in skipped_errors:
            skipped_errors.add(error.line)
            read.left_out.append(LeftOut((index, error.line), error.item, None, "skipped"))

    kept: list[SheetRow] = []
    for row in parsed.rows:
        key = (index, row.line)
        if row.line in skipped:
            read.left_out.append(LeftOut(key, row.item, row.date, "skipped"))
            continue
        if row.date >= choices.cutoff:
            read.left_out.append(LeftOut(key, row.item, row.date, "after_cutoff"))
            continue
        classified = classify(row)
        if isinstance(classified, RowError):
            read.errors.append((index, classified))
            continue
        read.rows.append((key, row, classified))
        kept.append(row)

    read.totals.append(
        FileTotals(
            name=file.name,
            rows=len(parsed.rows) + len({e.line for e in parsed.errors}),
            legacy_total=legacy_total(parsed),
            tickets=ticket_total(parsed),
            imported_total=sum(r.net_cost for r in kept),
            imported_tickets=sum(r.tickets or 0 for r in kept),
        )
    )


class _Review:
    """Turns rows into entries using your choices, noting what still blocks the import."""

    def __init__(self, choices: Choices, existing: Existing) -> None:
        self._choices = choices
        self._chains = existing.chains
        self._first_card: dict[int, dt.date] = {}  # by chain; filled in as cards are reviewed
        self.chain_names = {chain.id: chain.name for chain in existing.chains}
        self.blockers: list[Blocker] = []

    def choice(self, key: RowKey) -> RowChoice:
        return self._choices.rows.get(key, RowChoice())

    def card(self, key: RowKey, row: GiftCardRow) -> ProposedCard:
        chosen = self.choice(key)
        chain_id = self._card_chain(key, row, chosen)
        confirmed = chosen.face_value is not None
        face = chosen.face_value if chosen.face_value is not None else row.price_paid
        if not confirmed:
            name = self.chain_names.get(chain_id, "gift") if chain_id is not None else "gift"
            self._block(
                key,
                f"Confirm the value of the {format_cents(row.price_paid)} {name} card "
                f"from {day_label(row.date)}",
            )
        elif face < row.price_paid:
            self._block(key, "A card's value can't be less than what you paid")
        if chain_id is not None:
            self._first_card[chain_id] = min(row.date, self._first_card.get(chain_id, row.date))
        return ProposedCard(key, row.date, chain_id, row.price_paid, face, confirmed)

    def fee(self, key: RowKey, row: FeeRow) -> ProposedFee:
        chosen = self.choice(key)
        chain_id = self._chain(key, chosen, "fee", row.date)
        source = chosen.payment_source or self._default_payment(chain_id, row.date)
        if source is PaymentSource.FREE:
            self._block(key, "A fee is paid by gift card or bank, not free")
        return ProposedFee(key, row.date, chain_id, row.amount, source, None)

    def visit(self, key: RowKey, sheet_row: SheetRow, row: VisitRow) -> ProposedVisit:
        chosen = self.choice(key)
        chain_id = self._chain(key, chosen, "visit", row.date)
        mine = chosen.my_cost if chosen.my_cost is not None else row.my_cost
        guests = chosen.guest_cost if chosen.guest_cost is not None else row.guest_cost
        cost = max(sheet_row.net_cost, 0)
        if mine + guests != cost or mine < 0 or guests < 0:
            self._block(key, f"The split must add up to {format_cents(cost)}")
        if guests > 0 and row.guest_count == 0:
            self._block(key, "There are no guest tickets to put a cost on")
        default = PaymentSource.FREE if cost == 0 else self._default_payment(chain_id, row.date)
        source = chosen.payment_source or default
        if (source is PaymentSource.FREE) != (mine + guests == 0):
            self._block(key, "Free means $0.00; a visit with a cost is paid by gift card or bank")
        return ProposedVisit(
            key, row.date, chain_id, row.title, mine, row.guest_count, guests, source
        )

    def _card_chain(self, key: RowKey, row: GiftCardRow, chosen: RowChoice) -> int | None:
        """A card's own text can name its chain, which beats the date rule."""
        if chosen.chain_id is not None or row.chain_hint is None:
            return self._chain(key, chosen, "gift card", row.date)
        chain_id = _match_chain(row.chain_hint, self._chains)
        if chain_id is None:
            self._block(key, f"No chain named '{row.chain_hint}'. Add it in Settings or pick one")
        return chain_id

    def _chain(self, key: RowKey, chosen: RowChoice, what: str, day: dt.date) -> int | None:
        """The chain you picked, else the one your date rule gives."""
        if chosen.chain_id is not None:
            return chosen.chain_id
        for span in self._choices.chain_rule:
            if span.until is None or day <= span.until:
                return span.chain_id
        self._block(key, f"Pick a chain for the {what} on {day_label(day)}")
        return None

    def _default_payment(self, chain_id: int | None, day: dt.date) -> PaymentSource:
        bought = self._first_card.get(chain_id) if chain_id is not None else None
        paid_by_card = bought is not None and bought <= day
        return PaymentSource.GIFT_CARD if paid_by_card else PaymentSource.BANK

    def _block(self, key: RowKey, message: str) -> None:
        self.blockers.append(Blocker(key, message))


def _match_chain(hint: str, chains: Sequence[Chain]) -> int | None:
    """The chain a card's text names: exactly, else the only one sharing its leading words."""
    wanted = hint.lower().split()
    close: list[int] = []
    for chain in chains:
        name = chain.name.lower().split()
        if name == wanted:
            return chain.id
        shared = min(len(name), len(wanted))
        if name[:shared] == wanted[:shared]:  # "Regal" and "Regal Cinemas", either way round
            close.append(chain.id)
    return close[0] if len(close) == 1 else None

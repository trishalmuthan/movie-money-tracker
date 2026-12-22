"""Whether a subscription paid for itself, month by month."""

import datetime as dt

from app.domain.break_even import PlanSpan, break_even
from app.domain.types import Chain, FeeCharge, Ledger, PaymentSource, Visit

RIALTO = Chain(1, "Rialto", 1300)
PLAN = PlanSpan(1, 2999, dt.date(2026, 5, 24), None)
CARD, FREE, BANK = PaymentSource.GIFT_CARD, PaymentSource.FREE, PaymentSource.BANK


def _fee(id_: int, day: str, amount: int = 2999) -> FeeCharge:
    return FeeCharge(id_, 1, dt.date.fromisoformat(day), amount, CARD)


def _visit(id_: int, day: str, my_cost: int = 0, chain_id: int = 1) -> Visit:
    source = BANK if my_cost else FREE
    return Visit(id_, chain_id, dt.date.fromisoformat(day), my_cost, 0, 0, source)


def _run(fees: list[FeeCharge], visits: list[Visit], today: str, chain: Chain = RIALTO):
    ledger = Ledger(chains=(chain,), fees=tuple(fees), visits=tuple(visits))
    return break_even(ledger, [PLAN], dt.date.fromisoformat(today))


def test_the_third_movie_pays_for_a_2999_month_at_1300_a_ticket() -> None:
    days = ["2026-06-02", "2026-06-09", "2026-06-30"]
    fee = _fee(1, "2026-06-24")
    for seen, more in [(0, 3), (1, 2), (2, 1), (3, 0)]:
        visits = [_visit(i, day) for i, day in enumerate(days[:seen])]
        june = _run([fee], visits, "2026-07-01")[-1]
        assert (june.month, june.movies, june.more_needed) == ("2026-06", seen, more)
        assert june.worth == seen * 1300


def test_exactly_the_price_is_enough() -> None:
    month = _run(
        [_fee(1, "2026-06-24", 2600)],
        [_visit(1, "2026-06-01"), _visit(2, "2026-06-02")],
        "2026-07-01",
    )
    assert month[-1].more_needed == 0


def test_a_ticket_you_paid_for_only_counts_for_what_it_saved() -> None:
    june = _run([_fee(1, "2026-06-24")], [_visit(1, "2026-06-01", my_cost=650)], "2026-07-01")[-1]
    assert (june.worth, june.more_needed) == (650, 2)
    pricey = _run([_fee(1, "2026-06-24")], [_visit(1, "2026-06-01", my_cost=2000)], "2026-07-01")[
        -1
    ]
    assert pricey.worth == 0


def test_visits_before_the_plan_or_at_another_chain_dont_count() -> None:
    visits = [_visit(1, "2026-05-06"), _visit(2, "2026-05-24"), _visit(3, "2026-05-25", chain_id=2)]
    may = _run([_fee(1, "2026-05-24")], visits, "2026-06-30")
    assert next(m for m in may if m.month == "2026-05").movies == 1


def test_this_month_counts_before_its_fee_is_due() -> None:
    months = _run([_fee(1, "2026-11-24")], [_visit(1, "2026-12-18")], "2026-12-22")
    assert [(m.month, m.ongoing, m.fee, m.more_needed) for m in months] == [
        ("2026-12", True, 2999, 2),
        ("2026-11", False, 2999, 3),
    ]


def test_a_skipped_month_isnt_judged() -> None:
    assert _run([_fee(1, "2026-06-24", 0)], [], "2026-06-30") == []


def test_without_a_ticket_price_theres_nothing_to_compare() -> None:
    assert _run([_fee(1, "2026-06-24")], [], "2026-06-30", Chain(1, "Rialto", 0)) == []


def test_an_ended_plan_stops_and_a_price_change_is_one_month() -> None:
    old = PlanSpan(1, 2000, dt.date(2026, 6, 1), dt.date(2026, 7, 31))
    new = PlanSpan(1, 2500, dt.date(2026, 8, 1), dt.date(2026, 8, 31))
    fees = [_fee(1, "2026-06-05", 2000), _fee(2, "2026-07-05", 2000), _fee(3, "2026-08-05", 2500)]
    ledger = Ledger(chains=(RIALTO,), fees=tuple(fees), visits=(_visit(1, "2026-09-01"),))
    months = break_even(ledger, [old, new], dt.date(2026, 9, 10))
    assert [(m.month, m.fee) for m in months] == [
        ("2026-08", 2500),
        ("2026-07", 2000),
        ("2026-06", 2000),
    ]

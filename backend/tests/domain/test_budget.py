import datetime as dt

from app.domain.budget import year_end_estimate

JAN_1 = dt.date(2026, 1, 1)


def _estimate(spent: int, today: str, first: dt.date | None = JAN_1) -> int | None:
    return year_end_estimate(spent, 2026, first, dt.date.fromisoformat(today))


def test_carries_the_years_rate_to_december() -> None:
    assert _estimate(18250, "2026-07-02") == 36400  # 183 of 365 days gone
    assert _estimate(50000, "2026-12-31") == 50000


def test_too_early_to_say_in_the_first_two_months() -> None:
    assert _estimate(10000, "2026-02-28") is None
    assert _estimate(10000, "2026-03-01") is not None


def test_a_history_that_starts_mid_year_isnt_diluted() -> None:
    assert _estimate(10000, "2026-09-08", dt.date(2026, 6, 1)) == 21400  # 100 of 214 days


def test_only_the_current_year_has_an_estimate() -> None:
    assert _estimate(10000, "2027-06-01") is None
    assert _estimate(0, "2025-12-31") is None


def test_more_refunds_than_spending_isnt_carried_forward() -> None:
    assert _estimate(-500, "2026-07-02") == -500

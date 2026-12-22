"""Where a year's spending is heading. Pure; no I/O."""

import datetime as dt

from app.domain.money import Cents, div_round_half_up

ENOUGH_DAYS = 60  # one gift card in January would otherwise look like a huge year


def year_end_estimate(
    spent: Cents, year: int, first_entry: dt.date | None, today: dt.date
) -> Cents | None:
    """The year's total if spending keeps its pace, or None while there's too little to go on."""
    if today.year != year:
        return None
    start = max(dt.date(year, 1, 1), first_entry or today)
    gone = (today - start).days + 1
    if gone < ENOUGH_DAYS:
        return None
    if spent <= 0:
        return spent
    return div_round_half_up(spent * ((dt.date(year, 12, 31) - start).days + 1), gone)

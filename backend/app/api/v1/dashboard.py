import datetime as dt

from fastapi import APIRouter
from pydantic import BaseModel, ConfigDict

from app.api.deps import SessionDep, TodayDep
from app.domain import metrics
from app.domain.allocation import Allocation, allocate
from app.domain.metrics import Period
from app.domain.types import Ledger
from app.services.ledger import load_ledger

router = APIRouter(tags=["dashboard"])


class SpendingOut(BaseModel):
    """Adds up to `spent`. Refunds are zero or negative."""

    model_config = ConfigDict(from_attributes=True)

    gift_cards: int
    subscription: int  # paid by bank; a fee paid by gift card was spent when the card was bought
    my_tickets: int
    guest_tickets: int
    refunds: int


class Figures(BaseModel):
    spent: int
    spending: SpendingOut
    movies: int
    tickets: int
    cost_per_movie: int | None  # my share, after gift card discounts; null without movies
    full_price_per_movie: int | None  # the same movies at full price; null without movies
    cost_per_ticket: int | None  # everything spent over every ticket; null without tickets
    saved_vs_full_price: int
    gift_card_discounts: int


class MonthFigures(BaseModel):
    month: str  # YYYY-MM
    spent: int
    spending: SpendingOut
    movies: int


class YearFigures(Figures):
    year: int
    months: list[MonthFigures]  # oldest first, quiet months included


class DashboardOut(BaseModel):
    all_time: Figures
    years: list[YearFigures]  # newest first


@router.get("/dashboard", response_model=DashboardOut)
def get_dashboard(session: SessionDep, today: TodayDep) -> DashboardOut:
    ledger = load_ledger(session, today)
    alloc = allocate(ledger)
    entries = (*ledger.loads, *ledger.fees, *ledger.visits, *ledger.credits)
    dates = [entry.date for entry in entries]
    first, last = min(dates, default=today), max(dates, default=today)

    years: list[YearFigures] = []
    for year in range(last.year, first.year - 1, -1) if dates else ():
        start = first.month if year == first.year else 1
        end = last.month if year == last.year else 12
        years.append(
            YearFigures(
                **_figures(ledger, alloc, Period.year(year)).model_dump(),
                year=year,
                months=[_month(ledger, year, month) for month in range(start, end + 1)],
            )
        )
    return DashboardOut(all_time=_figures(ledger, alloc, Period(first, last)), years=years)


def _figures(ledger: Ledger, alloc: Allocation, period: Period) -> Figures:
    spending = metrics.spending(ledger, period)
    return Figures(
        spent=spending.total,
        spending=SpendingOut.model_validate(spending),
        movies=metrics.visit_count(ledger, period),
        tickets=metrics.ticket_count(ledger, period),
        cost_per_movie=metrics.cost_per_movie(ledger, alloc, period),
        full_price_per_movie=metrics.full_price_per_movie(ledger, period),
        cost_per_ticket=metrics.cost_per_ticket(ledger, period),
        saved_vs_full_price=metrics.unlimited_savings(ledger, alloc, period),
        gift_card_discounts=metrics.gift_card_discount(ledger, period),
    )


def _month(ledger: Ledger, year: int, month: int) -> MonthFigures:
    period = Period.month(year, month)
    spending = metrics.spending(ledger, period)
    return MonthFigures(
        month=f"{dt.date(year, month, 1):%Y-%m}",
        spent=spending.total,
        spending=SpendingOut.model_validate(spending),
        movies=metrics.visit_count(ledger, period),
    )

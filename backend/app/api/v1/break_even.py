from fastapi import APIRouter
from pydantic import BaseModel, ConfigDict
from sqlalchemy import select

from app.api.deps import SessionDep, TodayDep
from app.db import models
from app.domain.break_even import PlanMonth, PlanSpan, break_even
from app.services.ledger import load_ledger

router = APIRouter(tags=["dashboard"])


class PlanMonthOut(BaseModel):
    """A subscription month: its fee against the tickets it replaced."""

    model_config = ConfigDict(from_attributes=True)

    month: str  # YYYY-MM
    chain_id: int
    chain_name: str
    fee: int
    ticket_price: int
    movies: int
    worth: int
    more_needed: int  # 0 once it has paid off
    ongoing: bool


@router.get("/break-even", response_model=list[PlanMonthOut])
def get_break_even(session: SessionDep, today: TodayDep) -> list[PlanMonth]:
    """Every subscription month, newest first."""
    ledger = load_ledger(session, today)
    plans = [
        PlanSpan(plan.chain_id, plan.amount, plan.start_date, plan.end_date)
        for plan in session.scalars(select(models.SubscriptionPlan))
    ]
    return break_even(ledger, plans, today)

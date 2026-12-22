import datetime as dt
from typing import Annotated

from fastapi import APIRouter, Path
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.deps import SessionDep, TodayDep
from app.db import models
from app.domain import metrics
from app.domain.budget import year_end_estimate
from app.domain.metrics import Period
from app.services.ledger import load_ledger

router = APIRouter(prefix="/budgets", tags=["budgets"])

Year = Annotated[int, Path(ge=2000, le=2100)]


class BudgetIn(BaseModel):
    amount: int = Field(gt=0, le=100_000_00)


class BudgetOut(BaseModel):
    year: int
    amount: int | None  # null until you set one
    spent: int
    estimate: int | None  # the whole year at this pace; null when it's too early or not this year


def _out(session: Session, year: int, today: dt.date) -> BudgetOut:
    ledger = load_ledger(session, today)
    budget = session.get(models.Budget, year)
    spent = metrics.cash_out(ledger, Period.year(year))
    entries = (*ledger.loads, *ledger.fees, *ledger.visits, *ledger.credits)
    first = min((entry.date for entry in entries), default=None)
    return BudgetOut(
        year=year,
        amount=budget.amount if budget else None,
        spent=spent,
        estimate=year_end_estimate(spent, year, first, today),
    )


@router.get("/{year}", response_model=BudgetOut)
def get_budget(year: Year, session: SessionDep, today: TodayDep) -> BudgetOut:
    return _out(session, year, today)


@router.put("/{year}", response_model=BudgetOut)
def set_budget(year: Year, body: BudgetIn, session: SessionDep, today: TodayDep) -> BudgetOut:
    session.merge(models.Budget(year=year, amount=body.amount))
    session.commit()
    return _out(session, year, today)


@router.delete("/{year}", status_code=204)
def remove_budget(year: Year, session: SessionDep) -> None:
    budget = session.get(models.Budget, year)
    if budget is not None:
        session.delete(budget)
        session.commit()

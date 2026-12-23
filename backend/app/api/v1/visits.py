import datetime as dt
from typing import Annotated, Self

from fastapi import APIRouter, BackgroundTasks
from pydantic import BaseModel, Field, StringConstraints, model_validator
from sqlalchemy import select

from app.api.deps import (
    NowDep,
    SessionDep,
    SessionsDep,
    TmdbDep,
    TodayDep,
    get_or_404,
    reject_future,
    require_chain,
)
from app.api.film_result import poster_url
from app.api.v1.fields import BuddyName, Note
from app.db import models
from app.domain.types import PaymentSource
from app.services import buddies
from app.services.films import fetch_missing_details, find_film

router = APIRouter(prefix="/visits", tags=["visits"])

Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]


class VisitFields(BaseModel):
    date: dt.date
    chain_id: int
    title: Title
    my_cost: int = Field(default=0, ge=0)
    guest_count: int = Field(default=0, ge=0)  # guests whose tickets I paid for
    guest_cost: int = Field(default=0, ge=0)
    joined_count: int = Field(default=0, ge=0)  # came along and paid their own way
    payment_source: PaymentSource
    note: Note | None = None
    tmdb_id: int | None = None  # its film; leave it out of an update to keep the current one

    @model_validator(mode="after")
    def _payment_matches_costs(self) -> Self:
        is_free = self.my_cost + self.guest_cost == 0
        if (self.payment_source is PaymentSource.FREE) != is_free:
            raise ValueError("payment_source must be 'free' exactly when my_cost + guest_cost is 0")
        if self.guest_cost > 0 and self.guest_count == 0:
            raise ValueError("guest_cost needs guest_count of at least 1")
        return self


class VisitIn(VisitFields):
    buddies: list[BuddyName] | None = None  # who came; leave it out of an update to keep them


class BuddiesIn(BaseModel):
    buddies: list[BuddyName]


class VisitOut(VisitFields):
    id: int
    buddies: list[str]
    poster_url: str | None


def _out(visit: models.Visit) -> VisitOut:
    return VisitOut(
        id=visit.id,
        date=visit.date,
        chain_id=visit.chain_id,
        title=visit.title,
        my_cost=visit.my_cost,
        guest_count=visit.guest_count,
        guest_cost=visit.guest_cost,
        joined_count=visit.joined_count,
        payment_source=visit.payment_source,
        note=visit.note,
        tmdb_id=visit.film.tmdb_id if visit.film else None,
        poster_url=poster_url(visit.film),
        buddies=[buddy.name for buddy in visit.buddies],
    )


@router.get("", response_model=list[VisitOut])
def list_visits(session: SessionDep, chain_id: int | None = None) -> list[VisitOut]:
    stmt = select(models.Visit).order_by(*models.NEWEST_FIRST)
    if chain_id is not None:
        stmt = stmt.where(models.Visit.chain_id == chain_id)
    return [_out(visit) for visit in session.scalars(stmt)]


@router.get("/{visit_id}", response_model=VisitOut)
def get_visit(visit_id: int, session: SessionDep) -> VisitOut:
    return _out(get_or_404(session, models.Visit, visit_id))


@router.post("", response_model=VisitOut, status_code=201)
def create_visit(
    body: VisitIn,
    session: SessionDep,
    today: TodayDep,
    tmdb: TmdbDep,
    now: NowDep,
    later: BackgroundTasks,
    sessions: SessionsDep,
) -> VisitOut:
    reject_future(body.date, today)
    require_chain(session, body.chain_id)
    visit = models.Visit(**body.model_dump(exclude={"tmdb_id", "buddies"}))
    buddies.tag(session, visit, body.buddies or ())
    if body.tmdb_id is not None:
        visit.film = find_film(session, tmdb, body.tmdb_id, now)
        later.add_task(fetch_missing_details, sessions, tmdb, now)
    session.add(visit)
    session.commit()
    session.refresh(visit)
    return _out(visit)


@router.put("/{visit_id}", response_model=VisitOut)
def update_visit(
    visit_id: int,
    body: VisitIn,
    session: SessionDep,
    today: TodayDep,
    tmdb: TmdbDep,
    now: NowDep,
    later: BackgroundTasks,
    sessions: SessionsDep,
) -> VisitOut:
    visit = get_or_404(session, models.Visit, visit_id)
    reject_future(body.date, today)
    require_chain(session, body.chain_id)
    renamed = body.title != visit.title
    if renamed:
        visit.film_skipped = False  # a new title is worth matching again
    current = visit.film.tmdb_id if visit.film else None
    if "tmdb_id" in body.model_fields_set and body.tmdb_id != current:
        if body.tmdb_id is None:
            visit.film = None
            visit.film_skipped = not renamed  # you removed it, so matching leaves it alone
        else:
            visit.film = find_film(session, tmdb, body.tmdb_id, now)
            visit.film_skipped = False
            later.add_task(fetch_missing_details, sessions, tmdb, now)
    for field, value in body.model_dump(exclude={"tmdb_id", "buddies"}).items():
        setattr(visit, field, value)
    if body.buddies is not None:
        buddies.tag(session, visit, body.buddies)
        buddies.forget_unnamed(session)
    session.commit()
    session.refresh(visit)
    return _out(visit)


@router.put("/{visit_id}/buddies", response_model=VisitOut)
def tag_buddies(visit_id: int, body: BuddiesIn, session: SessionDep) -> VisitOut:
    """Say who came, and change nothing else."""
    visit = get_or_404(session, models.Visit, visit_id)
    buddies.tag(session, visit, body.buddies)
    buddies.forget_unnamed(session)
    session.commit()
    session.refresh(visit)
    return _out(visit)


@router.delete("/{visit_id}", status_code=204)
def delete_visit(visit_id: int, session: SessionDep) -> None:
    session.delete(get_or_404(session, models.Visit, visit_id))
    buddies.forget_unnamed(session)
    session.commit()

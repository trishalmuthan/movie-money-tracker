import datetime as dt

from fastapi import APIRouter
from pydantic import BaseModel
from sqlalchemy import select

from app.api.deps import SessionDep, TodayDep
from app.db import models
from app.domain import metrics
from app.domain.allocation import allocate
from app.domain.facts import Watched, movie_facts
from app.domain.metrics import Period
from app.services.ledger import load_ledger

router = APIRouter(tags=["dashboard"])


class LongestFilm(BaseModel):
    title: str
    minutes: int


class GenreCount(BaseModel):
    name: str
    movies: int


class FactsOut(BaseModel):
    movies: int
    timed_movies: int  # the ones TMDB knows the length of; the rest aren't in any figure below
    minutes: int
    cost_per_hour: int | None
    longest: LongestFilm | None
    genres: list[GenreCount]  # most seen first


@router.get("/facts", response_model=FactsOut)
def get_facts(session: SessionDep, today: TodayDep, year: int | None = None) -> FactsOut:
    """Time and genres for one year, or for everything."""
    period = Period.year(year) if year else Period(dt.date.min, dt.date.max)
    ledger = load_ledger(session, today)
    visits = session.scalars(
        select(models.Visit)
        .where(models.Visit.date.between(period.start, period.end))
        .order_by(models.Visit.date, models.Visit.id)
    )
    watched = [
        Watched(
            title=(v.film.title if v.film else None) or v.title,
            runtime=v.film.runtime if v.film else None,
            genres=tuple((v.film.genres if v.film else None) or ()),
        )
        for v in visits
    ]
    facts = movie_facts(watched, metrics.cost_per_movie(ledger, allocate(ledger), period))
    longest = facts.longest
    return FactsOut(
        movies=facts.movies,
        timed_movies=facts.timed_movies,
        minutes=facts.minutes,
        cost_per_hour=facts.cost_per_hour,
        longest=LongestFilm(title=longest.title, minutes=longest.runtime or 0) if longest else None,
        genres=[GenreCount(name=name, movies=movies) for name, movies in facts.genres],
    )

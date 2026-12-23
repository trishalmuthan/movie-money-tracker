import datetime as dt
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import FileResponse
from pydantic import BaseModel
from sqlalchemy import select

from app.api.deps import (
    InTheatersDep,
    NowDep,
    PosterDirDep,
    SessionDep,
    TmdbDep,
    TodayDep,
)
from app.api.film_result import FilmResult, film_result, poster_url
from app.db import models
from app.domain.allocation import allocate
from app.domain.films import normalize_title
from app.services import films
from app.services.ledger import load_ledger
from app.services.tmdb import Reason, TmdbUnavailable

router = APIRouter(tags=["films"])


class FilmSearchOut(BaseModel):
    results: list[FilmResult]
    unavailable: Reason | None  # why TMDB couldn't be searched, if it couldn't


class VisitSeen(BaseModel):
    id: int
    date: dt.date
    chain_id: int
    guest_count: int  # guests whose tickets I paid for
    joined_count: int  # came along and paid their own way
    amount: int  # every ticket I paid for that day
    payment_source: str
    note: str | None
    buddies: list[str]  # who came, if you said


class FilmSeen(BaseModel):
    """A film you've seen, or a title when it has no film."""

    tmdb_id: int | None
    title: str
    year: int | None
    poster_url: str | None
    runtime: int | None  # minutes
    genres: list[str]
    visits: int
    my_cost: int  # what my tickets really cost, after gift card discounts
    guests: int  # everyone who came along, whoever paid
    last_seen: dt.date
    log: list[VisitSeen]  # each visit, newest first


class ShowingOut(BaseModel):
    tmdb_id: int
    title: str
    release_date: dt.date | None
    poster_url: str | None
    overview: str


class InTheatersOut(BaseModel):
    films: list[ShowingOut]  # ones you haven't seen, most popular first
    unavailable: Reason | None  # why TMDB couldn't be asked, if it couldn't


@router.get("/films", response_model=list[FilmSeen])
def list_films(session: SessionDep, today: TodayDep) -> list[FilmSeen]:
    """Every film you've seen, most recently seen first."""
    alloc = allocate(load_ledger(session, today))
    seen: dict[int | str, FilmSeen] = {}
    for visit in session.scalars(select(models.Visit).order_by(*models.NEWEST_FIRST)):
        film = visit.film
        key = film.tmdb_id if film else normalize_title(visit.title) or visit.title
        if key not in seen:
            seen[key] = FilmSeen(
                tmdb_id=film.tmdb_id if film else None,
                title=(film.title if film else None) or visit.title,
                year=film.release_date.year if film and film.release_date else None,
                poster_url=poster_url(film),
                runtime=film.runtime if film else None,
                genres=(film.genres if film else None) or [],
                visits=0,
                my_cost=0,
                guests=0,
                last_seen=visit.date,
                log=[],
            )
        entry = seen[key]
        entry.visits += 1
        entry.guests += visit.guest_count + visit.joined_count
        entry.log.append(
            VisitSeen(
                id=visit.id,
                date=visit.date,
                chain_id=visit.chain_id,
                guest_count=visit.guest_count,
                joined_count=visit.joined_count,
                amount=visit.my_cost + visit.guest_cost,
                payment_source=visit.payment_source.value,
                note=visit.note,
                buddies=[buddy.name for buddy in visit.buddies],
            )
        )
        entry.my_cost += alloc.effective_cost(
            ("visit", visit.id), visit.my_cost, visit.payment_source
        )
    return list(seen.values())


@router.get("/films/search", response_model=FilmSearchOut)
def search_films(
    q: Annotated[str, Query(min_length=1, max_length=200)],
    session: SessionDep,
    tmdb: TmdbDep,
    now: NowDep,
) -> FilmSearchOut:
    try:
        found = films.search(session, tmdb, q, now)
    except TmdbUnavailable as problem:
        return FilmSearchOut(results=[], unavailable=problem.reason)
    return FilmSearchOut(results=[film_result(info) for info in found], unavailable=None)


@router.get("/films/in-theaters", response_model=InTheatersOut)
def in_theaters(
    session: SessionDep, tmdb: TmdbDep, now: NowDep, theaters: InTheatersDep
) -> InTheatersOut:
    """What's in theaters that you haven't seen. TMDB's list, not any one theater's showtimes."""
    try:
        showings = theaters.get(session, tmdb, now)
    except TmdbUnavailable as problem:
        return InTheatersOut(films=[], unavailable=problem.reason)
    visits = session.scalars(select(models.Visit)).all()
    seen = {visit.film.tmdb_id for visit in visits if visit.film}
    titles = {normalize_title(visit.title) for visit in visits if not visit.film}
    return InTheatersOut(
        films=[
            ShowingOut(
                tmdb_id=film.tmdb_id,
                title=film.title,
                release_date=film.release_date,
                poster_url=poster_url(film),
                overview=showing.overview,
            )
            for showing in showings
            if (film := showing.film).tmdb_id not in seen
            and (film.release_date is None or film.release_date <= now.date())  # TMDB is early
            and normalize_title(film.title) not in titles
        ],
        unavailable=None,
    )


@router.get("/films/posters/{tmdb_id}", response_class=FileResponse)
def get_poster(
    tmdb_id: int, session: SessionDep, tmdb: TmdbDep, folder: PosterDirDep, now: NowDep
) -> FileResponse:
    file = films.poster_file(session, tmdb, folder, tmdb_id, now)
    if file is None:
        raise HTTPException(status_code=404, detail="No poster for this film")
    return FileResponse(file, headers={"Cache-Control": "private, max-age=86400"})

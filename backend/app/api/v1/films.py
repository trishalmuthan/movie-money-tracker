import datetime as dt
from pathlib import Path
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import FileResponse
from pydantic import BaseModel
from sqlalchemy import select

from app.api.deps import NowDep, PosterDirDep, SessionDep, TmdbDep, TodayDep
from app.db import models
from app.domain.allocation import allocate
from app.domain.films import FilmInfo, normalize_title
from app.services import films
from app.services.ledger import load_ledger
from app.services.tmdb import Reason, TmdbUnavailable

router = APIRouter(tags=["films"])


class FilmResult(BaseModel):
    tmdb_id: int
    title: str
    year: int | None
    poster_url: str | None


class FilmSearchOut(BaseModel):
    results: list[FilmResult]
    unavailable: Reason | None  # why TMDB couldn't be searched, if it couldn't


class FilmSeen(BaseModel):
    """A film you've seen, or a title when it has no film."""

    tmdb_id: int | None
    title: str
    year: int | None
    poster_url: str | None
    visits: int
    my_cost: int  # what my tickets really cost, after gift card discounts
    guest_tickets: int
    last_seen: dt.date


class TmdbStatusOut(BaseModel):
    status: Reason | Literal["ok"]


def poster_url(film: models.Film | FilmInfo | None) -> str | None:
    if film is None or film.poster_path is None:
        return None
    return f"/api/v1/films/posters/{film.tmdb_id}"


def film_result(info: FilmInfo) -> FilmResult:
    return FilmResult(
        tmdb_id=info.tmdb_id,
        title=info.title,
        year=info.release_date.year if info.release_date else None,
        poster_url=poster_url(info),
    )


@router.get("/films", response_model=list[FilmSeen])
def list_films(session: SessionDep, today: TodayDep) -> list[FilmSeen]:
    """Every film you've seen, most recently seen first."""
    alloc = allocate(load_ledger(session, today))
    newest_first = (models.Visit.date.desc(), models.Visit.id.desc())
    seen: dict[int | str, FilmSeen] = {}
    for visit in session.scalars(select(models.Visit).order_by(*newest_first)):
        film = visit.film
        key = film.tmdb_id if film else normalize_title(visit.title) or visit.title
        if key not in seen:
            seen[key] = FilmSeen(
                tmdb_id=film.tmdb_id if film else None,
                title=(film.title if film else None) or visit.title,
                year=film.release_date.year if film and film.release_date else None,
                poster_url=poster_url(film),
                visits=0,
                my_cost=0,
                guest_tickets=0,
                last_seen=visit.date,
            )
        entry = seen[key]
        entry.visits += 1
        entry.guest_tickets += visit.guest_count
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


@router.get("/films/posters/{tmdb_id}", response_class=FileResponse)
def get_poster(
    tmdb_id: int, session: SessionDep, tmdb: TmdbDep, folder: PosterDirDep, now: NowDep
) -> FileResponse:
    file: Path | None = films.poster_file(session, tmdb, folder, tmdb_id, now)
    if file is None:
        raise HTTPException(status_code=404, detail="No poster for this film")
    return FileResponse(file, headers={"Cache-Control": "private, max-age=86400"})


@router.get("/tmdb/status", response_model=TmdbStatusOut)
def tmdb_status(tmdb: TmdbDep) -> TmdbStatusOut:
    try:
        tmdb.check()
    except TmdbUnavailable as problem:
        return TmdbStatusOut(status=problem.reason)
    return TmdbStatusOut(status="ok")

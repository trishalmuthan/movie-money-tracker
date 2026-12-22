import datetime as dt
from pathlib import Path
from typing import Annotated, Literal

from fastapi import APIRouter, BackgroundTasks, HTTPException, Query
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy import select

from app.api.deps import (
    InTheatersDep,
    NowDep,
    PosterDirDep,
    SessionDep,
    SessionsDep,
    TmdbDep,
    TodayDep,
    field_error,
    get_or_404,
)
from app.db import models
from app.domain.allocation import allocate
from app.domain.films import FilmInfo, normalize_title
from app.services import film_matching, films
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


class VisitSeen(BaseModel):
    id: int
    date: dt.date
    chain_id: int
    guest_count: int
    amount: int  # every ticket I paid for that day
    payment_source: str
    note: str | None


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
    guest_tickets: int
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


class UnmatchedOut(BaseModel):
    unmatched: int  # visits with no film that you haven't marked as not on TMDB
    has_key: bool  # whether TMDB is set up at all


class LinkedFilm(BaseModel):
    title: str  # as you logged it
    film: FilmResult
    dates: list[dt.date]


class MatchGroup(BaseModel):
    title: str
    visit_ids: list[int]
    dates: list[dt.date]
    suggestions: list[FilmResult]


class MatchOut(BaseModel):
    linked: list[LinkedFilm]
    groups: list[MatchGroup]
    unavailable: Reason | None  # why matching stopped early, if it did


class MatchAnswer(BaseModel):
    visit_ids: list[int] = Field(min_length=1)
    tmdb_id: int | None  # null: it isn't on TMDB, so stop asking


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
                runtime=film.runtime if film else None,
                genres=(film.genres if film else None) or [],
                visits=0,
                my_cost=0,
                guest_tickets=0,
                last_seen=visit.date,
                log=[],
            )
        entry = seen[key]
        entry.visits += 1
        entry.guest_tickets += visit.guest_count
        entry.log.append(
            VisitSeen(
                id=visit.id,
                date=visit.date,
                chain_id=visit.chain_id,
                guest_count=visit.guest_count,
                amount=visit.my_cost + visit.guest_cost,
                payment_source=visit.payment_source.value,
                note=visit.note,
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
            and normalize_title(film.title) not in titles
        ],
        unavailable=None,
    )


@router.get("/films/posters/{tmdb_id}", response_class=FileResponse)
def get_poster(
    tmdb_id: int, session: SessionDep, tmdb: TmdbDep, folder: PosterDirDep, now: NowDep
) -> FileResponse:
    file: Path | None = films.poster_file(session, tmdb, folder, tmdb_id, now)
    if file is None:
        raise HTTPException(status_code=404, detail="No poster for this film")
    return FileResponse(file, headers={"Cache-Control": "private, max-age=86400"})


@router.get("/films/match", response_model=UnmatchedOut)
def count_unmatched(session: SessionDep, tmdb: TmdbDep) -> UnmatchedOut:
    return UnmatchedOut(unmatched=film_matching.count_unmatched(session), has_key=tmdb.has_key)


@router.post("/films/match", response_model=MatchOut)
def match_visits(
    session: SessionDep,
    tmdb: TmdbDep,
    now: NowDep,
    later: BackgroundTasks,
    sessions: SessionsDep,
) -> MatchOut:
    """Link the visits we're certain about, and list the rest for you to answer."""
    run = film_matching.match_visits(session, tmdb, now)
    later.add_task(films.fetch_missing_details, sessions, tmdb, now)
    return MatchOut(
        linked=[
            LinkedFilm(title=m.title, film=film_result(m.film), dates=m.dates) for m in run.linked
        ],
        groups=[
            MatchGroup(
                title=g.title,
                visit_ids=[v.id for v in g.visits],
                dates=[v.date for v in g.visits],
                suggestions=[film_result(info) for info in g.suggestions],
            )
            for g in run.groups
        ],
        unavailable=run.unavailable,
    )


@router.put("/films/match", status_code=204)
def answer_match(
    body: MatchAnswer,
    session: SessionDep,
    tmdb: TmdbDep,
    now: NowDep,
    later: BackgroundTasks,
    sessions: SessionsDep,
) -> None:
    visits = [get_or_404(session, models.Visit, visit_id) for visit_id in body.visit_ids]
    film = None
    if body.tmdb_id is not None:
        film = films.find_film(session, tmdb, body.tmdb_id, now)
        if film is None:
            try:
                tmdb.check()
            except TmdbUnavailable:
                raise HTTPException(
                    status_code=503, detail="Can't reach TMDB right now. Try again in a minute."
                ) from None
            raise field_error("tmdb_id", "TMDB doesn't have this film", body.tmdb_id)
    film_matching.answer(visits, film)
    session.commit()
    later.add_task(films.fetch_missing_details, sessions, tmdb, now)


@router.get("/tmdb/status", response_model=TmdbStatusOut)
def tmdb_status(tmdb: TmdbDep) -> TmdbStatusOut:
    try:
        tmdb.check()
    except TmdbUnavailable as problem:
        return TmdbStatusOut(status=problem.reason)
    return TmdbStatusOut(status="ok")

"""Linking visits to films on TMDB, and whether TMDB can be used at all."""

import datetime as dt
from typing import Literal

from fastapi import APIRouter, BackgroundTasks, HTTPException
from pydantic import BaseModel, Field

from app.api.deps import NowDep, SessionDep, SessionsDep, TmdbDep, field_error, get_or_404
from app.api.film_result import FilmResult, film_result
from app.db import models
from app.services import film_matching, films
from app.services.tmdb import Reason, TmdbUnavailable

router = APIRouter(tags=["films"])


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

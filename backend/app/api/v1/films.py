from pathlib import Path
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import FileResponse
from pydantic import BaseModel

from app.api.deps import NowDep, PosterDirDep, SessionDep, TmdbDep
from app.db import models
from app.domain.films import FilmInfo
from app.services import films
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

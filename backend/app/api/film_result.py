"""A film as the API describes it, and where its poster is served."""

from pydantic import BaseModel

from app.db import models
from app.domain.films import FilmInfo


class FilmResult(BaseModel):
    tmdb_id: int
    title: str
    year: int | None
    poster_url: str | None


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

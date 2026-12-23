import datetime as dt

from fastapi import APIRouter, BackgroundTasks, HTTPException
from pydantic import BaseModel
from sqlalchemy import delete, select

from app.api.deps import ComingSoonDep, NowDep, SessionDep, SessionsDep, TmdbDep
from app.api.film_result import poster_url
from app.db import models
from app.domain.films import FilmInfo
from app.services.films import find_film, refresh_wanted
from app.services.tmdb import Reason, TmdbUnavailable

router = APIRouter(prefix="/coming-soon", tags=["films"])


class ComingFilm(BaseModel):
    tmdb_id: int
    title: str
    release_date: dt.date | None  # TMDB's, and it can move
    poster_url: str | None


class ComingSoonOut(BaseModel):
    wanted: list[ComingFilm]  # your list, soonest first, without what you've seen since
    popular: list[ComingFilm]  # others opening in the next months, most popular first
    unavailable: Reason | None  # why TMDB couldn't be asked for those, if it couldn't


@router.get("", response_model=ComingSoonOut)
def get_coming_soon(
    session: SessionDep,
    tmdb: TmdbDep,
    now: NowDep,
    coming: ComingSoonDep,
    later: BackgroundTasks,
    sessions: SessionsDep,
) -> ComingSoonOut:
    unavailable: Reason | None = None
    try:
        showings = coming.get(session, tmdb, now)
    except TmdbUnavailable as problem:
        showings, unavailable = [], problem.reason
    listed = {film.film.tmdb_id: film.film for film in session.scalars(select(models.WantedFilm))}
    seen = {
        visit.film.tmdb_id for visit in session.scalars(select(models.Visit)).all() if visit.film
    }
    wanted = [film for tmdb_id, film in listed.items() if tmdb_id not in seen]
    later.add_task(refresh_wanted, sessions, tmdb, now)
    return ComingSoonOut(
        wanted=sorted(
            map(_out, wanted), key=lambda film: (film.release_date or dt.date.max, film.title)
        ),
        popular=[
            _out(showing.film)
            for showing in showings
            if showing.film.tmdb_id not in listed and showing.film.tmdb_id not in seen
        ],
        unavailable=unavailable,
    )


@router.put("/{tmdb_id}", status_code=204)
def want_film(tmdb_id: int, session: SessionDep, tmdb: TmdbDep, now: NowDep) -> None:
    film = find_film(session, tmdb, tmdb_id, now)
    if film is None:
        raise HTTPException(status_code=404, detail="TMDB couldn't find that film right now")
    if session.get(models.WantedFilm, film.id) is None:
        session.add(models.WantedFilm(film_id=film.id))
    session.commit()


@router.delete("/{tmdb_id}", status_code=204)
def unwant_film(tmdb_id: int, session: SessionDep) -> None:
    film_ids = select(models.Film.id).where(models.Film.tmdb_id == tmdb_id)
    session.execute(delete(models.WantedFilm).where(models.WantedFilm.film_id.in_(film_ids)))
    session.commit()


def _out(film: models.Film | FilmInfo) -> ComingFilm:
    return ComingFilm(
        tmdb_id=film.tmdb_id,
        title=film.title or "A film TMDB couldn't be asked about",
        release_date=film.release_date,
        poster_url=poster_url(film),
    )

import datetime as dt

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel
from sqlalchemy import select

from app.api.deps import InTheatersDep, NowDep, PosterDirDep, SessionDep, TmdbDep, TodayDep
from app.api.film_result import poster_url
from app.db import models
from app.domain.films import Person, Role
from app.domain.people import everyone, is_ahead
from app.services import films
from app.services.tmdb import Reason, TmdbUnavailable

router = APIRouter(prefix="/people", tags=["films"])

NEXT_FILMS = 4


class FilmCreditOut(BaseModel):
    film_id: int  # its TMDB id
    role: Role
    character: str | None


class PersonOut(BaseModel):
    tmdb_id: int
    name: str
    photo_url: str | None
    credits: list[FilmCreditOut]  # on films you've seen, most recently seen first


class NextFilmOut(BaseModel):
    tmdb_id: int
    title: str
    release_date: dt.date | None
    poster_url: str | None
    role: Role
    character: str | None
    in_theaters: bool  # now, rather than coming


class NextFilmsOut(BaseModel):
    films: list[NextFilmOut]  # ones you haven't seen: in theaters now, then soonest first
    unavailable: Reason | None  # why TMDB couldn't be asked, if it couldn't


@router.get("", response_model=list[PersonOut])
def get_people(session: SessionDep) -> list[PersonOut]:
    """Every director and main cast member of the films you've seen."""
    seen: dict[int, list[Person]] = {}
    for visit in session.scalars(select(models.Visit).order_by(*models.NEWEST_FIRST)):
        if visit.film is not None and visit.film.tmdb_id not in seen:
            seen[visit.film.tmdb_id] = [Person(**person) for person in visit.film.people or ()]
    return [
        PersonOut(
            tmdb_id=found.person.tmdb_id,
            name=found.person.name,
            photo_url=(
                f"/api/v1/people/{found.person.tmdb_id}/photo" if found.person.photo_path else None
            ),
            credits=[
                FilmCreditOut(film_id=film_id, role=credit.role, character=credit.character)
                for film_id, credit in found.credits
            ],
        )
        for found in everyone(seen.items())
    ]


@router.get("/{tmdb_id}/next", response_model=NextFilmsOut)
def get_next_films(
    tmdb_id: int,
    session: SessionDep,
    tmdb: TmdbDep,
    now: NowDep,
    today: TodayDep,
    theaters: InTheatersDep,
) -> NextFilmsOut:
    """What to see them in next at the theater."""
    try:
        career = tmdb.career(tmdb_id)
        showing = {s.film.tmdb_id for s in theaters.get(session, tmdb, now)}
    except TmdbUnavailable as problem:
        return NextFilmsOut(films=[], unavailable=problem.reason)
    visits = session.scalars(select(models.Visit)).all()
    seen = {visit.film.tmdb_id for visit in visits if visit.film}
    parts = {  # one per film: directing it says more than a part in it
        part.film.tmdb_id: part
        for part in reversed(career)
        if part.film.tmdb_id not in seen
        and (part.film.tmdb_id in showing or is_ahead(part.film.release_date, today))
    }
    chosen = sorted(
        parts.values(),
        key=lambda p: (p.film.tmdb_id not in showing, p.film.release_date or dt.date.max),
    )[:NEXT_FILMS]
    for part in chosen:  # so their posters can be served
        films.store(session, part.film, now)
    session.commit()
    return NextFilmsOut(
        films=[
            NextFilmOut(
                tmdb_id=part.film.tmdb_id,
                title=part.film.title,
                release_date=part.film.release_date,
                poster_url=poster_url(part.film),
                role=part.role,
                character=part.character,
                in_theaters=part.film.tmdb_id in showing,
            )
            for part in chosen
        ],
        unavailable=None,
    )


@router.get("/{tmdb_id}/photo", response_class=FileResponse)
def get_photo(
    tmdb_id: int, session: SessionDep, tmdb: TmdbDep, folder: PosterDirDep, now: NowDep
) -> FileResponse:
    file = films.photo_file(session, tmdb, folder, tmdb_id, now)
    if file is None:
        raise HTTPException(status_code=404, detail="No photo of this person")
    return FileResponse(file, headers={"Cache-Control": "private, max-age=86400"})

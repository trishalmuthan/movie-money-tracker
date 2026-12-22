from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel
from sqlalchemy import select

from app.api.deps import NowDep, PosterDirDep, SessionDep, TmdbDep
from app.api.v1.films import poster_url
from app.db import models
from app.domain.films import Person, Role
from app.domain.people import Regular, regulars
from app.services import films

router = APIRouter(prefix="/people", tags=["films"])

ACTORS = 12
DIRECTORS = 6


class PersonFilm(BaseModel):
    visit_id: int  # your latest visit to it
    title: str
    poster_url: str | None


class PersonOut(BaseModel):
    tmdb_id: int
    name: str
    photo_url: str | None
    films: list[PersonFilm]  # most recently seen first


class PeopleOut(BaseModel):
    """People in at least two films you've seen, most films first."""

    actors: list[PersonOut]
    directors: list[PersonOut]


@router.get("", response_model=PeopleOut)
def get_people(session: SessionDep) -> PeopleOut:
    newest_first = (models.Visit.date.desc(), models.Visit.id.desc())
    latest: dict[int, models.Visit] = {}
    for visit in session.scalars(select(models.Visit).order_by(*newest_first)):
        if visit.film is not None:
            latest.setdefault(visit.film.tmdb_id, visit)
    casts = [
        (visit, [Person(**person) for person in (visit.film.people if visit.film else None) or ()])
        for visit in latest.values()
    ]

    def top(role: Role, limit: int) -> list[PersonOut]:
        return [_person(regular) for regular in regulars(casts, role, limit)]

    return PeopleOut(actors=top("actor", ACTORS), directors=top("director", DIRECTORS))


@router.get("/{tmdb_id}/photo", response_class=FileResponse)
def get_photo(
    tmdb_id: int, session: SessionDep, tmdb: TmdbDep, folder: PosterDirDep, now: NowDep
) -> FileResponse:
    file = films.photo_file(session, tmdb, folder, tmdb_id, now)
    if file is None:
        raise HTTPException(status_code=404, detail="No photo of this person")
    return FileResponse(file, headers={"Cache-Control": "private, max-age=86400"})


def _person(regular: Regular[models.Visit]) -> PersonOut:
    person = regular.person
    return PersonOut(
        tmdb_id=person.tmdb_id,
        name=person.name,
        photo_url=f"/api/v1/people/{person.tmdb_id}/photo" if person.photo_path else None,
        films=[
            PersonFilm(
                visit_id=visit.id,
                title=(visit.film.title if visit.film else None) or visit.title,
                poster_url=poster_url(visit.film),
            )
            for visit in regular.films
        ],
    )

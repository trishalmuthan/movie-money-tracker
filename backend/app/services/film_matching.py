"""Link visits that have no film yet to TMDB (spec §6). The rule itself is in app.domain.films."""

import datetime as dt
from collections.abc import Sequence
from dataclasses import dataclass, field

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db import models
from app.domain.films import FilmInfo, normalize_title, pick_match
from app.services import films
from app.services.tmdb import Reason, TmdbClient, TmdbUnavailable

SUGGESTIONS = 5

_UNMATCHED = (models.Visit.film_id.is_(None), models.Visit.film_skipped.is_(False))


@dataclass(slots=True)
class Linked:
    title: str
    film: FilmInfo
    dates: list[dt.date]


@dataclass(slots=True)
class Group:
    """Visits with one title that a person has to match."""

    title: str
    visits: list[models.Visit]
    suggestions: list[FilmInfo]


@dataclass(slots=True)
class MatchRun:
    linked: list[Linked] = field(default_factory=list)
    groups: list[Group] = field(default_factory=list)
    unavailable: Reason | None = None  # why it stopped early, if it did


def count_unmatched(session: Session) -> int:
    return session.scalar(select(func.count()).select_from(models.Visit).where(*_UNMATCHED)) or 0


def match_visits(session: Session, tmdb: TmdbClient, now: dt.datetime) -> MatchRun:
    """Link every certain visit and list the rest, saving as it goes."""
    by_title: dict[str, list[models.Visit]] = {}
    newest_first = (models.Visit.date.desc(), models.Visit.id.desc())
    for visit in session.scalars(select(models.Visit).where(*_UNMATCHED).order_by(*newest_first)):
        by_title.setdefault(normalize_title(visit.title) or visit.title, []).append(visit)

    run = MatchRun()
    for visits in by_title.values():
        title = visits[0].title
        try:
            found = films.search(session, tmdb, title, now)
        except TmdbUnavailable as problem:
            run.unavailable = problem.reason
            break
        linked: dict[int, Linked] = {}
        unsure: list[models.Visit] = []
        for visit in visits:
            match = pick_match(visit.title, visit.date, found)
            if match is None:
                unsure.append(visit)
                continue
            visit.film = films.find_film(session, tmdb, match.tmdb_id, now)
            linked.setdefault(match.tmdb_id, Linked(title, match, [])).dates.append(visit.date)
        session.commit()
        run.linked.extend(linked.values())
        if unsure:
            run.groups.append(Group(title, unsure, found[:SUGGESTIONS]))
    return run


def answer(visits: Sequence[models.Visit], film: models.Film | None) -> None:
    """Your answer for some visits: their film, or None for "not on TMDB"."""
    for visit in visits:
        if visit.film_id is not None:
            continue  # matched since the list was made; that choice stands
        visit.film = film
        visit.film_skipped = film is None

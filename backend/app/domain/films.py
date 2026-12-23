"""Matching a visit to a film (spec §6). Pure; no I/O."""

import datetime as dt
import unicodedata
from collections.abc import Iterable
from dataclasses import dataclass
from typing import Literal

type Role = Literal["actor", "director"]

PREVIEW_DAYS = 30  # how long before its release date a film might be seen


@dataclass(frozen=True, slots=True)
class Person:
    """Someone who acted in a film or directed it."""

    tmdb_id: int
    name: str
    role: Role
    photo_path: str | None
    character: str | None = None  # who they play, when they act in it


@dataclass(frozen=True, slots=True)
class FilmDetails:
    """What only a film's own page has, not search results."""

    runtime: int | None  # minutes
    genres: tuple[str, ...]
    people: tuple[Person, ...] = ()


@dataclass(frozen=True, slots=True)
class FilmInfo:
    """What TMDB says about one film."""

    tmdb_id: int
    title: str
    release_date: dt.date | None
    poster_path: str | None
    details: FilmDetails | None = None


def normalize_title(title: str) -> str:
    """The title without case, accents, punctuation or extra spaces, for comparing."""
    kept: list[str] = []
    for char in unicodedata.normalize("NFKD", title.casefold()):
        if char.isalnum() or unicodedata.category(char) == "Mc":  # Mc: vowel signs, not accents
            kept.append(char)
        elif char in "'’" or "\u0300" <= char <= "\u036f":  # apostrophes and Latin accents
            continue
        elif unicodedata.category(char) == "Mn":
            kept.append(char)
        else:
            kept.append(" ")
    return " ".join("".join(kept).split())


def pick_match(title: str, visit_date: dt.date, films: Iterable[FilmInfo]) -> FilmInfo | None:
    """The film this visit is certainly for, or None when a person should decide.

    Remakes share titles and theatres show re-releases, so the title must match and the film
    must have been new at the time. If two films fit, neither is certain.
    """
    wanted = normalize_title(title)
    if not wanted:
        return None
    earliest = _a_year_before(visit_date)
    latest = visit_date + dt.timedelta(days=PREVIEW_DAYS)
    fits = [
        film
        for film in films
        if film.release_date is not None
        and earliest <= film.release_date <= latest
        and normalize_title(film.title) == wanted
    ]
    return fits[0] if len(fits) == 1 else None


def _a_year_before(day: dt.date) -> dt.date:
    if (day.month, day.day) == (2, 29):
        return dt.date(day.year - 1, 2, 28)
    return day.replace(year=day.year - 1)

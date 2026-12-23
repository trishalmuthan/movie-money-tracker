"""Who was in the films you've seen, and what they have coming. Pure; no I/O."""

import datetime as dt
from collections.abc import Iterable, Sequence
from dataclasses import dataclass, field

from app.domain.films import Person


@dataclass(slots=True)
class Appearances[F]:
    """One person, and each of their credits on the films you've seen."""

    person: Person
    credits: list[tuple[F, Person]] = field(default_factory=list)


def everyone[F](films: Iterable[tuple[F, Sequence[Person]]]) -> list[Appearances[F]]:
    """Everyone in these films, in the order they're met. Give each film once."""
    found: dict[int, Appearances[F]] = {}
    for film, people in films:
        # TMDB can credit one person twice for the same job on a film.
        for person in {(p.tmdb_id, p.role): p for p in reversed(people)}.values():
            found.setdefault(person.tmdb_id, Appearances(person)).credits.append((film, person))
    return list(found.values())


def is_ahead(released: dt.date | None, today: dt.date) -> bool:
    return released is not None and released > today

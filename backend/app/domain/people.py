"""Who you've seen most, from the casts of your films. Pure; no I/O."""

from collections.abc import Iterable, Sequence
from dataclasses import dataclass, field

from app.domain.films import Person, Role

ENOUGH_FILMS = 2


@dataclass(slots=True)
class Regular[F]:
    person: Person
    films: list[F] = field(default_factory=list)


def regulars[F](
    films: Iterable[tuple[F, Sequence[Person]]], role: Role, limit: int
) -> list[Regular[F]]:
    """People in at least two different films, most films first, then by name.

    Each film should be given once, however often you saw it.
    """
    found: dict[int, Regular[F]] = {}
    for film, people in films:
        # TMDB can credit one person twice on a film.
        for person in {p.tmdb_id: p for p in people if p.role == role}.values():
            found.setdefault(person.tmdb_id, Regular(person)).films.append(film)
    often = [regular for regular in found.values() if len(regular.films) >= ENOUGH_FILMS]
    return sorted(often, key=lambda r: (-len(r.films), r.person.name))[:limit]

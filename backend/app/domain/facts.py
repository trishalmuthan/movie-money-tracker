"""Time and genres, from the films behind your visits. Pure; no I/O."""

from collections import Counter
from collections.abc import Sequence
from dataclasses import dataclass

from app.domain.money import Cents, div_round_half_up


@dataclass(frozen=True, slots=True)
class Watched:
    title: str
    runtime: int | None  # minutes, None when nobody knows
    genres: tuple[str, ...]


@dataclass(frozen=True, slots=True)
class Facts:
    movies: int
    timed_movies: int  # the ones whose length is known
    minutes: int
    cost_per_hour: Cents | None
    longest: Watched | None
    genres: tuple[tuple[str, int], ...]  # with how many movies had it, most first


def movie_facts(watched: Sequence[Watched], cost_per_movie: Cents | None) -> Facts:
    """Seeing a film twice counts twice: you sat through it twice.

    Cost per hour is the cost of a movie over the average length of those whose length is known.
    """
    timed = [(w, w.runtime) for w in watched if w.runtime]
    minutes = sum(runtime for _, runtime in timed)
    per_hour = None
    if cost_per_movie is not None and minutes > 0:
        per_hour = div_round_half_up(cost_per_movie * len(timed) * 60, minutes)
    counts = Counter(genre for w in watched for genre in w.genres)
    return Facts(
        movies=len(watched),
        timed_movies=len(timed),
        minutes=minutes,
        cost_per_hour=per_hour,
        longest=max(timed, key=lambda pair: pair[1])[0] if timed else None,
        genres=tuple(sorted(counts.items(), key=lambda pair: (-pair[1], pair[0]))),
    )

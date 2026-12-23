"""What TMDB lists as in theaters now or coming, asked for a few times a day at most."""

import datetime as dt
import threading
from collections.abc import Callable

from sqlalchemy.orm import Session

from app.services import films
from app.services.tmdb import Showing, TmdbClient, TmdbUnavailable

KEEP_FOR = dt.timedelta(hours=6)


class Showings:
    def __init__(self, ask: Callable[[TmdbClient, dt.date], list[Showing]]) -> None:
        self._ask = ask
        self._lock = threading.Lock()
        self._showings: list[Showing] = []
        self._fetched_at: dt.datetime | None = None

    def get(self, session: Session, tmdb: TmdbClient, now: dt.datetime) -> list[Showing]:
        """Most popular first. If TMDB can't be reached, the last list, or raise without one."""
        with self._lock:
            if self._fetched_at is not None and now - self._fetched_at < KEEP_FOR:
                return self._showings
            try:
                showings = self._ask(tmdb, now.date())
            except TmdbUnavailable:
                if self._fetched_at is None:
                    raise
                return self._showings
            for showing in showings:  # so their posters can be served, and logging one is instant
                films.store(session, showing.film, now)
            session.commit()
            self._showings, self._fetched_at = showings, now
            return showings

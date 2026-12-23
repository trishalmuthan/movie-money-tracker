"""Films and posters cached from TMDB, kept within its 6-month limit (spec §6)."""

import datetime as dt
import os
import tempfile
from collections.abc import Callable
from dataclasses import asdict
from pathlib import Path

from sqlalchemy import or_, select
from sqlalchemy.dialects.sqlite import insert
from sqlalchemy.orm import Session, sessionmaker

from app.db import models
from app.domain.films import FilmInfo
from app.services.tmdb import TmdbClient, TmdbUnavailable

REFRESH_AFTER = dt.timedelta(days=150)
EXPIRE_AFTER = dt.timedelta(days=180)
LOOK_AGAIN_AFTER = dt.timedelta(days=1)
SEARCH_LIMIT = 8


def search(session: Session, tmdb: TmdbClient, query: str, now: dt.datetime) -> list[FilmInfo]:
    """TMDB's best matches, remembered so that picking one needs no second call."""
    found = tmdb.search(query)[:SEARCH_LIMIT]
    for info in found:
        store(session, info, now)
    session.commit()
    return found


def store(session: Session, info: FilmInfo, now: dt.datetime) -> None:
    """Insert or update in one statement: two searches may store the same film at once."""
    details: dict[str, object] = {
        "title": info.title[:500],
        "release_date": info.release_date,
        "poster_path": info.poster_path,
        "fetched_at": now,
    }
    if info.details is not None:
        details |= {
            "runtime": info.details.runtime,
            "genres": list(info.details.genres),
            "people": [asdict(person) for person in info.details.people],
            "details_at": now,
        }
    session.execute(
        insert(models.Film)
        .values(tmdb_id=info.tmdb_id, **details)
        .on_conflict_do_update(index_elements=[models.Film.tmdb_id], set_=details)
    )


def find_film(
    session: Session, tmdb: TmdbClient, tmdb_id: int, now: dt.datetime
) -> models.Film | None:
    """The film, fetched or refreshed if needed. None only if we've never had its details."""
    film = _cached(session, tmdb_id)
    if film is not None and now - film.fetched_at < REFRESH_AFTER and film.title is not None:
        return film
    try:
        info = tmdb.film(tmdb_id)
    except TmdbUnavailable:
        info = None
    if info is not None:
        store(session, info, now)
        return _cached(session, tmdb_id)
    if film is not None:
        _expire(film, now)
    return film


def poster_file(
    session: Session, tmdb: TmdbClient, folder: Path, tmdb_id: int, now: dt.datetime
) -> Path | None:
    """The poster's local file, downloaded or refreshed if needed."""
    if _cached(session, tmdb_id) is None:
        return None
    film = find_film(session, tmdb, tmdb_id, now)
    session.commit()
    if film is None or film.poster_path is None:
        _remove_expired_files(folder, now)
        return None
    return _image_file(tmdb.poster, folder, film.poster_path, now)


def photo_file(
    session: Session, tmdb: TmdbClient, folder: Path, person_id: int, now: dt.datetime
) -> Path | None:
    """The local file of a photo of someone in a film you've seen."""
    everyone = session.scalars(select(models.Film.people).where(models.Film.people.is_not(None)))
    for person in (person for people in everyone for person in people or ()):
        if person["tmdb_id"] == person_id and person["photo_path"]:
            return _image_file(tmdb.photo, folder, person["photo_path"], now)
    return None


def _image_file(
    fetch: Callable[[str], bytes | None], folder: Path, path: str, now: dt.datetime
) -> Path | None:
    file = folder / path.lstrip("/")
    age = _age(file, now)
    if age is not None and age < REFRESH_AFTER:
        return file
    try:
        image = fetch(path)
    except TmdbUnavailable:
        image = None
    if image is not None:
        _write(file, image, now)
        return file
    if age is not None and age < EXPIRE_AFTER:
        return file
    file.unlink(missing_ok=True)
    return None


def refresh_all(session: Session, tmdb: TmdbClient, folder: Path, now: dt.datetime) -> None:
    """Refresh what's getting old, and drop what's too old to keep."""
    old = now - REFRESH_AFTER
    stale = session.scalars(
        select(models.Film)
        .where(
            or_(
                models.Film.fetched_at <= old,
                models.Film.details_at <= old,
                models.Film.details_at.is_(None),
            )
        )
        .execution_options(populate_existing=True)
    ).all()
    kept = {
        *session.scalars(select(models.Visit.film_id).distinct()),
        *session.scalars(select(models.WantedFilm.film_id)),
    }
    reachable = True
    for film in stale:
        if film.id not in kept:  # only ever a search result
            if film.fetched_at <= old:
                session.delete(film)
            continue
        info = None
        if reachable:
            try:
                info = tmdb.film(film.tmdb_id)
            except TmdbUnavailable:
                reachable = False
        if info is not None:
            store(session, info, now)
        else:
            _expire(film, now)
        session.commit()
    session.commit()
    _remove_expired_files(folder, now)


def refresh_wanted(sessions: sessionmaker[Session], tmdb: TmdbClient, now: dt.datetime) -> None:
    """Look again, once a day, at films you want to see: release dates move. Run it after replying."""
    with sessions() as session:
        wanted = session.scalars(select(models.WantedFilm)).all()
        for film in [entry.film for entry in wanted]:
            if now - film.fetched_at < LOOK_AGAIN_AFTER:
                continue
            try:
                info = tmdb.film(film.tmdb_id)
            except TmdbUnavailable:
                return
            if info is not None:
                store(session, info, now)
                session.commit()


def fetch_missing_details(
    sessions: sessionmaker[Session], tmdb: TmdbClient, now: dt.datetime
) -> None:
    """Get the runtime and genres of films you've just logged. Run it after replying."""
    with sessions() as session:
        missing = session.scalars(
            select(models.Film.tmdb_id)
            .where(models.Film.details_at.is_(None))
            .where(models.Film.id.in_(select(models.Visit.film_id)))
        ).all()
        for tmdb_id in missing:
            try:
                info = tmdb.film(tmdb_id)
            except TmdbUnavailable:
                return  # the next start tries again
            if info is not None:
                store(session, info, now)
                session.commit()


def _cached(session: Session, tmdb_id: int) -> models.Film | None:
    return session.scalars(
        select(models.Film)
        .where(models.Film.tmdb_id == tmdb_id)
        .execution_options(populate_existing=True)
    ).one_or_none()


def _expire(film: models.Film, now: dt.datetime) -> None:
    """Past the limit, keep only which film it is, so it can be fetched again."""
    if now - film.fetched_at >= EXPIRE_AFTER:
        film.title = film.release_date = film.poster_path = None
    if now - (film.details_at or film.fetched_at) >= EXPIRE_AFTER:
        film.runtime = film.genres = film.people = film.details_at = None


def _age(file: Path, now: dt.datetime) -> dt.timedelta | None:
    try:
        return now - dt.datetime.fromtimestamp(file.stat().st_mtime)
    except FileNotFoundError:
        return None


def _write(file: Path, image: bytes, now: dt.datetime) -> None:
    """Write beside the file, then swap it in, so nobody is served half a poster."""
    file.parent.mkdir(parents=True, exist_ok=True)
    handle, name = tempfile.mkstemp(dir=file.parent, suffix=".tmp")
    with os.fdopen(handle, "wb") as part:
        part.write(image)
    os.utime(name, (now.timestamp(), now.timestamp()))
    try:
        os.replace(name, file)
    except PermissionError:  # Windows, while the old one is being read: it's as good for now
        Path(name).unlink(missing_ok=True)


def _remove_expired_files(folder: Path, now: dt.datetime) -> None:
    if not folder.is_dir():
        return
    for file in folder.iterdir():
        age = _age(file, now)
        if age is not None and age >= EXPIRE_AFTER:
            file.unlink(missing_ok=True)

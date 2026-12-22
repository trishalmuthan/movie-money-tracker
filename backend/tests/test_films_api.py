"""Film search, posters and linking a visit to a film (M4 Task 2)."""

import datetime as dt
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_now
from app.db import models
from app.services.films import refresh_all
from tests.fake_tmdb import FakeTmdb

NOW = dt.datetime(2026, 10, 15, 12, 0)
POSTER = "/api/v1/films/posters/101"


@pytest.fixture(autouse=True)
def _clock(app: FastAPI) -> None:
    _set_now(app, NOW)


def _set_now(app: FastAPI, now: dt.datetime) -> None:
    app.dependency_overrides[get_now] = lambda: now


def _visit(client: TestClient, **overrides: object) -> dict:
    if not client.get("/api/v1/chains").json():
        client.post("/api/v1/chains", json={"name": "Regal", "standard_ticket_price": 1500})
    body = {
        "date": "2026-03-10",
        "chain_id": 1,
        "title": "Night Harbor",
        "payment_source": "free",
        **overrides,
    }
    response = client.post("/api/v1/visits", json=body)
    assert response.status_code == 201, response.text
    return response.json()


def _body(visit: dict, **changes: object) -> dict:
    return {k: v for k, v in visit.items() if k not in ("id", "poster_url")} | changes


def _put(client: TestClient, visit: dict, body: dict) -> dict:
    response = client.put(f"/api/v1/visits/{visit['id']}", json=body)
    assert response.status_code == 200, response.text
    return response.json()


# --- search -----------------------------------------------------------------------------------


def test_search_lists_films_with_year_and_poster(client: TestClient, tmdb: FakeTmdb) -> None:
    body = client.get("/api/v1/films/search", params={"q": "night"}).json()
    assert body["unavailable"] is None
    assert body["results"] == [
        {"tmdb_id": 101, "title": "Night Harbor", "year": 2026, "poster_url": POSTER},
        {
            "tmdb_id": 102,
            "title": "Night Harbor",
            "year": 1984,
            "poster_url": "/api/v1/films/posters/102",
        },
    ]


def test_search_returns_at_most_eight(client: TestClient, tmdb: FakeTmdb) -> None:
    tmdb.films = {i: (f"Night {i}", "2026-01-01", None) for i in range(1, 20)}
    results = client.get("/api/v1/films/search", params={"q": "night"}).json()["results"]
    assert len(results) == 8


def test_searching_twice_is_fine(client: TestClient, tmdb: FakeTmdb) -> None:
    for _ in range(2):
        assert client.get("/api/v1/films/search", params={"q": "night"}).status_code == 200


@pytest.mark.parametrize(
    ("status", "reason"), [(401, "bad_key"), (429, "rate_limited"), (500, "unreachable")]
)
def test_search_says_why_tmdb_is_unavailable(
    client: TestClient, tmdb: FakeTmdb, status: int, reason: str
) -> None:
    tmdb.fails_with = status
    response = client.get("/api/v1/films/search", params={"q": "night"})
    assert response.status_code == 200
    assert response.json() == {"results": [], "unavailable": reason}
    assert client.get("/api/v1/tmdb/status").json() == {"status": reason}


def test_status_without_a_key_and_with_a_good_one(client: TestClient, app: FastAPI) -> None:
    assert client.get("/api/v1/tmdb/status").json() == {"status": "no_key"}


def test_status_is_ok_when_tmdb_accepts_the_key(client: TestClient, tmdb: FakeTmdb) -> None:
    assert client.get("/api/v1/tmdb/status").json() == {"status": "ok"}


# --- visits -----------------------------------------------------------------------------------


def test_a_visit_links_to_its_film(client: TestClient, tmdb: FakeTmdb) -> None:
    visit = _visit(client, tmdb_id=101)
    assert (visit["tmdb_id"], visit["poster_url"]) == (101, POSTER)
    assert client.get(f"/api/v1/visits/{visit['id']}").json() == visit
    assert client.get("/api/v1/visits").json() == [visit]


def test_a_visit_saves_without_its_film_when_tmdb_is_down(
    client: TestClient, tmdb: FakeTmdb
) -> None:
    tmdb.fails_with = 500
    visit = _visit(client, tmdb_id=101)
    assert (visit["title"], visit["tmdb_id"], visit["poster_url"]) == ("Night Harbor", None, None)


def test_a_film_found_by_search_links_even_if_tmdb_then_goes_down(
    client: TestClient, tmdb: FakeTmdb
) -> None:
    client.get("/api/v1/films/search", params={"q": "night"})
    tmdb.fails_with = 500
    assert _visit(client, tmdb_id=101)["tmdb_id"] == 101


def test_editing_a_visit_keeps_its_film(client: TestClient, tmdb: FakeTmdb) -> None:
    visit = _visit(client, tmdb_id=101)
    tmdb.fails_with = 500
    edited = _put(client, visit, _body(visit, note="aisle seat"))
    assert (edited["tmdb_id"], edited["note"]) == (101, "aisle seat")
    without = _body(visit)
    del without["tmdb_id"]  # a client that doesn't know about films
    assert _put(client, visit, without)["tmdb_id"] == 101


def test_sending_null_clears_the_film(client: TestClient, tmdb: FakeTmdb) -> None:
    visit = _visit(client, tmdb_id=101)
    cleared = _put(client, visit, _body(visit, tmdb_id=None))
    assert (cleared["tmdb_id"], cleared["poster_url"]) == (None, None)


def _skipped(db: Session) -> bool:
    db.expire_all()
    return db.scalars(select(models.Visit)).one().film_skipped


def test_a_film_you_removed_is_not_offered_again(
    client: TestClient, tmdb: FakeTmdb, db: Session
) -> None:
    visit = _visit(client, tmdb_id=101)
    _put(client, visit, _body(visit, tmdb_id=None))
    assert _skipped(db)
    _put(client, visit, _body(visit, tmdb_id=None, title="Something Else"))
    assert not _skipped(db)  # a new title is a new question


# --- posters ----------------------------------------------------------------------------------


def _poster_calls(tmdb: FakeTmdb) -> int:
    return sum(call.startswith("/t/p/") for call in tmdb.calls)


def test_a_poster_is_downloaded_once(client: TestClient, tmdb: FakeTmdb) -> None:
    _visit(client, tmdb_id=101)
    for _ in range(2):
        response = client.get(POSTER)
        assert (response.status_code, response.content) == (200, b"image")
        assert response.headers["content-type"] == "image/jpeg"
    assert _poster_calls(tmdb) == 1


def test_an_unknown_film_or_one_without_a_poster_is_404(client: TestClient, tmdb: FakeTmdb) -> None:
    assert _visit(client, tmdb_id=105)["poster_url"] is None
    assert client.get("/api/v1/films/posters/105").status_code == 404
    assert client.get("/api/v1/films/posters/999").status_code == 404


def test_a_poster_is_refreshed_after_five_months(
    client: TestClient, app: FastAPI, tmdb: FakeTmdb
) -> None:
    _visit(client, tmdb_id=101)
    client.get(POSTER)
    _set_now(app, NOW + dt.timedelta(days=149))
    client.get(POSTER)
    assert _poster_calls(tmdb) == 1
    _set_now(app, NOW + dt.timedelta(days=151))
    client.get(POSTER)
    assert _poster_calls(tmdb) == 2
    client.get(POSTER)
    assert _poster_calls(tmdb) == 2


def test_an_old_poster_is_kept_until_six_months_then_removed(
    client: TestClient, app: FastAPI, tmdb: FakeTmdb
) -> None:
    folder: Path = app.state.poster_dir
    visit = _visit(client, tmdb_id=101)
    client.get(POSTER)
    tmdb.fails_with = 500
    _set_now(app, NOW + dt.timedelta(days=170))
    assert client.get(POSTER).status_code == 200
    _set_now(app, NOW + dt.timedelta(days=181))
    assert client.get(POSTER).status_code == 404
    assert list(folder.iterdir()) == []

    # The match outlives the details, so the poster comes back when TMDB does.
    assert client.get(f"/api/v1/visits/{visit['id']}").json()["tmdb_id"] == 101
    tmdb.fails_with = None
    assert client.get(POSTER).status_code == 200


# --- upkeep -----------------------------------------------------------------------------------


def _refresh(app: FastAPI, db: Session, days: int) -> dict[int, str | None]:
    refresh_all(db, app.state.tmdb, app.state.poster_dir, NOW + dt.timedelta(days=days))
    db.expire_all()
    return {film.tmdb_id: film.title for film in db.scalars(select(models.Film))}


def test_upkeep_refreshes_your_films_and_drops_the_rest(
    client: TestClient, app: FastAPI, tmdb: FakeTmdb, db: Session
) -> None:
    client.get("/api/v1/films/search", params={"q": "night"})  # stores 101 and 102
    _visit(client, tmdb_id=101)
    tmdb.films[101] = ("Night Harbor: Restored", "2026-03-06", "/new.jpg")
    assert _refresh(app, db, 100) == {101: "Night Harbor", 102: "Night Harbor"}
    assert _refresh(app, db, 151) == {101: "Night Harbor: Restored"}


def test_upkeep_blanks_details_it_could_not_refresh_in_time(
    client: TestClient, app: FastAPI, tmdb: FakeTmdb, db: Session
) -> None:
    _visit(client, tmdb_id=101)
    _visit(client, tmdb_id=103, title="Paper Moons")
    client.get(POSTER)
    tmdb.calls.clear()
    tmdb.fails_with = 500
    assert _refresh(app, db, 170) == {101: "Night Harbor", 103: "Paper Moons"}
    assert len(tmdb.calls) == 1  # gives up after the first failure
    assert _refresh(app, db, 181) == {101: None, 103: None}
    assert list(app.state.poster_dir.iterdir()) == []
    tmdb.fails_with = None
    assert _refresh(app, db, 182) == {101: "Night Harbor", 103: "Paper Moons"}

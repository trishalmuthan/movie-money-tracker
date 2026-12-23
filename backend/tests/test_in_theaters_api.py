import datetime as dt

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.deps import get_now
from tests.fake_tmdb import FakeTmdb

URL = "/api/v1/films/in-theaters"
NOW = dt.datetime(2026, 10, 15, 12)


@pytest.fixture(autouse=True)
def _setup(app: FastAPI, client: TestClient) -> None:
    client.post("/api/v1/chains", json={"name": "Rialto", "standard_ticket_price": 1300})
    app.dependency_overrides[get_now] = lambda: NOW


def _titles(client: TestClient) -> list[str]:
    return [film["title"] for film in client.get(URL).json()["films"]]


def _visit(client: TestClient, title: str, tmdb_id: int | None) -> None:
    body = {"date": "2026-10-01", "chain_id": 1, "title": title, "tmdb_id": tmdb_id}
    saved = client.post("/api/v1/visits", json={**body, "payment_source": "free"})
    assert saved.status_code == 201


def test_lists_films_with_what_they_are_about(client: TestClient, tmdb: FakeTmdb) -> None:
    listed = client.get(URL).json()
    assert listed["unavailable"] is None
    assert listed["films"][0] == {
        "tmdb_id": 101,
        "title": "Night Harbor",
        "release_date": "2026-03-06",
        "poster_url": "/api/v1/films/posters/101",
        "overview": "About 101",
    }
    assert client.get("/api/v1/films/posters/101").status_code == 200


def test_leaves_out_what_you_have_seen(client: TestClient, tmdb: FakeTmdb) -> None:
    _visit(client, "Night Harbor", 101)
    _visit(client, "PAPER moons", None)  # not matched to a film yet
    assert _titles(client) == ["Posterless"]


def test_leaves_out_what_has_not_opened_yet(client: TestClient, tmdb: FakeTmdb) -> None:
    tmdb.films[101] = ("Night Harbor", "2026-10-16", "/harbor.jpg")
    assert _titles(client) == ["Paper Moons", "Posterless"]


def test_asks_tmdb_again_after_six_hours(app: FastAPI, client: TestClient, tmdb: FakeTmdb) -> None:
    assert len(_titles(client)) == 3
    tmdb.showing = [104]
    assert len(_titles(client)) == 3
    app.dependency_overrides[get_now] = lambda: NOW + dt.timedelta(hours=6)
    assert _titles(client) == ["The Lantern Road: Part One"]


def test_keeps_the_last_list_when_tmdb_goes_down(
    app: FastAPI, client: TestClient, tmdb: FakeTmdb
) -> None:
    tmdb.fails_with = 500
    assert client.get(URL).json() == {"films": [], "unavailable": "unreachable"}
    tmdb.fails_with = None
    assert len(_titles(client)) == 3
    tmdb.fails_with = 500
    app.dependency_overrides[get_now] = lambda: NOW + dt.timedelta(hours=7)
    assert len(_titles(client)) == 3


def test_without_a_key(client: TestClient) -> None:
    assert client.get(URL).json() == {"films": [], "unavailable": "no_key"}

import datetime as dt

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.api.deps import get_now
from app.services.films import refresh_all
from tests.fake_tmdb import FakeTmdb

URL = "/api/v1/coming-soon"
NOW = dt.datetime(2026, 10, 15, 12)


@pytest.fixture(autouse=True)
def _setup(app: FastAPI, tmdb: FakeTmdb) -> None:
    app.dependency_overrides[get_now] = lambda: NOW
    tmdb.films[201] = ("Tin Comet", "2026-11-20", "/comet.jpg")
    tmdb.films[202] = ("Salt Orchard", "2026-10-30", None)
    tmdb.films[203] = ("Undated", "", None)
    tmdb.coming = [201, 103, 202]  # 103 is an old film coming back


def _want(client: TestClient, *ids: int) -> None:
    for tmdb_id in ids:
        assert client.put(f"{URL}/{tmdb_id}").status_code == 204


def _titles(client: TestClient, part: str) -> list[str]:
    return [film["title"] for film in client.get(URL).json()[part]]


def test_suggests_popular_films_that_are_not_out_yet(client: TestClient) -> None:
    listed = client.get(URL).json()
    assert listed["wanted"] == [] and listed["unavailable"] is None
    assert listed["popular"] == [
        {
            "tmdb_id": 201,
            "title": "Tin Comet",
            "release_date": "2026-11-20",
            "poster_url": "/api/v1/films/posters/201",
        },
        {"tmdb_id": 202, "title": "Salt Orchard", "release_date": "2026-10-30", "poster_url": None},
    ]


def test_your_list_is_soonest_first_and_undated_last(client: TestClient) -> None:
    _want(client, 203, 201, 202, 101, 201)  # wanting one twice is fine
    assert _titles(client, "wanted") == ["Night Harbor", "Salt Orchard", "Tin Comet", "Undated"]
    assert _titles(client, "popular") == []
    assert client.delete(f"{URL}/201").status_code == 204
    assert client.delete(f"{URL}/201").status_code == 204
    assert "Tin Comet" not in _titles(client, "wanted")
    assert _titles(client, "popular") == ["Tin Comet"]


def test_a_film_leaves_your_list_once_you_have_seen_it(client: TestClient) -> None:
    client.post("/api/v1/chains", json={"name": "Rialto", "standard_ticket_price": 1300})
    _want(client, 101)
    visit = {"date": "2026-10-01", "chain_id": 1, "title": "Night Harbor", "tmdb_id": 101}
    saved = client.post("/api/v1/visits", json={**visit, "payment_source": "free"}).json()
    assert _titles(client, "wanted") == []
    client.delete(f"/api/v1/visits/{saved['id']}")
    assert _titles(client, "wanted") == ["Night Harbor"]


def test_a_film_tmdb_does_not_have(client: TestClient) -> None:
    assert client.put(f"{URL}/999").status_code == 404


def test_your_list_still_shows_when_tmdb_is_down(client: TestClient, tmdb: FakeTmdb) -> None:
    _want(client, 201)
    tmdb.fails_with = 500
    listed = client.get(URL).json()
    assert [film["title"] for film in listed["wanted"]] == ["Tin Comet"]
    assert listed["popular"] == [] and listed["unavailable"] == "unreachable"


def test_a_moved_release_date_is_picked_up_within_a_day(
    app: FastAPI, client: TestClient, tmdb: FakeTmdb
) -> None:
    _want(client, 201)
    tmdb.films[201] = ("Tin Comet", "2027-02-05", "/comet.jpg")
    tmdb.coming = []
    client.get(URL)
    assert client.get(URL).json()["wanted"][0]["release_date"] == "2026-11-20"
    app.dependency_overrides[get_now] = lambda: NOW + dt.timedelta(days=1)
    client.get(URL)  # looks again after replying
    assert client.get(URL).json()["wanted"][0]["release_date"] == "2027-02-05"


def test_upkeep_keeps_the_films_on_your_list(app: FastAPI, client: TestClient, db: Session) -> None:
    _want(client, 201)
    refresh_all(db, app.state.tmdb, app.state.poster_dir, NOW + dt.timedelta(days=151))
    assert _titles(client, "wanted") == ["Tin Comet"]

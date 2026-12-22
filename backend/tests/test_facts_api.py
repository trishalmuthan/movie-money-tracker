import datetime as dt

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import models
from app.services.films import refresh_all
from tests.fake_tmdb import FakeTmdb


@pytest.fixture(autouse=True)
def _chain(client: TestClient) -> None:
    client.post("/api/v1/chains", json={"name": "Rialto", "standard_ticket_price": 1300})


def _visit(client: TestClient, day: str, title: str, tmdb_id: int | None = None, cost: int = 0):
    body = {"date": day, "chain_id": 1, "title": title, "my_cost": cost, "tmdb_id": tmdb_id}
    source = "bank" if cost else "free"
    response = client.post("/api/v1/visits", json={**body, "payment_source": source})
    assert response.status_code == 201


def test_logging_a_film_fetches_its_length_and_genres(client: TestClient, tmdb: FakeTmdb) -> None:
    client.get("/api/v1/films/search", params={"q": "night"})  # remembers it without a runtime
    _visit(client, "2026-03-10", "Night Harbor", 101, cost=505)
    _visit(client, "2025-03-10", "Paper Moons", 103)
    _visit(client, "2026-04-10", "Local Shorts Night", cost=505)
    assert client.get("/api/v1/facts", params={"year": 2026}).json() == {
        "movies": 2,
        "timed_movies": 1,
        "minutes": 101,
        "cost_per_hour": 300,
        "longest": {"title": "Night Harbor", "minutes": 101},
        "genres": [{"name": "Drama", "movies": 1}],
    }
    assert client.get("/api/v1/facts").json()["minutes"] == 101 + 103
    film = next(f for f in client.get("/api/v1/films").json() if f["tmdb_id"] == 101)
    assert (film["runtime"], film["genres"]) == (101, ["Drama"])


def test_searching_again_keeps_what_we_know(client: TestClient, tmdb: FakeTmdb) -> None:
    _visit(client, "2026-03-10", "Night Harbor", 101)
    client.get("/api/v1/films/search", params={"q": "night"})
    assert client.get("/api/v1/facts").json()["minutes"] == 101


def test_no_visits(client: TestClient) -> None:
    facts = client.get("/api/v1/facts").json()
    assert (facts["movies"], facts["cost_per_hour"], facts["genres"]) == (0, None, [])


def test_upkeep_fills_in_films_from_before_and_drops_details_past_the_limit(
    app: FastAPI, client: TestClient, tmdb: FakeTmdb, db: Session
) -> None:
    _visit(client, "2026-03-10", "Night Harbor", 101)
    film = db.scalars(select(models.Film)).one()
    film.runtime = film.genres = film.details_at = None  # as a film from an older version is
    db.commit()
    now = dt.datetime.now()
    refresh_all(db, app.state.tmdb, app.state.poster_dir, now)
    assert client.get("/api/v1/facts").json()["minutes"] == 101

    tmdb.fails_with = 500
    refresh_all(db, app.state.tmdb, app.state.poster_dir, now + dt.timedelta(days=170))
    assert client.get("/api/v1/facts").json()["minutes"] == 101
    refresh_all(db, app.state.tmdb, app.state.poster_dir, now + dt.timedelta(days=181))
    assert client.get("/api/v1/facts").json()["minutes"] == 0

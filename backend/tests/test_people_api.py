import datetime as dt

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.deps import get_today
from tests.fake_tmdb import FakeTmdb


def _credit(id_: int, name: str, **more: object) -> dict[str, object]:
    return {"id": id_, "name": name, "profile_path": f"/p{id_}.jpg", **more}


@pytest.fixture(autouse=True)
def _seen(client: TestClient, tmdb: FakeTmdb) -> None:
    ana = _credit(1, "Ana Reyes", order=1, character="The Captain")
    bo = _credit(2, "Bo Lindqvist", order=0) | {"profile_path": None}
    extra = _credit(3, "Cy Okafor", order=40)
    filler = [_credit(50 + i, f"Extra {i}", order=2 + i) for i in range(12)]
    di = _credit(4, "Di Moreau", job="Director")
    writer = _credit(5, "Ed Writer", job="Writer")
    tmdb.credits = {
        101: {"cast": [extra, ana, bo, *filler], "crew": [di, writer]},
        103: {"cast": [ana, bo, extra], "crew": [di, writer]},
    }
    client.post("/api/v1/chains", json={"name": "Rialto", "standard_ticket_price": 1300})
    seen = [("2026-03-10", "Night Harbor", 101), ("2026-03-12", "Night Harbor", 101)]
    for day, title, tmdb_id in [*seen, ("2026-04-01", "Paper Moons", 103)]:
        body = {"date": day, "chain_id": 1, "title": title, "tmdb_id": tmdb_id}
        client.post("/api/v1/visits", json={**body, "payment_source": "free"})


def test_everyone_you_have_seen_with_their_parts(client: TestClient) -> None:
    people = {person["name"]: person for person in client.get("/api/v1/people").json()}
    assert "Ed Writer" not in people
    # Billed 40th in one film, but third in the other.
    assert [credit["film_id"] for credit in people["Cy Okafor"]["credits"]] == [103]
    assert people["Bo Lindqvist"]["photo_url"] is None
    # Seeing a film twice is still one film.
    assert people["Ana Reyes"] == {
        "tmdb_id": 1,
        "name": "Ana Reyes",
        "photo_url": "/api/v1/people/1/photo",
        "credits": [
            {"film_id": 103, "role": "actor", "character": "The Captain"},
            {"film_id": 101, "role": "actor", "character": "The Captain"},
        ],
    }
    assert people["Di Moreau"]["credits"][0] == {
        "film_id": 103,
        "role": "director",
        "character": None,
    }


def _film(id_: int, title: str, released: str, **more: object) -> dict[str, object]:
    return {"id": id_, "title": title, "release_date": released, "poster_path": None, **more}


def test_what_to_see_them_in_next(app: FastAPI, client: TestClient, tmdb: FakeTmdb) -> None:
    app.dependency_overrides[get_today] = lambda: dt.date(2026, 10, 15)
    tmdb.careers[1] = {
        "cast": [
            _film(204, "Far Off", "2027-08-01", character=""),
            _film(203, "Soon", "2026-11-01", character="Herself"),
            _film(202, "Long Gone", "2019-01-01"),
            _film(201, "Undated", ""),
            _film(105, "Posterless", "2026-01-02", character="A guard"),  # in theaters now
            _film(101, "Night Harbor", "2026-03-06"),  # in theaters, but seen
        ],
        "crew": [_film(203, "Soon", "2026-11-01", job="Director")],
    }
    found = client.get("/api/v1/people/1/next").json()
    assert found["unavailable"] is None
    assert [(f["title"], f["in_theaters"], f["role"], f["character"]) for f in found["films"]] == [
        ("Posterless", True, "actor", "A guard"),
        ("Soon", False, "director", None),
        ("Far Off", False, "actor", None),
    ]
    assert client.get("/api/v1/people/2/next").json() == {"films": [], "unavailable": None}
    tmdb.fails_with = 401
    assert client.get("/api/v1/people/1/next").json()["unavailable"] == "bad_key"


def test_a_photo_is_downloaded_once(client: TestClient, tmdb: FakeTmdb) -> None:
    for _ in range(2):
        assert client.get("/api/v1/people/1/photo").status_code == 200
    assert tmdb.calls.count("/t/p/w185/p1.jpg") == 1
    assert client.get("/api/v1/people/2/photo").status_code == 404
    assert client.get("/api/v1/people/999/photo").status_code == 404

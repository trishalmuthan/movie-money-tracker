import pytest
from fastapi.testclient import TestClient

from tests.fake_tmdb import FakeTmdb


def _credit(id_: int, name: str, **more: object) -> dict[str, object]:
    return {"id": id_, "name": name, "profile_path": f"/p{id_}.jpg", **more}


@pytest.fixture(autouse=True)
def _seen(client: TestClient, tmdb: FakeTmdb) -> None:
    ana = _credit(1, "Ana Reyes", order=1)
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


def test_people_in_two_films_with_your_latest_visits(client: TestClient) -> None:
    people = client.get("/api/v1/people").json()
    # Cy is billed too low in one of them, and seeing a film twice is still one film.
    assert [person["name"] for person in people["actors"]] == ["Ana Reyes", "Bo Lindqvist"]
    assert people["actors"][1]["photo_url"] is None
    assert people["directors"] == [
        {
            "tmdb_id": 4,
            "name": "Di Moreau",
            "photo_url": "/api/v1/people/4/photo",
            "films": [
                {
                    "visit_id": 3,
                    "title": "Paper Moons",
                    "poster_url": "/api/v1/films/posters/103",
                },
                {
                    "visit_id": 2,
                    "title": "Night Harbor",
                    "poster_url": "/api/v1/films/posters/101",
                },
            ],
        }
    ]


def test_a_photo_is_downloaded_once(client: TestClient, tmdb: FakeTmdb) -> None:
    for _ in range(2):
        assert client.get("/api/v1/people/1/photo").status_code == 200
    assert tmdb.calls.count("/t/p/w185/p1.jpg") == 1
    assert client.get("/api/v1/people/2/photo").status_code == 404
    assert client.get("/api/v1/people/999/photo").status_code == 404

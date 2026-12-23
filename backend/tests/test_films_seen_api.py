"""The Films page: one entry per film, or per title when unmatched (M4 Task 5)."""

from fastapi.testclient import TestClient

from tests.fake_tmdb import FakeTmdb


def _add(client: TestClient, day: str, title: str, **extra: object) -> dict:
    body = {"date": day, "chain_id": 1, "title": title, "payment_source": "free", **extra}
    response = client.post("/api/v1/visits", json=body)
    assert response.status_code == 201, response.text
    return response.json()


def _chain(client: TestClient) -> None:
    client.post("/api/v1/chains", json={"name": "Regal", "standard_ticket_price": 1500})


GUESTS = {"my_cost": 650, "guest_count": 3, "guest_cost": 1950, "joined_count": 1}


def test_visits_to_one_film_are_one_entry(client: TestClient, tmdb: FakeTmdb) -> None:
    _chain(client)
    _add(client, "2026-03-10", "Night Harbor", tmdb_id=101)
    _add(client, "2026-04-02", "night harbor", tmdb_id=101, payment_source="bank", **GUESTS)
    assert client.get("/api/v1/films").json() == [
        {
            "tmdb_id": 101,
            "title": "Night Harbor",
            "year": 2026,
            "poster_url": "/api/v1/films/posters/101",
            "runtime": 101,
            "genres": ["Drama"],
            "visits": 2,
            "my_cost": 650,
            "guests": 4,
            "last_seen": "2026-04-02",
            "log": [
                {
                    "id": 2,
                    "date": "2026-04-02",
                    "chain_id": 1,
                    "guest_count": 3,
                    "joined_count": 1,
                    "amount": 2600,
                    "payment_source": "bank",
                    "note": None,
                    "buddies": [],
                },
                {
                    "id": 1,
                    "date": "2026-03-10",
                    "chain_id": 1,
                    "guest_count": 0,
                    "joined_count": 0,
                    "amount": 0,
                    "payment_source": "free",
                    "note": None,
                    "buddies": [],
                },
            ],
        }
    ]


def test_the_cost_is_what_it_really_cost_me(client: TestClient, tmdb: FakeTmdb) -> None:
    _chain(client)
    card = {"chain_id": 1, "date": "2026-01-01", "price_paid": 3500, "face_value": 5000}
    client.post("/api/v1/gift-cards", json=card)
    _add(client, "2026-03-10", "Night Harbor", tmdb_id=101, payment_source="gift_card", **GUESTS)
    assert client.get("/api/v1/films").json()[0]["my_cost"] == 455  # $6.50 at 70¢ on the dollar


def test_unmatched_titles_are_grouped_and_sorted_with_the_rest(
    client: TestClient, tmdb: FakeTmdb
) -> None:
    _chain(client)
    _add(client, "2026-01-15", "Local Shorts Night")
    _add(client, "2026-02-15", "local shorts night")
    _add(client, "2026-02-01", "Night Harbor", tmdb_id=101)
    _add(client, "2026-01-01", "!!!")
    _add(client, "2025-12-01", "???")
    films = client.get("/api/v1/films").json()
    assert [(f["title"], f["visits"], f["tmdb_id"]) for f in films] == [
        ("local shorts night", 2, None),
        ("Night Harbor", 1, 101),
        ("!!!", 1, None),
        ("???", 1, None),
    ]


def test_activity_shows_a_visit_its_poster(client: TestClient, tmdb: FakeTmdb) -> None:
    _chain(client)
    _add(client, "2026-03-10", "Night Harbor", tmdb_id=101)
    _add(client, "2026-03-09", "Local Shorts Night")
    posters = [entry["poster_url"] for entry in client.get("/api/v1/activity").json()]
    assert posters == ["/api/v1/films/posters/101", None]

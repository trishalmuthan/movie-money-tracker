"""Matching visits logged before films existed (M4 Task 4), on the plan's reference scenario."""

import pytest
from fastapi.testclient import TestClient

from tests.fake_tmdb import FakeTmdb

MATCH = "/api/v1/films/match"


def _add(client: TestClient, day: str, title: str, **extra: object) -> int:
    body = {"date": day, "chain_id": 1, "title": title, "payment_source": "free", **extra}
    response = client.post("/api/v1/visits", json=body)
    assert response.status_code == 201, response.text
    return response.json()["id"]


@pytest.fixture
def ids(client: TestClient, tmdb: FakeTmdb) -> dict[str, int]:
    client.post("/api/v1/chains", json={"name": "Regal", "standard_ticket_price": 1500})
    return {
        "harbor": _add(client, "2026-03-10", "Night Harbor"),
        "harbor again": _add(client, "2026-04-02", "night harbor"),
        "moons": _add(client, "2025-10-20", "Paper Moons"),
        "lantern": _add(client, "2025-10-07", "Lantern Road"),
        "shorts": _add(client, "2026-01-15", "Local Shorts Night"),
    }


def _film_of(client: TestClient, visit_id: int) -> int | None:
    return client.get(f"/api/v1/visits/{visit_id}").json()["tmdb_id"]


def _run(client: TestClient) -> dict:
    response = client.post(MATCH)
    assert response.status_code == 200, response.text
    return response.json()


def _answer(client: TestClient, visit_ids: list[int], tmdb_id: int | None) -> int:
    body = {"visit_ids": visit_ids, "tmdb_id": tmdb_id}
    return client.put(MATCH, json=body).status_code


def test_certain_visits_are_linked_and_the_rest_are_listed(
    client: TestClient, ids: dict[str, int]
) -> None:
    assert client.get(MATCH).json() == {"unmatched": 5, "has_key": True}
    body = _run(client)
    assert body["unavailable"] is None
    assert [(m["film"]["tmdb_id"], m["title"], m["dates"]) for m in body["linked"]] == [
        (101, "night harbor", ["2026-04-02", "2026-03-10"])
    ]
    assert [(g["title"], [s["tmdb_id"] for s in g["suggestions"]]) for g in body["groups"]] == [
        ("Local Shorts Night", []),
        ("Paper Moons", [103]),
        ("Lantern Road", [104]),
    ]
    assert _film_of(client, ids["harbor"]) == _film_of(client, ids["harbor again"]) == 101
    assert _film_of(client, ids["moons"]) is None
    assert client.get(MATCH).json()["unmatched"] == 3


def test_matching_again_changes_nothing(client: TestClient, ids: dict[str, int]) -> None:
    first = _run(client)
    second = _run(client)
    assert second["linked"] == []
    assert second["groups"] == first["groups"]


def test_a_film_you_picked_is_never_replaced(client: TestClient, ids: dict[str, int]) -> None:
    assert _answer(client, [ids["harbor"]], 102) == 204
    _run(client)
    assert _film_of(client, ids["harbor"]) == 102
    assert _film_of(client, ids["harbor again"]) == 101
    assert _answer(client, [ids["harbor"]], 103) == 204  # a stale answer from another tab
    assert _film_of(client, ids["harbor"]) == 102


def test_not_on_tmdb_stops_asking_until_you_pick_a_film(
    client: TestClient, ids: dict[str, int]
) -> None:
    assert _answer(client, [ids["shorts"]], None) == 204
    assert "Local Shorts Night" not in [g["title"] for g in _run(client)["groups"]]
    assert client.get(MATCH).json()["unmatched"] == 2
    visit = client.get(f"/api/v1/visits/{ids['shorts']}").json()
    body = {k: v for k, v in visit.items() if k not in ("id", "poster_url")} | {"tmdb_id": 103}
    client.put(f"/api/v1/visits/{ids['shorts']}", json=body)
    assert _film_of(client, ids["shorts"]) == 103


def test_visits_with_one_title_can_be_for_different_films(
    client: TestClient, ids: dict[str, int]
) -> None:
    old = _add(client, "1984-06-10", "Night Harbor")
    linked = _run(client)["linked"]
    assert {(m["film"]["tmdb_id"], len(m["dates"])) for m in linked} == {(101, 2), (102, 1)}
    assert _film_of(client, old) == 102


def test_what_was_matched_before_tmdb_failed_is_kept(
    client: TestClient, ids: dict[str, int], tmdb: FakeTmdb
) -> None:
    tmdb.fails_after = len(tmdb.calls) + 1  # the first title is searched, the second isn't
    body = _run(client)
    assert body["unavailable"] == "unreachable"
    assert [m["film"]["tmdb_id"] for m in body["linked"]] == [101]
    assert body["groups"] == []  # not searched, so there's nothing to choose from yet
    assert client.get(MATCH).json()["unmatched"] == 3
    tmdb.fails_after = None
    assert len(_run(client)["groups"]) == 3


def test_without_a_key_nothing_changes(client: TestClient) -> None:
    client.post("/api/v1/chains", json={"name": "Regal", "standard_ticket_price": 1500})
    _add(client, "2026-03-10", "Night Harbor")
    assert _run(client) == {"linked": [], "groups": [], "unavailable": "no_key"}
    assert client.get(MATCH).json() == {"unmatched": 1, "has_key": False}


def test_an_answer_that_cannot_be_applied_is_refused(
    client: TestClient, ids: dict[str, int], tmdb: FakeTmdb
) -> None:
    assert _answer(client, [999], 101) == 404
    assert _answer(client, [], 101) == 422
    assert _answer(client, [ids["moons"]], 999) == 422  # TMDB has no such film
    tmdb.fails_with = 500
    assert _answer(client, [ids["moons"]], 104) == 503
    assert _film_of(client, ids["moons"]) is None

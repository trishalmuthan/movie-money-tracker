import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import models

VISIT = {"date": "2026-02-15", "chain_id": 1, "title": "Night Harbor", "payment_source": "free"}


@pytest.fixture(autouse=True)
def _chain(client: TestClient) -> None:
    client.post("/api/v1/chains", json={"name": "Rialto", "standard_ticket_price": 1300})


def _visit(client: TestClient, *buddies: str) -> int:
    saved = client.post("/api/v1/visits", json={**VISIT, "buddies": list(buddies)})
    assert saved.status_code == 201, saved.text
    return saved.json()["id"]


def _buddies(client: TestClient, visit_id: int) -> list[str]:
    return client.get(f"/api/v1/visits/{visit_id}").json()["buddies"]


def _known(db: Session) -> list[str]:
    db.expire_all()
    return sorted(db.scalars(select(models.Buddy.name)))


def test_a_visit_remembers_who_came(client: TestClient, db: Session) -> None:
    visit = _visit(client, " Sam ", "Alex", "sam")
    assert _buddies(client, visit) == ["Alex", "Sam"]
    other = _visit(client, "SAM")  # the same person, however you type it
    assert _buddies(client, other) == ["Sam"]
    assert client.get("/api/v1/films").json()[0]["log"][1]["buddies"] == ["Alex", "Sam"]
    assert _known(db) == ["Alex", "Sam"]


def test_updating_a_visit_keeps_its_buddies_unless_they_are_sent(client: TestClient) -> None:
    visit = _visit(client, "Sam")
    client.put(f"/api/v1/visits/{visit}", json=VISIT)
    assert _buddies(client, visit) == ["Sam"]
    client.put(f"/api/v1/visits/{visit}", json={**VISIT, "buddies": ["Alex"]})
    assert _buddies(client, visit) == ["Alex"]


def test_tagging_changes_nothing_else(client: TestClient) -> None:
    visit = _visit(client)
    before = client.get(f"/api/v1/visits/{visit}").json()
    tagged = client.put(f"/api/v1/visits/{visit}/buddies", json={"buddies": ["Sam"]})
    assert tagged.json() == {**before, "buddies": ["Sam"]}
    assert client.put("/api/v1/visits/99/buddies", json={"buddies": []}).status_code == 404


def test_someone_on_no_visit_is_forgotten(client: TestClient, db: Session) -> None:
    first, second = _visit(client, "Sam", "Alex"), _visit(client, "Alex")
    client.delete(f"/api/v1/visits/{first}")
    assert _known(db) == ["Alex"]
    client.put(f"/api/v1/visits/{second}/buddies", json={"buddies": []})
    assert _known(db) == []


def test_renaming_and_merging(client: TestClient, db: Session) -> None:
    both, one = _visit(client, "Sam", "Samm"), _visit(client, "Samm")

    def rename(old: str, new: str) -> int:
        return client.post(
            "/api/v1/buddies/rename", json={"name": old, "new_name": new}
        ).status_code

    assert rename("Samm", "Sam") == 204
    assert _buddies(client, both) == _buddies(client, one) == ["Sam"]
    assert rename("Sam", "SAM") == 204
    assert rename("SAM", "Samira") == 204
    assert _buddies(client, one) == ["Samira"] and _known(db) == ["Samira"]
    assert rename("Nobody", "Alex") == 404


def test_names_must_be_real(client: TestClient) -> None:
    for bad in ["  ", "x" * 61]:
        assert client.post("/api/v1/visits", json={**VISIT, "buddies": [bad]}).status_code == 422

from fastapi.testclient import TestClient


def test_set_change_and_remove_a_budget(client: TestClient) -> None:
    client.post("/api/v1/chains", json={"name": "Rialto", "standard_ticket_price": 1300})
    card = {"chain_id": 1, "price_paid": 4000, "face_value": 5000}
    client.post("/api/v1/gift-cards", json={**card, "date": "2025-12-01"})
    client.post("/api/v1/gift-cards", json={**card, "date": "2026-03-01"})
    # TODAY is Oct 15, 2026: day 288 of 365.
    unset = {"year": 2026, "amount": None, "spent": 4000, "estimate": 5069}
    assert client.get("/api/v1/budgets/2026").json() == unset

    for amount in (50000, 45000):
        saved = client.put("/api/v1/budgets/2026", json={"amount": amount})
        assert saved.json() == {**unset, "amount": amount}
    assert client.get("/api/v1/budgets/2025").json()["amount"] is None
    assert client.get("/api/v1/budgets/2025").json()["estimate"] is None

    for _ in range(2):
        assert client.delete("/api/v1/budgets/2026").status_code == 204
    assert client.get("/api/v1/budgets/2026").json() == unset


def test_a_budget_must_be_a_real_amount(client: TestClient) -> None:
    for amount in (0, -100, 100_000_01):
        assert client.put("/api/v1/budgets/2026", json={"amount": amount}).status_code == 422
    assert client.get("/api/v1/budgets/1900").status_code == 422

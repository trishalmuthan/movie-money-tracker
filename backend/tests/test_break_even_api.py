from fastapi.testclient import TestClient


def test_break_even_uses_your_plan_and_visits(client: TestClient) -> None:
    assert client.get("/api/v1/break-even").json() == []
    client.post("/api/v1/chains", json={"name": "Rialto", "standard_ticket_price": 1300})
    plan = {"chain_id": 1, "amount": 2999, "billing_day": 24, "payment_source": "gift_card"}
    client.post("/api/v1/plans", json={**plan, "start_date": "2026-09-24"})
    visit = {"date": "2026-10-02", "chain_id": 1, "title": "Night Harbor", "payment_source": "free"}
    client.post("/api/v1/visits", json=visit)
    months = client.get("/api/v1/break-even").json()
    assert [m["month"] for m in months] == ["2026-10", "2026-09"]
    assert months[0] == {
        "month": "2026-10",
        "chain_id": 1,
        "chain_name": "Rialto",
        "fee": 2999,
        "ticket_price": 1300,
        "movies": 1,
        "worth": 1300,
        "more_needed": 2,
        "ongoing": True,
    }

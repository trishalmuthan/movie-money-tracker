"""The dashboard's numbers, on the M6 plan's reference scenario (made up)."""

from fastapi.testclient import TestClient


def _post(client: TestClient, path: str, body: dict[str, object]) -> None:
    response = client.post(f"/api/v1/{path}", json=body)
    assert response.status_code == 201, response.text


def _chain(client: TestClient) -> None:
    _post(client, "chains", {"name": "Rialto", "standard_ticket_price": 1300})


def _card(client: TestClient, day: str) -> None:
    card = {"chain_id": 1, "date": day, "price_paid": 4000, "face_value": 5000}
    _post(client, "gift-cards", card)


def _visit(client: TestClient, day: str, title: str, **extra: object) -> None:
    body = {"date": day, "chain_id": 1, "title": title, "payment_source": "free", **extra}
    _post(client, "visits", body)


def _refund(client: TestClient, day: str, amount: int, destination: str = "bank") -> None:
    body = {"date": day, "chain_id": 1, "amount": amount, "destination": destination}
    _post(client, "credits", body)


def _fee(client: TestClient, month: str, source: str) -> None:
    plan = {"chain_id": 1, "amount": 1000, "billing_day": 20, "payment_source": source}
    dates = {"start_date": f"{month}-01", "end_date": f"{month}-28"}
    _post(client, "plans", {**plan, **dates})


def _reference(client: TestClient) -> None:
    _chain(client)
    _card(client, "2025-11-10")
    _fee(client, "2025-11", "bank")
    _visit(client, "2025-11-25", "Night Harbor", guest_count=1)
    _refund(client, "2025-12-05", 400)
    _fee(client, "2026-01", "gift_card")
    guests = {"my_cost": 600, "guest_count": 2, "guest_cost": 1200, "payment_source": "bank"}
    _visit(client, "2026-01-25", "Paper Moons", **guests)
    _visit(client, "2026-02-03", "The Lantern Road")


def _spending(cards: int, fees: int, mine: int, guests: int, refunds: int) -> dict[str, int]:
    return {
        "gift_cards": cards,
        "subscription": fees,
        "my_tickets": mine,
        "guest_tickets": guests,
        "refunds": refunds,
    }


def test_the_reference_scenario(client: TestClient) -> None:
    _reference(client)
    assert client.get("/api/v1/dashboard").json() == {
        "all_time": {
            "spent": 6400,
            "spending": _spending(4000, 1000, 600, 1200, -400),
            "movies": 3,
            "tickets": 6,
            "cost_per_movie": 800,
            "full_price_per_movie": 1300,
            "cost_per_ticket": 1067,
            "saved_vs_full_price": 1500,
            "gift_card_discounts": 1000,
        },
        "years": [
            {
                "year": 2026,
                "spent": 1800,
                "spending": _spending(0, 0, 600, 1200, 0),
                "movies": 2,
                "tickets": 4,
                "cost_per_movie": 700,
                "full_price_per_movie": 1300,
                "cost_per_ticket": 450,
                "saved_vs_full_price": 1200,
                "gift_card_discounts": 0,
                "months": [
                    {
                        "month": "2026-01",
                        "spent": 1800,
                        "spending": _spending(0, 0, 600, 1200, 0),
                        "movies": 1,
                    },
                    {
                        "month": "2026-02",
                        "spent": 0,
                        "spending": _spending(0, 0, 0, 0, 0),
                        "movies": 1,
                    },
                ],
            },
            {
                "year": 2025,
                "spent": 4600,
                "spending": _spending(4000, 1000, 0, 0, -400),
                "movies": 1,
                "tickets": 2,
                "cost_per_movie": 1000,
                "full_price_per_movie": 1300,
                "cost_per_ticket": 2300,
                "saved_vs_full_price": 300,
                "gift_card_discounts": 1000,
                "months": [
                    {
                        "month": "2025-11",
                        "spent": 5000,
                        "spending": _spending(4000, 1000, 0, 0, 0),
                        "movies": 1,
                    },
                    {
                        "month": "2025-12",
                        "spent": -400,
                        "spending": _spending(0, 0, 0, 0, -400),
                        "movies": 0,
                    },
                ],
            },
        ],
    }


def test_nothing_logged(client: TestClient) -> None:
    body = client.get("/api/v1/dashboard").json()
    assert body["years"] == []
    assert body["all_time"]["spent"] == 0
    assert body["all_time"]["cost_per_ticket"] is None


def test_a_year_without_movies_has_no_cost_per_movie_or_ticket(client: TestClient) -> None:
    _chain(client)
    _card(client, "2025-11-10")
    (year,) = client.get("/api/v1/dashboard").json()["years"]
    assert (year["spent"], year["movies"]) == (4000, 0)
    assert (year["cost_per_movie"], year["cost_per_ticket"]) == (None, None)


def test_quiet_months_and_years_between_entries_are_included(client: TestClient) -> None:
    _chain(client)
    _visit(client, "2024-12-30", "Night Harbor")
    _visit(client, "2026-02-03", "Paper Moons")
    years = client.get("/api/v1/dashboard").json()["years"]
    months = {y["year"]: [m["month"][5:] for m in y["months"]] for y in years}
    assert months == {
        2026: ["01", "02"],
        2025: [f"{m:02d}" for m in range(1, 13)],
        2024: ["12"],
    }


def test_refunds_can_outweigh_spending(client: TestClient) -> None:
    _chain(client)
    _visit(client, "2025-05-27", "Night Harbor", guest_count=1)
    _refund(client, "2025-05-27", 717)
    _refund(client, "2025-05-28", 300, "gift_card")  # back on a card: not bank money
    (year,) = client.get("/api/v1/dashboard").json()["years"]
    assert (year["spent"], year["cost_per_ticket"]) == (-717, -359)


def test_full_price_is_the_average_for_the_chains_you_went_to(client: TestClient) -> None:
    _chain(client)
    _post(client, "chains", {"name": "Bijou", "standard_ticket_price": 1600})
    _visit(client, "2026-01-05", "Night Harbor")
    _visit(client, "2026-01-06", "Paper Moons")
    _visit(client, "2026-01-07", "The Lantern Road", chain_id=2)
    assert client.get("/api/v1/dashboard").json()["all_time"]["full_price_per_movie"] == 1400

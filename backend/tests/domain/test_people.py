import datetime as dt

from app.domain.films import Person
from app.domain.people import everyone, is_ahead

ANA = Person(1, "Ana Reyes", "actor", None, "The Captain")
ANA_AGAIN = Person(1, "Ana Reyes", "actor", None, "A ghost")
ANA_DIRECTS = Person(1, "Ana Reyes", "director", None)
BO = Person(2, "Bo Lindqvist", "actor", None)


def test_groups_credits_by_person_across_films() -> None:
    found = everyone([("a", [ANA_DIRECTS, ANA, ANA_AGAIN]), ("b", [ANA, BO])])
    credits = {a.person.name: [(film, p.role, p.character) for film, p in a.credits] for a in found}
    assert set(credits) == {"Ana Reyes", "Bo Lindqvist"}
    # Acting and directing both count; a second part in one film doesn't, and the first billed wins.
    assert sorted(credits["Ana Reyes"], key=str) == [
        ("a", "actor", "The Captain"),
        ("a", "director", None),
        ("b", "actor", "The Captain"),
    ]


def test_only_a_known_later_date_is_ahead() -> None:
    today = dt.date(2026, 10, 15)
    assert is_ahead(dt.date(2026, 10, 16), today)
    assert not is_ahead(today, today)
    assert not is_ahead(None, today)

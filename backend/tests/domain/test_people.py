from app.domain.films import Person
from app.domain.people import regulars

ANA = Person(1, "Ana Reyes", "actor", None)
BO = Person(2, "Bo Lindqvist", "actor", None)
CY = Person(3, "Cy Okafor", "actor", None)
ANA_DIRECTS = Person(1, "Ana Reyes", "director", None)


def test_most_films_first_then_by_name_and_only_with_two() -> None:
    films = [("a", [CY, ANA]), ("b", [CY, ANA, BO]), ("c", [CY])]
    found = regulars(films, "actor", 10)
    assert [(r.person.name, r.films) for r in found] == [
        ("Cy Okafor", ["a", "b", "c"]),
        ("Ana Reyes", ["a", "b"]),
    ]
    assert len(regulars(films, "actor", 1)) == 1


def test_roles_are_separate_and_a_double_credit_counts_once() -> None:
    films = [("a", [ANA, ANA, ANA_DIRECTS]), ("b", [ANA_DIRECTS])]
    assert regulars(films, "actor", 10) == []
    assert [r.films for r in regulars(films, "director", 10)] == [["a", "b"]]

"""Which TMDB result, if any, a visit is certainly for (M4 Task 1). Films are made up."""

import datetime as dt

import pytest

from app.domain.films import FilmInfo, normalize_title, pick_match

D = dt.date
NIGHT_HARBOR = FilmInfo(101, "Night Harbor", D(2026, 3, 6), "/a.jpg")
NIGHT_HARBOR_1984 = FilmInfo(102, "Night Harbor", D(1984, 6, 1), "/b.jpg")
PAPER_MOONS = FilmInfo(103, "Paper Moons", D(1999, 10, 15), "/c.jpg")
LANTERN_ROAD = FilmInfo(104, "The Lantern Road: Part One", D(2025, 10, 2), "/d.jpg")


def _released(day: dt.date | None, tmdb_id: int = 1) -> FilmInfo:
    return FilmInfo(tmdb_id, "Some Film", day, None)


@pytest.mark.parametrize(
    ("title", "day"), [("Night Harbor", D(2026, 3, 10)), ("night harbor", D(2026, 4, 2))]
)
def test_the_one_recent_film_with_the_same_title_matches(title: str, day: dt.date) -> None:
    assert pick_match(title, day, [NIGHT_HARBOR_1984, NIGHT_HARBOR]) is NIGHT_HARBOR


def test_an_old_film_shown_again_is_left_to_you() -> None:
    assert pick_match("Paper Moons", D(2025, 10, 20), [PAPER_MOONS]) is None


def test_a_different_title_is_left_to_you() -> None:
    assert pick_match("Lantern Road", D(2025, 10, 7), [LANTERN_ROAD]) is None


def test_two_films_that_both_fit_are_left_to_you() -> None:
    both = [_released(D(2026, 3, 1), 1), _released(D(2026, 2, 1), 2)]
    assert pick_match("Some Film", D(2026, 3, 10), both) is None


@pytest.mark.parametrize(
    ("released", "fits"),
    [
        (D(2026, 4, 9), True),  # a preview, 30 days early
        (D(2026, 4, 10), False),
        (D(2025, 3, 10), True),  # 12 months before
        (D(2025, 3, 9), False),
        (None, False),
    ],
)
def test_the_release_window(released: dt.date | None, fits: bool) -> None:
    found = pick_match("Some Film", D(2026, 3, 10), [_released(released)])
    assert (found is not None) is fits


def test_a_leap_day_visit_has_a_window() -> None:
    assert pick_match("Some Film", D(2028, 2, 29), [_released(D(2027, 2, 28))]) is not None


@pytest.mark.parametrize(
    ("a", "b"),
    [
        ("Spider-Bat:  Home Again!", "spider bat home again"),
        ("The Baker's Son", "The Baker’s Son"),
        ("Café Noir", "Cafe Noir"),
    ],
)
def test_case_punctuation_accents_and_spaces_do_not_matter(a: str, b: str) -> None:
    assert normalize_title(a) == normalize_title(b)


def test_titles_with_no_letters_or_digits_never_match() -> None:
    films = [FilmInfo(1, "???", D(2026, 3, 1), None)]
    assert pick_match("!!!", D(2026, 3, 10), films) is None


def test_titles_in_other_scripts_stay_distinct() -> None:
    assert normalize_title("कांतारा") != normalize_title("कतर")

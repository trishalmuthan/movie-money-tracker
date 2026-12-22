from app.domain.facts import Watched, movie_facts

LONG = Watched("Long One", 180, ("Drama", "War"))
SHORT = Watched("Short One", 90, ("Comedy", "Drama"))
UNKNOWN = Watched("Local Shorts Night", None, ())


def test_hours_genres_and_cost_an_hour() -> None:
    facts = movie_facts([LONG, SHORT, SHORT], 600)
    assert (facts.movies, facts.timed_movies, facts.minutes) == (3, 3, 360)
    assert facts.cost_per_hour == 300  # three $6.00 movies, six hours
    assert facts.longest is LONG
    assert facts.genres == (("Drama", 3), ("Comedy", 2), ("War", 1))


def test_a_film_of_unknown_length_is_counted_but_never_guessed() -> None:
    facts = movie_facts([LONG, UNKNOWN], 600)
    assert (facts.movies, facts.timed_movies, facts.minutes) == (2, 1, 180)
    assert facts.cost_per_hour == 200


def test_nothing_known() -> None:
    facts = movie_facts([UNKNOWN], 600)
    assert (facts.minutes, facts.cost_per_hour, facts.longest, facts.genres) == (0, None, None, ())
    assert movie_facts([], None).movies == 0

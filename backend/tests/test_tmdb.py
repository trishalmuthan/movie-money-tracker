"""The TMDB client against a fake transport: made-up films, no live calls (M4 Task 1)."""

import datetime as dt
import logging
from collections.abc import Callable

import httpx2
import pytest

from app.domain.films import FilmInfo
from app.services.tmdb import TmdbClient, TmdbUnavailable

KEY = "0123456789abcdef0123456789abcdef"
RESULT = {
    "id": 101,
    "title": "Night Harbor",
    "release_date": "2026-03-06",
    "poster_path": "/harbor.jpg",
}
Handler = Callable[[httpx2.Request], httpx2.Response]


def _client(handler: Handler, key: str | None = KEY) -> TmdbClient:
    return TmdbClient(key, transport=httpx2.MockTransport(handler))


def test_search_returns_films() -> None:
    def handler(request: httpx2.Request) -> httpx2.Response:
        assert request.url.path == "/3/search/movie"
        assert request.url.params["query"] == "night harbor"
        undated = {"id": 105, "title": "Undated", "release_date": "", "poster_path": None}
        return httpx2.Response(200, json={"results": [RESULT, undated]})

    assert _client(handler).search("night harbor") == [
        FilmInfo(101, "Night Harbor", dt.date(2026, 3, 6), "/harbor.jpg"),
        FilmInfo(105, "Undated", None, None),
    ]


def test_film_details_and_a_film_tmdb_no_longer_has() -> None:
    def handler(request: httpx2.Request) -> httpx2.Response:
        if request.url.path == "/3/movie/101":
            return httpx2.Response(200, json=RESULT)
        return httpx2.Response(404, json={})

    client = _client(handler)
    film = client.film(101)
    assert film is not None and film.title == "Night Harbor"
    assert client.film(999) is None


def test_a_poster_is_downloaded_without_sending_the_key() -> None:
    def handler(request: httpx2.Request) -> httpx2.Response:
        assert request.url.host == "image.tmdb.org"
        assert KEY not in str(request.url)
        assert "authorization" not in request.headers
        return httpx2.Response(200, content=b"jpeg", headers={"content-type": "image/jpeg"})

    assert _client(handler).poster("/harbor.jpg") == b"jpeg"


def test_a_poster_reply_that_is_not_an_image_is_refused() -> None:
    client = _client(lambda _: httpx2.Response(200, html="<p>Sign in to this Wi-Fi</p>"))
    with pytest.raises(TmdbUnavailable):
        client.poster("/harbor.jpg")


def test_a_read_access_token_is_sent_as_a_bearer_token() -> None:
    def handler(request: httpx2.Request) -> httpx2.Response:
        assert request.headers["authorization"] == "Bearer eyJ.made.up"
        assert "api_key" not in request.url.params
        return httpx2.Response(200, json={"results": []})

    assert _client(handler, key="eyJ.made.up").search("x") == []


@pytest.mark.parametrize("key", [None, "", "  "])
def test_no_key_never_calls_tmdb(key: str | None) -> None:
    def handler(_: httpx2.Request) -> httpx2.Response:
        raise AssertionError("called TMDB")

    with pytest.raises(TmdbUnavailable) as caught:
        _client(handler, key=key).search("x")
    assert caught.value.reason == "no_key"


def _timeout(request: httpx2.Request) -> httpx2.Response:
    raise httpx2.ReadError("timed out", request=request)


@pytest.mark.parametrize(
    ("handler", "reason"),
    [
        (lambda _: httpx2.Response(401, json={}), "bad_key"),
        (lambda _: httpx2.Response(429, json={}), "rate_limited"),
        (lambda _: httpx2.Response(503), "unreachable"),
        (lambda _: httpx2.Response(200, text="not json"), "unreachable"),
        (lambda _: httpx2.Response(200, json=["odd"]), "unreachable"),
        (_timeout, "unreachable"),
    ],
)
def test_every_failure_has_a_reason_and_never_shows_the_key(
    handler: Handler, reason: str, caplog: pytest.LogCaptureFixture
) -> None:
    caplog.set_level(logging.DEBUG)
    with pytest.raises(TmdbUnavailable) as caught:
        _client(handler).search("x")
    assert caught.value.reason == reason
    assert KEY not in str(caught.value)
    # A traceback must not show the library error behind it, whose URL holds the key.
    assert caught.value.__context__ is None or caught.value.__suppress_context__
    assert KEY not in caplog.text


@pytest.mark.parametrize(("drops", "succeeds"), [(1, True), (2, True), (3, False)])
def test_a_dropped_connection_is_tried_again(drops: int, succeeds: bool) -> None:
    calls = 0

    def handler(request: httpx2.Request) -> httpx2.Response:
        nonlocal calls
        calls += 1
        if calls <= drops:
            raise httpx2.ConnectError("reset", request=request)
        return httpx2.Response(200, json={"results": []})

    if succeeds:
        assert _client(handler).search("x") == []
    else:
        with pytest.raises(TmdbUnavailable):
            _client(handler).search("x")
    assert calls == min(drops + 1, 3)


def test_an_error_reply_is_not_tried_again() -> None:
    calls = 0

    def handler(_: httpx2.Request) -> httpx2.Response:
        nonlocal calls
        calls += 1
        return httpx2.Response(500)

    with pytest.raises(TmdbUnavailable):
        _client(handler).search("x")
    assert calls == 1

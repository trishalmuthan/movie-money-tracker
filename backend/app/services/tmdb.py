"""The TMDB API (spec §6). Every failure becomes one TmdbUnavailable that never holds the key."""

import datetime as dt
import logging
import re
from dataclasses import dataclass
from typing import Any, Literal

import httpx2

from app.domain.films import FilmDetails, FilmInfo, Person, Role

API = "https://api.themoviedb.org/3"
ATTEMPTS = 3
REGION = "US"  # whose theaters "in theaters now" means
COMING_WITHIN = dt.timedelta(days=180)
POSTERS = "https://image.tmdb.org/t/p/w342"
PHOTOS = "https://image.tmdb.org/t/p/w185"
BILLED = 10  # cast members to remember; past these it's mostly small parts
_IMAGE_PATH = re.compile(r"/[\w-]+\.(jpg|jpeg|png|webp)")  # it becomes a local file name

# The HTTP library logs full URLs, and a v3 key travels in the URL.
logging.getLogger("httpx2").setLevel(logging.WARNING)

type Reason = Literal["no_key", "bad_key", "rate_limited", "unreachable"]


class TmdbUnavailable(Exception):
    def __init__(self, reason: Reason) -> None:
        super().__init__(f"TMDB is unavailable: {reason}")
        self.reason: Reason = reason


@dataclass(frozen=True, slots=True)
class Part:
    """One film in someone's career."""

    film: FilmInfo
    role: Role
    character: str | None


@dataclass(frozen=True, slots=True)
class Showing:
    film: FilmInfo
    overview: str


class TmdbClient:
    def __init__(self, key: str | None, transport: httpx2.BaseTransport | None = None) -> None:
        self._key = (key or "").strip()
        self._http = httpx2.Client(timeout=5, transport=transport)

    @property
    def has_key(self) -> bool:
        return bool(self._key)

    def close(self) -> None:
        self._http.close()

    def check(self) -> None:
        """Raise TmdbUnavailable unless TMDB answers and accepts the key."""
        self._api("/configuration")

    def search(self, query: str) -> list[FilmInfo]:
        data = self._api("/search/movie", query=query)
        try:
            return [_film(item) for item in data["results"]]
        except KeyError, TypeError, ValueError:
            raise TmdbUnavailable("unreachable") from None

    def in_theaters(self) -> list[Showing]:
        """Films TMDB lists as in theaters now, most popular first."""
        return self._showings("/movie/now_playing", region=REGION)

    def coming_soon(self, today: dt.date) -> list[Showing]:
        """Films opening in theaters in the next months, most popular first."""
        listed = self._showings(
            "/discover/movie",
            region=REGION,
            with_release_type="2|3",  # in theaters, limited or wide
            sort_by="popularity.desc",
            **{
                "release_date.gte": (today + dt.timedelta(days=1)).isoformat(),
                "release_date.lte": (today + COMING_WITHIN).isoformat(),
            },
        )
        # Old films coming back are listed too, under the date they first came out.
        return [s for s in listed if s.film.release_date and s.film.release_date > today]

    def _showings(self, path: str, **params: str) -> list[Showing]:
        data = self._api(path, **params)
        try:
            return [
                Showing(_film(item), str(item.get("overview") or "")) for item in data["results"]
            ]
        except KeyError, TypeError, ValueError:
            raise TmdbUnavailable("unreachable") from None

    def film(self, tmdb_id: int) -> FilmInfo | None:
        """The film's details, or None if TMDB doesn't have it."""
        data = self._api(f"/movie/{tmdb_id}", append_to_response="credits")
        if data is None:
            return None
        try:
            return _film(data)
        except KeyError, TypeError, ValueError:
            raise TmdbUnavailable("unreachable") from None

    def career(self, person_id: int) -> list[Part]:
        """Every film they act in or direct, released or not, in no useful order."""
        data = self._api(f"/person/{person_id}/movie_credits") or {}
        try:
            directed = [
                Part(_film(item), "director", None)
                for item in data.get("crew") or ()
                if item.get("job") == "Director"
            ]
            acted = [
                Part(_film(item), "actor", str(item.get("character") or "") or None)
                for item in data.get("cast") or ()
            ]
        except KeyError, TypeError, ValueError:
            raise TmdbUnavailable("unreachable") from None
        return [*directed, *acted]

    def poster(self, path: str) -> bytes | None:
        """The poster image, or None if TMDB doesn't have it."""
        return self._image(POSTERS + path)

    def photo(self, path: str) -> bytes | None:
        """A person's photo, or None if TMDB doesn't have it."""
        return self._image(PHOTOS + path)

    def _image(self, url: str) -> bytes | None:
        """Images need no key to fetch, so it isn't sent."""
        if not self._key:
            raise TmdbUnavailable("no_key")
        response = self._get(url, {}, {})
        if response is None:
            return None
        # A public Wi-Fi sign-in page also answers 200.
        if not response.headers.get("content-type", "").startswith("image/"):
            raise TmdbUnavailable("unreachable")
        return response.content

    def _api(self, path: str, **params: str) -> Any:
        if not self._key:
            raise TmdbUnavailable("no_key")
        headers: dict[str, str] = {}
        if self._key.startswith("eyJ"):  # an API Read Access Token rather than a v3 key
            headers["Authorization"] = f"Bearer {self._key}"
        else:
            params["api_key"] = self._key
        response = self._get(API + path, params, headers)
        if response is None:
            return None
        try:
            return response.json()
        except ValueError:
            raise TmdbUnavailable("unreachable") from None

    def _get(
        self, url: str, params: dict[str, str], headers: dict[str, str]
    ) -> httpx2.Response | None:
        response = self._send(url, params, headers)
        if response.status_code == 404:
            return None
        if response.status_code == 401:
            raise TmdbUnavailable("bad_key")
        if response.status_code == 429:
            raise TmdbUnavailable("rate_limited")
        if response.status_code != 200:
            raise TmdbUnavailable("unreachable")
        return response

    def _send(self, url: str, params: dict[str, str], headers: dict[str, str]) -> httpx2.Response:
        for _ in range(ATTEMPTS):
            try:
                return self._http.get(url, params=params, headers=headers)
            except httpx2.NetworkError, httpx2.RemoteProtocolError:
                continue  # the connection dropped, which TMDB's do now and then
            except httpx2.HTTPError, httpx2.InvalidURL:
                break
        raise TmdbUnavailable("unreachable")


def _film(item: dict[str, Any]) -> FilmInfo:
    released = item.get("release_date")
    return FilmInfo(
        tmdb_id=int(item["id"]),
        title=str(item["title"]),
        release_date=dt.date.fromisoformat(released) if released else None,
        poster_path=_image_path(item.get("poster_path")),
        details=_details(item) if "runtime" in item else None,
    )


def _details(item: dict[str, Any]) -> FilmDetails:
    return FilmDetails(
        runtime=int(item["runtime"] or 0) or None,  # TMDB says 0 when it doesn't know
        genres=tuple(str(genre["name"]) for genre in item.get("genres") or ()),
        people=_people(item.get("credits") or {}),
    )


def _people(credits: dict[str, Any]) -> tuple[Person, ...]:
    """Its directors, then its best-billed cast."""

    def person(entry: dict[str, Any], role: Role) -> Person:
        photo = _image_path(entry.get("profile_path"))
        character = str(entry.get("character") or "")[:200] if role == "actor" else ""
        return Person(int(entry["id"]), str(entry["name"]), role, photo, character or None)

    crew = credits.get("crew") or ()
    cast = sorted(credits.get("cast") or (), key=lambda entry: int(entry["order"]))
    directors = [person(entry, "director") for entry in crew if entry.get("job") == "Director"]
    return (*directors, *(person(entry, "actor") for entry in cast[:BILLED]))


def _image_path(path: str | None) -> str | None:
    return path if path and _IMAGE_PATH.fullmatch(path) else None

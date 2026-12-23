"""A made-up TMDB for tests: the plan's reference films, served without a network."""

import httpx2

FILMS = {
    101: ("Night Harbor", "2026-03-06", "/harbor.jpg"),
    102: ("Night Harbor", "1984-06-01", "/harbor84.jpg"),
    103: ("Paper Moons", "1999-10-15", "/moons.jpg"),
    104: ("The Lantern Road: Part One", "2025-10-02", "/lantern.jpg"),
    105: ("Posterless", "2026-01-02", None),
}


class FakeTmdb:
    def __init__(self) -> None:
        self.films = dict(FILMS)
        self.fails_with: int | None = None  # answer everything with this status
        self.fails_after: int | None = None  # answer this many requests, then stop responding
        self.showing = [101, 103, 105]
        self.coming: list[int] = []
        self.credits: dict[int, dict[str, object]] = {}
        self.careers: dict[int, dict[str, object]] = {}
        self.calls: list[str] = []

    def __call__(self, request: httpx2.Request) -> httpx2.Response:
        path = request.url.path
        self.calls.append(path)
        if self.fails_after is not None and len(self.calls) > self.fails_after:
            raise httpx2.ConnectError("offline", request=request)
        if self.fails_with is not None:
            return httpx2.Response(self.fails_with, json={})
        if request.url.host == "image.tmdb.org":
            return httpx2.Response(200, content=b"image", headers={"content-type": "image/jpeg"})
        if path == "/3/configuration":
            return httpx2.Response(200, json={"images": {}})
        if path == "/3/search/movie":
            words = request.url.params["query"].lower().split()
            found = [self._item(i) for i, film in self.films.items() if words[0] in film[0].lower()]
            return httpx2.Response(200, json={"results": found})
        if path == "/3/movie/now_playing":
            listed = [self._item(i) | {"overview": f"About {i}"} for i in self.showing]
            return httpx2.Response(200, json={"results": listed})
        if path == "/3/discover/movie":
            listed = [self._item(i) for i in self.coming]
            return httpx2.Response(200, json={"results": listed})
        if path.startswith("/3/person/"):
            career = self.careers.get(int(path.split("/")[3]))
            return httpx2.Response(200 if career else 404, json=career or {})
        tmdb_id = int(path.rsplit("/", 1)[1])
        if tmdb_id not in self.films:
            return httpx2.Response(404, json={})
        details: dict[str, object] = {
            "runtime": 100 + tmdb_id % 100,
            "genres": [{"id": 1, "name": "Drama"}],
        }
        details["credits"] = self.credits.get(tmdb_id, {})
        return httpx2.Response(200, json=self._item(tmdb_id) | details)

    def _item(self, tmdb_id: int) -> dict[str, object]:
        title, released, poster = self.films[tmdb_id]
        return {"id": tmdb_id, "title": title, "release_date": released, "poster_path": poster}

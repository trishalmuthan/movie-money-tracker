"""Opening the app from its desktop icon."""

import http.server
import json
import socket
import threading
from collections.abc import Iterator

import pytest

from app import launch


def _serve(body: bytes) -> tuple[http.server.HTTPServer, int]:
    class Handler(http.server.BaseHTTPRequestHandler):
        def do_GET(self) -> None:
            self.send_response(200)
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, format: str, *args: object) -> None:
            pass

    server = http.server.HTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server, server.server_port


@pytest.fixture
def opened(monkeypatch: pytest.MonkeyPatch) -> Iterator[dict[str, list[str]]]:
    seen: dict[str, list[str]] = {"browser": [], "message": [], "started": []}
    monkeypatch.setattr(launch.webbrowser, "open", seen["browser"].append)
    monkeypatch.setattr(launch, "show_message", seen["message"].append)
    monkeypatch.setattr(launch, "start", lambda port: seen["started"].append(str(port)))
    yield seen


@pytest.mark.parametrize("title", ["Admit One", "Movie Money Tracker"])
def test_opens_the_browser_when_the_app_is_already_running(
    opened: dict[str, list[str]], title: str
) -> None:
    server, port = _serve(json.dumps({"info": {"title": title}}).encode())
    launch.main(port)
    server.shutdown()
    assert opened == {"browser": [f"http://127.0.0.1:{port}"], "message": [], "started": []}


def test_says_so_when_something_else_has_the_port(opened: dict[str, list[str]]) -> None:
    server, port = _serve(b"<html>someone else</html>")
    launch.main(port)
    server.shutdown()
    assert opened["browser"] == opened["started"] == []
    assert "Another program" in opened["message"][0]


def test_starts_the_app_when_nothing_is_running(opened: dict[str, list[str]]) -> None:
    with socket.socket() as probe:
        probe.bind(("127.0.0.1", 0))
        port = probe.getsockname()[1]
    launch.main(port)
    assert opened == {"browser": [], "message": [], "started": [str(port)]}


def test_a_failed_start_is_explained(
    opened: dict[str, list[str]], monkeypatch: pytest.MonkeyPatch
) -> None:
    def broken(port: int) -> None:
        raise RuntimeError("no such table")

    monkeypatch.setattr(launch, "start", broken)
    with socket.socket() as probe:
        probe.bind(("127.0.0.1", 0))
        port = probe.getsockname()[1]
    launch.main(port)
    assert "no such table" in opened["message"][0]

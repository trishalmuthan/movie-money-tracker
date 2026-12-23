"""Open the app the way a desktop icon should: `python -m app.launch`.

Starts it if it isn't running, then opens the browser. The window it runs in is how you stop it.
"""

import json
import os
import socket
import sys
import threading
import time
import traceback
import urllib.request
import webbrowser
from typing import Literal

import uvicorn

TITLE = "Admit One"
OLD_TITLE = "Movie Money Tracker"  # a copy started before the app was renamed
PORT = 8000


def main(port: int = PORT) -> None:
    found = whats_running(port)
    if found == "app":
        webbrowser.open(address(port))
    elif found == "other":
        show_message(f"Another program is using port {port}, so Admit One can't start.")
    else:
        try:
            start(port)
        except Exception as error:
            traceback.print_exc()
            show_message(f"Admit One couldn't start.\n\n{error}")


def address(port: int) -> str:
    return f"http://127.0.0.1:{port}"


def whats_running(port: int) -> Literal["app", "other"] | None:
    if _is_free(port):
        return None
    try:
        with urllib.request.urlopen(f"{address(port)}/openapi.json", timeout=3) as response:
            return "app" if json.load(response)["info"]["title"] in (TITLE, OLD_TITLE) else "other"
    except OSError, ValueError, KeyError, TypeError:
        return "other"


def _is_free(port: int) -> bool:
    """Try to take the port. Windows needs two seconds to say that nobody answers on one."""
    with socket.socket() as probe:
        try:
            probe.bind(("127.0.0.1", port))
        except OSError:
            return False
    return True


def start(port: int) -> None:
    from app.main import create_app  # slow to import, and not needed when it's already running

    if sys.platform == "win32":
        os.system("title Admit One")
    print("Admit One is starting...", flush=True)
    threading.Thread(target=_open_when_ready, args=(port,), daemon=True).start()
    uvicorn.run(create_app(), host="127.0.0.1", port=port, log_level="warning")


def _open_when_ready(port: int) -> None:
    for _ in range(120):
        if whats_running(port) == "app":
            print(f"Admit One is running at {address(port)}")
            print("Close this window to stop it.", flush=True)
            webbrowser.open(address(port))
            return
        time.sleep(0.25)


def show_message(text: str) -> None:
    """A message box: the window itself starts minimized, so nobody would read it there."""
    print(text, file=sys.stderr)
    if sys.platform == "win32":
        import ctypes

        ctypes.windll.user32.MessageBoxW(None, text, "Admit One", 0x10)


if __name__ == "__main__":
    main()

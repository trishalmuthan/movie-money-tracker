"""Dated copies of the database, so one lost or damaged file isn't the end of the history."""

import datetime as dt
import logging
import os
import re
import sqlite3
import threading
from contextlib import closing
from pathlib import Path

KEEP = 30
FOLDER_KEY = "backup_folder"
_COPY = re.compile(r"movie-money-(\d{4}-\d{2}-\d{2})\.db")

logger = logging.getLogger(__name__)


class BackupError(Exception):
    """Why a copy couldn't be saved, worded for the person using the app."""


class Backups:
    def __init__(self, database: Path | None) -> None:
        self._database = database
        self._lock = threading.Lock()
        self.problem: str | None = None  # why the latest copy failed, if it did

    @property
    def folder(self) -> Path:
        """The folder you chose, or one beside the database. Readable before any migration."""
        chosen = None
        if self._database is not None and self._database.is_file():
            try:
                with closing(_open(self._database)) as connection:
                    chosen = connection.execute(
                        "SELECT value FROM preferences WHERE key = ?", (FOLDER_KEY,)
                    ).fetchone()
            except sqlite3.Error:
                pass  # an older database, without preferences
        if chosen:
            return Path(chosen[0])
        return (self._database.parent if self._database else Path()) / "backups"

    def copies(self) -> list[dt.date]:
        """The days that have a copy, oldest first."""
        return sorted(_dated(self.folder))

    def run_if_due(self, today: dt.date) -> None:
        """Save today's copy unless there is one. Failing is recorded, never raised."""
        if self._database is None or not self._database.is_file():
            return
        try:
            if today not in _dated(self.folder):
                self.run(today)
        except BackupError:
            logger.exception("Couldn't back up the database")

    def run(self, today: dt.date, folder: Path | None = None) -> None:
        """Save today's copy, replacing an earlier one from today, and drop the oldest."""
        with self._lock:
            try:
                self._save(folder or self.folder, today)
            except (OSError, sqlite3.Error) as error:
                self.problem = _explain(error)
                raise BackupError(self.problem) from error
            self.problem = None

    def _save(self, folder: Path, today: dt.date) -> None:
        if self._database is None:
            raise FileNotFoundError("There's no database file")
        folder.mkdir(parents=True, exist_ok=True)
        part = folder / f"movie-money-{today.isoformat()}.db.part"
        try:
            with closing(_open(self._database)) as source, closing(sqlite3.connect(part)) as copy:
                source.backup(copy)
                if copy.execute("PRAGMA quick_check").fetchone() != ("ok",):
                    raise sqlite3.DatabaseError("the database is damaged")
            os.replace(part, part.with_suffix(""))
        finally:
            part.unlink(missing_ok=True)
        dated = _dated(folder)
        for day in sorted(dated)[:-KEEP]:
            dated[day].unlink(missing_ok=True)


def suggested_folder() -> Path | None:
    """OneDrive, where Windows has it: a copy there survives losing the computer."""
    root = os.environ.get("OneDrive")
    return Path(root) / "Movie Money backups" if root and Path(root).is_dir() else None


def _open(database: Path) -> sqlite3.Connection:
    return sqlite3.connect(f"{database.resolve().as_uri()}?mode=ro", uri=True)


def _dated(folder: Path) -> dict[dt.date, Path]:
    """Our copies only: anything else in the folder isn't ours to count or remove."""
    found: dict[dt.date, Path] = {}
    try:
        files = list(folder.iterdir())
    except OSError:
        return found
    for file in files:
        if match := _COPY.fullmatch(file.name):
            try:
                found[dt.date.fromisoformat(match[1])] = file
            except ValueError:
                continue
    return found


def _explain(error: Exception) -> str:
    if isinstance(error, PermissionError):
        return "The app isn't allowed to save in that folder."
    if isinstance(error, sqlite3.DatabaseError):
        return "The database couldn't be copied. It may be damaged, so keep your older backups."
    return "That folder can't be used. Check that it exists and that its drive is connected."

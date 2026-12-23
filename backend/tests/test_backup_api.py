"""Automatic copies of the database, and the data as spreadsheet files."""

import csv
import datetime as dt
import io
import sqlite3
import zipfile
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app
from app.services.backup import KEEP, BackupError, Backups
from tests.conftest import TODAY

COPY = f"movie-money-{TODAY.isoformat()}.db"


def _chain(client: TestClient) -> None:
    client.post("/api/v1/chains", json={"name": "Rialto", "standard_ticket_price": 1300})


def _names(database: Path) -> list[str]:
    connection = sqlite3.connect(database)
    try:
        return [row[0] for row in connection.execute("SELECT name FROM chains")]
    finally:
        connection.close()


def _database(path: Path, name: str = "Rialto") -> Path:
    connection = sqlite3.connect(path)
    connection.execute("CREATE TABLE chains (name TEXT)")
    connection.execute("INSERT INTO chains VALUES (?)", (name,))
    connection.commit()
    connection.close()
    return path


def test_backing_up_now_saves_a_readable_copy(client: TestClient, tmp_path: Path) -> None:
    before = client.get("/api/v1/backup").json()
    assert (before["last"], before["copies"]) == (None, 0)
    _chain(client)
    after = client.post("/api/v1/backup").json()
    assert after["last"] == TODAY.isoformat()
    assert after["copies"] == 1
    assert after["problem"] is None
    assert after["folder"] == str(tmp_path / "backups")
    assert _names(tmp_path / "backups" / COPY) == ["Rialto"]


def test_choosing_a_folder_backs_up_there_and_is_remembered(
    client: TestClient, tmp_path: Path
) -> None:
    chosen = tmp_path / "somewhere" / "else"
    saved = client.put("/api/v1/backup", json={"folder": f"  {chosen} "})
    assert saved.status_code == 200
    assert (chosen / COPY).is_file()
    assert client.get("/api/v1/backup").json()["folder"] == str(chosen)


@pytest.mark.parametrize("folder", ["", "backups", "a-file/inside"])
def test_a_folder_that_cannot_be_used_is_refused(
    client: TestClient, tmp_path: Path, folder: str
) -> None:
    (tmp_path / "a-file").write_text("not a folder")
    if "/" in folder:
        folder = str(tmp_path / folder)
    response = client.put("/api/v1/backup", json={"folder": folder})
    assert response.status_code == 422
    assert response.json()["detail"][0]["loc"][-1] == "folder"
    assert client.get("/api/v1/backup").json()["folder"] == str(tmp_path / "backups")


def test_one_copy_a_day_and_only_old_copies_of_ours_are_removed(tmp_path: Path) -> None:
    backups = Backups(_database(tmp_path / "app.db"))
    folder = tmp_path / "backups"
    folder.mkdir()
    (folder / "movie-money-notes.db").write_text("mine")
    (folder / "2020-01-01.db").write_text("mine too")
    first = dt.date(2026, 1, 1)
    for day in range(KEEP + 2):
        backups.run_if_due(first + dt.timedelta(days=day))
    ours = sorted(p.name for p in folder.glob("movie-money-2*.db"))
    assert len(ours) == KEEP
    assert ours[0] == "movie-money-2026-01-03.db"
    assert (folder / "movie-money-notes.db").read_text() == "mine"
    assert (folder / "2020-01-01.db").read_text() == "mine too"

    newest = folder / ours[-1]
    stamp = newest.stat().st_mtime_ns
    backups.run_if_due(first + dt.timedelta(days=KEEP + 1))
    assert newest.stat().st_mtime_ns == stamp


def test_a_damaged_database_never_replaces_a_good_copy(tmp_path: Path) -> None:
    database = _database(tmp_path / "app.db")
    backups = Backups(database)
    backups.run(TODAY)
    database.write_bytes(b"not a database at all" * 100)
    with pytest.raises(BackupError):
        backups.run(TODAY)
    assert _names(tmp_path / "backups" / COPY) == ["Rialto"]
    assert [p.name for p in (tmp_path / "backups").iterdir()] == [COPY]

    backups.run_if_due(TODAY + dt.timedelta(days=1))  # reported, not raised
    assert backups.problem


def _start(database: Path) -> None:
    app = create_app(
        Settings(
            database_url=f"sqlite:///{database.as_posix()}",
            frontend_dist=None,
            tmdb_api_key=None,
            refresh_films_on_startup=False,
        )
    )
    with TestClient(app) as client:
        assert client.get("/api/v1/health").status_code == 200
    app.state.engine.dispose()


def test_starting_saves_the_database_as_it_was_before_updating_it(tmp_path: Path) -> None:
    database = _database(tmp_path / "app.db")
    connection = sqlite3.connect(database)
    connection.execute("DROP TABLE chains")
    connection.execute("CREATE TABLE from_an_older_version (id INTEGER)")
    connection.commit()
    connection.close()
    _start(database)
    copy = tmp_path / "backups" / f"movie-money-{dt.date.today().isoformat()}.db"
    connection = sqlite3.connect(copy)
    tables = [r[0] for r in connection.execute("SELECT name FROM sqlite_master")]
    connection.close()
    assert tables == ["from_an_older_version"]


def test_a_failed_backup_never_stops_the_app(tmp_path: Path) -> None:
    (tmp_path / "backups").write_text("a file is in the way")
    _start(tmp_path / "app.db")  # creates it, so there's something to back up next time
    _start(tmp_path / "app.db")


def test_the_download_has_every_entry_in_dollars(client: TestClient) -> None:
    _chain(client)
    visit = {
        "date": "2026-10-01",
        "chain_id": 1,
        "title": "Amélie, again",
        "my_cost": 650,
        "guest_count": 1,
        "guest_cost": 650,
        "joined_count": 2,
        "payment_source": "bank",
    }
    assert client.post("/api/v1/visits", json=visit).status_code == 201
    card = {"chain_id": 1, "date": "2026-09-01", "price_paid": 4000, "face_value": 5000}
    client.post("/api/v1/gift-cards", json=card)
    plan = {
        "chain_id": 1,
        "amount": 2999,
        "billing_day": 5,
        "start_date": "2026-10-01",
        "payment_source": "gift_card",
    }
    client.post("/api/v1/plans", json=plan)

    response = client.get("/api/v1/export")
    assert response.headers["content-type"] == "application/zip"
    assert f"admit-one-{TODAY.isoformat()}.zip" in response.headers["content-disposition"]
    with zipfile.ZipFile(io.BytesIO(response.content)) as archive:
        names = set(archive.namelist())
        rows = {
            name: list(csv.reader(io.StringIO(archive.read(name).decode("utf-8-sig"))))
            for name in names
        }
    assert names == {"visits.csv", "gift-cards.csv", "subscription-fees.csv", "refunds.csv"}
    assert rows["visits.csv"] == [
        [
            "Date",
            "Film",
            "Chain",
            "My ticket",
            "Guests I paid for",
            "Guest tickets",
            "Guests who paid their own way",
            "Who came",
            "Paid with",
            "Note",
        ],
        ["2026-10-01", "Amélie, again", "Rialto", "6.50", "1", "6.50", "2", "", "Bank", ""],
    ]
    assert rows["gift-cards.csv"][1] == ["2026-09-01", "Rialto", "40.00", "50.00", ""]
    # The fee due this month is there even if no page has asked for it yet.
    assert rows["subscription-fees.csv"][1] == ["2026-10-05", "Rialto", "29.99", "Gift card"]

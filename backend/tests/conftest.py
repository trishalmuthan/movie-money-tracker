import datetime as dt
from collections.abc import Iterator
from pathlib import Path

import httpx2
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.api.deps import get_today
from app.config import Settings
from app.db import models  # noqa: F401  (registers tables on Base.metadata)
from app.db.base import Base
from app.main import create_app
from app.services.tmdb import TmdbClient
from tests.fake_tmdb import FakeTmdb

TODAY = dt.date(2026, 10, 15)


@pytest.fixture
def settings(tmp_path: Path) -> Settings:
    return Settings(
        database_url=f"sqlite:///{(tmp_path / 'test.db').as_posix()}",
        frontend_dist=None,
        migrate_on_startup=False,  # tests build the schema with create_all
        tmdb_api_key=None,  # never the key in your .env: tests make no live calls
        refresh_films_on_startup=False,
        backup_on_startup=False,
    )


@pytest.fixture
def app(settings: Settings) -> Iterator[FastAPI]:
    application = create_app(settings)
    Base.metadata.create_all(application.state.engine)
    application.dependency_overrides[get_today] = lambda: TODAY
    yield application
    application.state.engine.dispose()


@pytest.fixture
def client(app: FastAPI) -> Iterator[TestClient]:
    with TestClient(app) as c:
        yield c


@pytest.fixture
def tmdb(app: FastAPI) -> FakeTmdb:
    """Turn TMDB on, answered by a fake."""
    fake = FakeTmdb()
    app.state.tmdb = TmdbClient("made-up-key", transport=httpx2.MockTransport(fake))
    return fake


@pytest.fixture
def db(app: FastAPI) -> Iterator[Session]:
    with app.state.session_factory() as session:
        yield session

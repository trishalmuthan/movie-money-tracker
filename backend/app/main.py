import datetime as dt
import logging
import threading
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from sqlalchemy.orm import sessionmaker
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.responses import Response
from starlette.staticfiles import StaticFiles
from starlette.types import Scope

from app.api.v1 import api_router
from app.config import Settings, get_settings
from app.db.migrate import upgrade_to_head
from app.db.session import make_engine
from app.services.backup import Backups
from app.services.films import refresh_all
from app.services.showings import Showings
from app.services.tmdb import TmdbClient

logger = logging.getLogger(__name__)


class SPAStaticFiles(StaticFiles):
    """Serve the built frontend; unknown non-API paths fall back to index.html.

    The page names the current build's files, so browsers must check it every time. Files under
    assets/ get a new name whenever they change, so browsers can keep them.
    """

    async def get_response(self, path: str, scope: Scope) -> Response:
        is_asset = Path(path).parts[:1] == ("assets",)
        try:
            response = await super().get_response(path, scope)
        except StarletteHTTPException as exc:
            if exc.status_code != 404 or is_asset or path.startswith("api"):
                raise
            response = await super().get_response("index.html", scope)
        response.headers["Cache-Control"] = (
            "public, max-age=31536000, immutable" if is_asset else "no-cache"
        )
        return response


def _refresh_films(app: FastAPI) -> None:
    """Keep cached TMDB data within its 6-month limit, without holding up the start."""
    try:
        with app.state.session_factory() as session:
            refresh_all(session, app.state.tmdb, app.state.poster_dir, dt.datetime.now())
    except Exception:
        logger.exception("Couldn't refresh the cached films")


def _keep_backing_up(backups: Backups, stop: threading.Event) -> None:
    """The app may stay open for days, so look again every hour."""
    while not stop.wait(3600):
        backups.run_if_due(dt.date.today())


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()
    backups = Backups(settings.database_file)

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        if settings.refresh_films_on_startup:
            threading.Thread(target=_refresh_films, args=(app,), daemon=True).start()
        stop = threading.Event()
        if settings.backup_on_startup:
            threading.Thread(target=_keep_backing_up, args=(backups, stop), daemon=True).start()
        yield
        stop.set()

    app = FastAPI(title="Admit One", lifespan=lifespan)

    if settings.backup_on_startup:
        backups.run_if_due(dt.date.today())  # before migrating, so an update can be undone
    if settings.migrate_on_startup:
        upgrade_to_head(settings.database_url)
    engine = make_engine(settings.database_url)
    app.state.engine = engine
    app.state.session_factory = sessionmaker(engine, expire_on_commit=False)
    app.state.in_theaters = Showings(lambda tmdb, _: tmdb.in_theaters())
    app.state.coming_soon = Showings(lambda tmdb, today: tmdb.coming_soon(today))
    app.state.tmdb = TmdbClient(settings.tmdb_api_key)
    app.state.backups = backups
    app.state.poster_dir = settings.poster_dir

    app.include_router(api_router, prefix="/api/v1")

    dist = settings.frontend_dist
    if dist is not None and (dist / "index.html").is_file():
        app.mount("/", SPAStaticFiles(directory=dist, html=True), name="frontend")
    return app

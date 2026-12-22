from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy.engine import make_url

REPO_ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=REPO_ROOT / ".env", extra="ignore")

    database_url: str = f"sqlite:///{(REPO_ROOT / 'data' / 'app.db').as_posix()}"
    frontend_dist: Path | None = REPO_ROOT / "frontend" / "dist"
    tmdb_api_key: str | None = None
    migrate_on_startup: bool = True
    refresh_films_on_startup: bool = True
    backup_on_startup: bool = True

    @property
    def database_file(self) -> Path | None:
        """The SQLite file, if the database is one."""
        url = make_url(self.database_url)
        if url.get_backend_name() != "sqlite" or url.database in (None, "", ":memory:"):
            return None
        return Path(url.database)

    @property
    def poster_dir(self) -> Path:
        """Downloaded posters live next to the database."""
        database = make_url(self.database_url).database
        folder = Path(database).parent if database else REPO_ROOT / "data"
        return folder / "posters"


@lru_cache
def get_settings() -> Settings:
    return Settings()

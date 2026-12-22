# Movie Money Tracker

A local web app for tracking what going to the theater actually costs: unlimited-subscription fees, discounted gift card loads, the occasional booking fee, and tickets bought for friends. It's money-first, not a film diary: you get monthly spend, effective cost per visit and savings, plus movie posters via TMDB to make it pleasant to look at.

See [`docs/superpowers/specs/`](docs/superpowers/specs/) for the design spec.

## Development

Prerequisites: [uv](https://docs.astral.sh/uv/) and Node 24.

```bash
# API at http://127.0.0.1:8000
cd backend && uv sync && uv run uvicorn app.main:create_app --factory --reload

# UI with hot reload at http://localhost:5173 (second terminal)
cd frontend && npm install && npm run dev
```

For everyday use, run `cd frontend && npm run build` once, then put an icon on the desktop with `.\scripts\create-shortcut.ps1` (Windows). It starts the app if needed and opens <http://127.0.0.1:8000>. Closing its window stops it.

The database is created and migrated automatically when the API starts.

Each day the app runs, it saves a copy of the database to `data/backups`, or the folder chosen in Settings, and keeps the last 30. To go back to one, stop the app and copy it over `data/app.db`.

Tests: `cd backend && uv run pytest` · `cd frontend && npx vitest run`

## Where things are

```text
backend/app/
  domain/      money rules and other pure functions, with no database or network
  services/    work that touches the database, TMDB or files
  api/v1/      one module per group of endpoints
  db/          tables, sessions and migrations at startup
frontend/src/
  api/         one module of hooks per endpoint group; schema.d.ts is generated
  components/  parts used on more than one page
  lib/         plain functions and hooks
  pages/       a folder per area: dashboard, visits, money, settings, log, import, recap
```

After changing the API, run `cd frontend && npm run gen:api` to update the generated types. CI checks this.

Amounts are integer cents everywhere. "Movie" in the API's field names means one theater visit.

## Workflow

Issue → branch `<type>/<issue#>-<slug>` → PR with `Closes #n` → green CI → squash merge. Decisions are recorded in [`docs/adr/`](docs/adr/).

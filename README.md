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

## Workflow

Issue → branch `<type>/<issue#>-<slug>` → PR with `Closes #n` → green CI → squash merge. Decisions are recorded in [`docs/adr/`](docs/adr/).

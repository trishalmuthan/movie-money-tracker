import datetime as dt
from pathlib import Path

from fastapi import APIRouter, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel

from app.api.deps import BackupsDep, SessionDep, TodayDep, field_error
from app.db import models
from app.services.backup import FOLDER_KEY, KEEP, BackupError, Backups, suggested_folder
from app.services.export import export_zip

router = APIRouter(tags=["backup"])


class BackupOut(BaseModel):
    folder: str
    suggested_folder: str | None  # a safer place than this computer, if there is one
    last: dt.date | None
    copies: int
    keeps: int  # older copies than this many are removed
    problem: str | None  # why the latest copy failed, if it did


class BackupFolder(BaseModel):
    folder: str


def _status(backups: Backups) -> BackupOut:
    copies = backups.copies()
    folder, suggestion = backups.folder, suggested_folder()
    return BackupOut(
        folder=str(folder),
        suggested_folder=str(suggestion) if suggestion and suggestion != folder else None,
        last=copies[-1] if copies else None,
        copies=len(copies),
        keeps=KEEP,
        problem=backups.problem,
    )


@router.get("/backup", response_model=BackupOut)
def get_backup(backups: BackupsDep) -> BackupOut:
    return _status(backups)


@router.post("/backup", response_model=BackupOut)
def back_up_now(backups: BackupsDep, today: TodayDep) -> BackupOut:
    try:
        backups.run(today)
    except BackupError as error:
        raise HTTPException(status_code=409, detail=str(error)) from None
    return _status(backups)


@router.put("/backup", response_model=BackupOut)
def choose_folder(
    body: BackupFolder, backups: BackupsDep, session: SessionDep, today: TodayDep
) -> BackupOut:
    """Use this folder from now on, once a first copy has been saved there."""
    typed = body.folder.strip().strip('"')  # Windows' "Copy as path" adds quotes
    folder = Path(typed)
    if not folder.is_absolute():
        raise field_error("folder", r"Enter the full path, like D:\Backups", body.folder)
    before = backups.problem
    try:
        backups.run(today, folder)
    except BackupError as error:
        backups.problem = before  # the folder in use is still as it was
        raise field_error("folder", str(error), body.folder) from None
    session.merge(models.Preference(key=FOLDER_KEY, value=str(folder)))
    session.commit()
    return _status(backups)


@router.get("/export", response_class=Response)
def export(session: SessionDep, today: TodayDep) -> Response:
    return Response(
        export_zip(session, today),
        media_type="application/zip",
        headers={
            "Content-Disposition": f'attachment; filename="movie-money-{today.isoformat()}.zip"'
        },
    )

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from app.api.deps import SessionDep
from app.api.v1.fields import BuddyName
from app.services import buddies

router = APIRouter(prefix="/buddies", tags=["visits"])


class RenameIn(BaseModel):
    name: BuddyName
    new_name: BuddyName


@router.post("/rename", status_code=204)
def rename_buddy(body: RenameIn, session: SessionDep) -> None:
    """Rename someone on every visit. A name someone else has merges the two."""
    if not buddies.rename(session, body.name, body.new_name):
        raise HTTPException(status_code=404, detail=f"No visit names {body.name}")
    session.commit()

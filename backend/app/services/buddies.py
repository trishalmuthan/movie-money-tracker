"""The people who come to the theater with you. They're remembered only while a visit names them."""

from collections.abc import Iterable

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.db import models


def tag(session: Session, visit: models.Visit, names: Iterable[str]) -> None:
    """Say who came, by name. The same name in another case is the same person."""
    known = _by_name(session)
    came: dict[str, models.Buddy] = {}
    for name in names:
        key = name.casefold()
        came.setdefault(key, known.get(key) or models.Buddy(name=name))
    visit.buddies = list(came.values())


def rename(session: Session, name: str, new_name: str) -> bool:
    """Rename someone, or merge them into whoever has that name. False if nobody has the old one."""
    known = _by_name(session)
    buddy, other = known.get(name.casefold()), known.get(new_name.casefold())
    if buddy is None:
        return False
    if other is None or other is buddy:
        buddy.name = new_name
        return True
    for visit in session.scalars(select(models.Visit).where(models.Visit.buddies.contains(buddy))):
        visit.buddies = [b for b in visit.buddies if b not in (buddy, other)] + [other]
    forget_unnamed(session)
    return True


def forget_unnamed(session: Session) -> None:
    """Drop anyone no visit names any more."""
    session.flush()
    named = select(models.visit_buddies.c.buddy_id)
    session.execute(delete(models.Buddy).where(models.Buddy.id.not_in(named)))


def _by_name(session: Session) -> dict[str, models.Buddy]:
    return {buddy.name.casefold(): buddy for buddy in session.scalars(select(models.Buddy))}

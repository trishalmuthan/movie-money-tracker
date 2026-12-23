"""Everything you've logged, as spreadsheet files in one zip."""

import csv
import datetime as dt
import io
import zipfile
from collections.abc import Iterable, Sequence

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import models
from app.domain.money import Cents
from app.services.fees import charges_with_chains, ensure_fee_charges

SOURCES = {"free": "Free", "gift_card": "Gift card", "bank": "Bank"}


def export_zip(session: Session, today: dt.date) -> bytes:
    ensure_fee_charges(session, today)
    session.commit()
    chains = {chain.id: chain.name for chain in session.scalars(select(models.Chain))}
    files = {
        "visits.csv": _csv(
            (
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
            ),
            (
                (
                    v.date,
                    v.title,
                    chains[v.chain_id],
                    _dollars(v.my_cost),
                    v.guest_count,
                    _dollars(v.guest_cost),
                    v.joined_count,
                    ", ".join(buddy.name for buddy in v.buddies),
                    SOURCES[v.payment_source],
                    v.note,
                )
                for v in session.scalars(
                    select(models.Visit).order_by(models.Visit.date, models.Visit.id)
                )
            ),
        ),
        "gift-cards.csv": _csv(
            ("Date", "Chain", "You paid", "Card value", "Note"),
            (
                (g.date, chains[g.chain_id], _dollars(g.price_paid), _dollars(g.face_value), g.note)
                for g in session.scalars(
                    select(models.GiftCardLoad).order_by(models.GiftCardLoad.date)
                )
            ),
        ),
        "subscription-fees.csv": _csv(
            ("Date", "Chain", "Amount", "Paid with"),
            (
                (f.date, chains[chain_id], _dollars(f.amount), SOURCES[f.payment_source])
                for f, chain_id in charges_with_chains(session)
            ),
        ),
        "refunds.csv": _csv(
            ("Date", "Chain", "Amount", "Refunded to", "Note"),
            (
                (
                    c.date,
                    chains[c.chain_id] if c.chain_id is not None else None,
                    _dollars(c.amount),
                    SOURCES[c.destination],
                    c.note,
                )
                for c in session.scalars(select(models.Credit).order_by(models.Credit.date))
            ),
        ),
    }
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as archive:
        for name, content in files.items():
            archive.writestr(name, content)
    return buffer.getvalue()


def _csv(header: Sequence[str], rows: Iterable[Sequence[object]]) -> bytes:
    text = io.StringIO(newline="")
    writer = csv.writer(text)
    writer.writerow(header)
    writer.writerows(rows)
    return text.getvalue().encode("utf-8-sig")  # the mark tells Excel it's UTF-8


def _dollars(cents: Cents) -> str:
    return f"{cents // 100}.{cents % 100:02d}"

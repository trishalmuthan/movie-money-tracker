"""Ledger tables (spec §3). Money columns are integer cents."""

import datetime as dt
from enum import StrEnum
from typing import Any

from sqlalchemy import (
    JSON,
    CheckConstraint,
    Column,
    Date,
    DateTime,
    Enum,
    ForeignKey,
    String,
    Table,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base
from app.domain.types import CreditDestination, PaymentSource

__all__ = [
    "Buddy",
    "Budget",
    "Chain",
    "Credit",
    "CreditDestination",
    "FeeCharge",
    "Film",
    "GiftCardLoad",
    "Import",
    "ImportFile",
    "PaymentSource",
    "Preference",
    "SubscriptionPlan",
    "Visit",
    "WantedFilm",
    "visit_buddies",
]


def _enum[E: StrEnum](enum_cls: type[E]) -> Enum:
    """Store a StrEnum as its string value, guarded by a named CHECK constraint."""
    return Enum(
        enum_cls,
        name=enum_cls.__name__.lower(),
        native_enum=False,
        create_constraint=True,
        length=20,
        values_callable=lambda members: [member.value for member in members],
    )


class Chain(Base):
    __tablename__ = "chains"
    __table_args__ = (CheckConstraint("standard_ticket_price >= 0", name="price_nonneg"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(80), unique=True)
    standard_ticket_price: Mapped[int]


class GiftCardLoad(Base):
    __tablename__ = "gift_card_loads"
    __table_args__ = (
        CheckConstraint("price_paid > 0", name="price_positive"),
        CheckConstraint("face_value >= price_paid", name="face_covers_price"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    chain_id: Mapped[int] = mapped_column(ForeignKey("chains.id", ondelete="RESTRICT"), index=True)
    date: Mapped[dt.date] = mapped_column(Date)
    price_paid: Mapped[int]
    face_value: Mapped[int]
    note: Mapped[str | None] = mapped_column(String(200))


class Film(Base):
    """A film as TMDB describes it. TMDB's terms let us keep these details for 6 months at most.

    When they can't be refreshed in time they're blanked, and only `tmdb_id` stays, so a visit
    you matched is still matched once TMDB is reachable again.
    """

    __tablename__ = "films"

    id: Mapped[int] = mapped_column(primary_key=True)
    tmdb_id: Mapped[int] = mapped_column(unique=True)
    title: Mapped[str | None] = mapped_column(String(500))  # None once expired
    release_date: Mapped[dt.date | None] = mapped_column(Date)
    poster_path: Mapped[str | None] = mapped_column(String(200))
    fetched_at: Mapped[dt.datetime] = mapped_column(DateTime)
    runtime: Mapped[int | None]  # minutes; None when TMDB doesn't know
    genres: Mapped[list[str] | None] = mapped_column(JSON(none_as_null=True))
    people: Mapped[list[dict[str, Any]] | None] = mapped_column(JSON(none_as_null=True))
    # Search results have none of these three, so they're fetched, and age, on their own.
    details_at: Mapped[dt.datetime | None] = mapped_column(DateTime)


class WantedFilm(Base):
    """A film you want to see in a theater. It stays here once seen, but is no longer listed."""

    __tablename__ = "wanted_films"

    film_id: Mapped[int] = mapped_column(
        ForeignKey("films.id", ondelete="CASCADE"), primary_key=True
    )

    film: Mapped[Film] = relationship(lazy="joined")


visit_buddies = Table(
    "visit_buddies",
    Base.metadata,
    Column("visit_id", ForeignKey("visits.id", ondelete="CASCADE"), primary_key=True),
    Column("buddy_id", ForeignKey("buddies.id", ondelete="CASCADE"), primary_key=True, index=True),
)


class Buddy(Base):
    """Someone who comes to the theater with you."""

    __tablename__ = "buddies"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(60), unique=True)


class Visit(Base):
    __tablename__ = "visits"
    __table_args__ = (
        CheckConstraint("my_cost >= 0", name="my_cost_nonneg"),
        CheckConstraint("guest_count >= 0", name="guest_count_nonneg"),
        CheckConstraint("guest_cost >= 0", name="guest_cost_nonneg"),
        CheckConstraint("joined_count >= 0", name="joined_count_nonneg"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    date: Mapped[dt.date] = mapped_column(Date, index=True)
    chain_id: Mapped[int] = mapped_column(ForeignKey("chains.id", ondelete="RESTRICT"), index=True)
    title: Mapped[str] = mapped_column(String(200))
    my_cost: Mapped[int]
    guest_count: Mapped[int]
    guest_cost: Mapped[int]
    joined_count: Mapped[int] = mapped_column(default=0)  # came along and paid their own way
    payment_source: Mapped[PaymentSource] = mapped_column(_enum(PaymentSource))
    note: Mapped[str | None] = mapped_column(String(200))
    film_id: Mapped[int | None] = mapped_column(
        ForeignKey("films.id", ondelete="SET NULL"), index=True
    )
    film_skipped: Mapped[bool] = mapped_column(default=False)  # you said it isn't on TMDB

    film: Mapped[Film | None] = relationship(lazy="joined")
    # Who came, by name if you said. The counts above are what the figures use.
    buddies: Mapped[list[Buddy]] = relationship(
        secondary=visit_buddies, lazy="selectin", order_by=Buddy.name
    )


class Credit(Base):
    __tablename__ = "credits"
    __table_args__ = (CheckConstraint("amount > 0", name="amount_positive"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    date: Mapped[dt.date] = mapped_column(Date)
    chain_id: Mapped[int | None] = mapped_column(
        ForeignKey("chains.id", ondelete="RESTRICT"), index=True
    )
    amount: Mapped[int]
    destination: Mapped[CreditDestination] = mapped_column(_enum(CreditDestination))
    note: Mapped[str | None] = mapped_column(String(200))


class SubscriptionPlan(Base):
    """One price period of a subscription. A price change ends one period and starts the next."""

    __tablename__ = "subscription_plans"
    __table_args__ = (
        CheckConstraint("amount > 0", name="amount_positive"),
        CheckConstraint("billing_day BETWEEN 1 AND 28", name="billing_day_in_every_month"),
        CheckConstraint("end_date IS NULL OR end_date >= start_date", name="ends_after_start"),
        CheckConstraint("payment_source != 'free'", name="never_free"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    chain_id: Mapped[int] = mapped_column(ForeignKey("chains.id", ondelete="RESTRICT"), index=True)
    amount: Mapped[int]
    billing_day: Mapped[int]
    start_date: Mapped[dt.date] = mapped_column(Date)
    end_date: Mapped[dt.date | None] = mapped_column(Date)
    payment_source: Mapped[PaymentSource] = mapped_column(_enum(PaymentSource))


class FeeCharge(Base):
    """One month's fee. Generated from its plan unless `is_overridden` (then never touched)."""

    __tablename__ = "fee_charges"
    __table_args__ = (
        UniqueConstraint("plan_id", "month", name="uq_fee_charges_plan_month"),
        CheckConstraint("amount >= 0", name="amount_nonneg"),  # 0 = a skipped month
        CheckConstraint("payment_source != 'free'", name="never_free"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    plan_id: Mapped[int] = mapped_column(
        ForeignKey("subscription_plans.id", ondelete="CASCADE"), index=True
    )
    month: Mapped[str] = mapped_column(String(7))  # "YYYY-MM"
    date: Mapped[dt.date] = mapped_column(Date, index=True)
    amount: Mapped[int]
    payment_source: Mapped[PaymentSource] = mapped_column(_enum(PaymentSource))
    is_overridden: Mapped[bool] = mapped_column(default=False)
    from_sheet: Mapped[bool] = mapped_column(default=False)  # overridden by the import, not by you


class Import(Base):
    """The one-time sheet import (spec §5.8). Its presence means the import can't run again."""

    __tablename__ = "imports"

    id: Mapped[int] = mapped_column(primary_key=True)
    committed_at: Mapped[dt.datetime] = mapped_column(DateTime)
    cutoff: Mapped[dt.date] = mapped_column(Date)  # rows on or after it were left to the app


class ImportFile(Base):
    """One uploaded tab: its totals as the sheet shows them, and what was actually imported."""

    __tablename__ = "import_files"

    id: Mapped[int] = mapped_column(primary_key=True)
    import_id: Mapped[int] = mapped_column(ForeignKey("imports.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(200))
    rows: Mapped[int]
    legacy_total: Mapped[int]
    ticket_total: Mapped[int]
    imported_total: Mapped[int]
    imported_tickets: Mapped[int]


class Preference(Base):
    """A choice about the app itself, like where backups go."""

    __tablename__ = "preferences"

    key: Mapped[str] = mapped_column(String(40), primary_key=True)
    value: Mapped[str] = mapped_column(String(1000))


class Budget(Base):
    """The most you want to spend in a year, counted the same way as the dashboard's Spent."""

    __tablename__ = "budgets"
    __table_args__ = (CheckConstraint("amount > 0", name="amount_positive"),)

    year: Mapped[int] = mapped_column(primary_key=True, autoincrement=False)
    amount: Mapped[int]


NEWEST_FIRST = (Visit.date.desc(), Visit.id.desc())  # the order visits are listed in

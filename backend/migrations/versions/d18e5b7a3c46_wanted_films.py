"""films you want to see

Revision ID: d18e5b7a3c46
Revises: c7f20b91d6ae
Create Date: 2026-12-23 18:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "d18e5b7a3c46"
down_revision: str | Sequence[str] | None = "c7f20b91d6ae"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Upgrade schema."""
    op.create_table(
        "wanted_films",
        sa.Column("film_id", sa.Integer(), nullable=False),
        sa.ForeignKeyConstraint(
            ["film_id"],
            ["films.id"],
            name=op.f("fk_wanted_films_film_id_films"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("film_id", name=op.f("pk_wanted_films")),
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_table("wanted_films")

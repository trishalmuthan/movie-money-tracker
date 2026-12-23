"""who came with you

Revision ID: e92c4f6d1b70
Revises: d18e5b7a3c46
Create Date: 2026-12-23 19:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "e92c4f6d1b70"
down_revision: str | Sequence[str] | None = "d18e5b7a3c46"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Upgrade schema."""
    op.create_table(
        "buddies",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(length=60), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_buddies")),
        sa.UniqueConstraint("name", name=op.f("uq_buddies_name")),
    )
    op.create_table(
        "visit_buddies",
        sa.Column("visit_id", sa.Integer(), nullable=False),
        sa.Column("buddy_id", sa.Integer(), nullable=False),
        sa.ForeignKeyConstraint(
            ["buddy_id"],
            ["buddies.id"],
            name=op.f("fk_visit_buddies_buddy_id_buddies"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["visit_id"],
            ["visits.id"],
            name=op.f("fk_visit_buddies_visit_id_visits"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("visit_id", "buddy_id", name=op.f("pk_visit_buddies")),
    )
    op.create_index(op.f("ix_visit_buddies_buddy_id"), "visit_buddies", ["buddy_id"])


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_index(op.f("ix_visit_buddies_buddy_id"), table_name="visit_buddies")
    op.drop_table("visit_buddies")
    op.drop_table("buddies")

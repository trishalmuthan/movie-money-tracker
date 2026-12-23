"""visit companions who paid their own way

Revision ID: a4c1e07d52b9
Revises: 38c8e616a621
Create Date: 2026-12-23 14:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "a4c1e07d52b9"
down_revision: str | Sequence[str] | None = "38c8e616a621"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Upgrade schema."""
    with op.batch_alter_table("visits", schema=None) as batch_op:
        batch_op.add_column(
            sa.Column("joined_count", sa.Integer(), nullable=False, server_default="0")
        )
        batch_op.create_check_constraint(
            batch_op.f("ck_visits_joined_count_nonneg"), "joined_count >= 0"
        )


def downgrade() -> None:
    """Downgrade schema."""
    with op.batch_alter_table("visits", schema=None) as batch_op:
        batch_op.drop_constraint(batch_op.f("ck_visits_joined_count_nonneg"), type_="check")
        batch_op.drop_column("joined_count")

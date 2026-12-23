"""film characters

Revision ID: c7f20b91d6ae
Revises: a4c1e07d52b9
Create Date: 2026-12-23 15:00:00.000000

"""

from collections.abc import Sequence

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "c7f20b91d6ae"
down_revision: str | Sequence[str] | None = "a4c1e07d52b9"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """No new columns: casts now say who plays whom, so have films' details fetched again."""
    op.execute("UPDATE films SET details_at = NULL")


def downgrade() -> None:
    """Older versions don't know what a character is."""
    op.execute("UPDATE films SET people = NULL, details_at = NULL")

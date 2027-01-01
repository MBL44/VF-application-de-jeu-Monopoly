from typing import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "wallet_0001"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = ("wallet",)
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "wallet_payment_cards",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("owner_id", sa.String(length=128), nullable=False),
        sa.Column("label", sa.String(length=80), nullable=False),
        sa.Column("brand", sa.String(length=40), nullable=False),
        sa.Column("last4", sa.String(length=4), nullable=False),
        sa.Column("expires_month", sa.Integer(), nullable=False),
        sa.Column("expires_year", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_wallet_payment_cards_owner_id", "wallet_payment_cards", ["owner_id"])
    op.create_table(
        "wallet_loyalty_cards",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("owner_id", sa.String(length=128), nullable=False),
        sa.Column("issuer", sa.String(length=80), nullable=False),
        sa.Column("label", sa.String(length=80), nullable=False),
        sa.Column("code_last4", sa.String(length=4), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_wallet_loyalty_cards_owner_id", "wallet_loyalty_cards", ["owner_id"])
    op.create_table(
        "wallet_payments",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("owner_id", sa.String(length=128), nullable=False),
        sa.Column("payment_card_id", sa.UUID(), nullable=False),
        sa.Column("amount_cents", sa.Integer(), nullable=False),
        sa.Column("currency", sa.String(length=3), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("idempotency_key", sa.String(length=100), nullable=False),
        sa.Column("failure_reason", sa.String(length=120), nullable=True),
        sa.Column("confirmation_token", sa.String(length=128), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("owner_id", "idempotency_key", name="uq_wallet_payment_owner_idempotency"),
    )
    op.create_index("ix_wallet_payments_owner_id", "wallet_payments", ["owner_id"])
    op.create_index("ix_wallet_payments_payment_card_id", "wallet_payments", ["payment_card_id"])


def downgrade() -> None:
    op.drop_index("ix_wallet_payments_payment_card_id", table_name="wallet_payments")
    op.drop_index("ix_wallet_payments_owner_id", table_name="wallet_payments")
    op.drop_table("wallet_payments")
    op.drop_index("ix_wallet_loyalty_cards_owner_id", table_name="wallet_loyalty_cards")
    op.drop_table("wallet_loyalty_cards")
    op.drop_index("ix_wallet_payment_cards_owner_id", table_name="wallet_payment_cards")
    op.drop_table("wallet_payment_cards")

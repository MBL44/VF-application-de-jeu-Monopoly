from datetime import datetime, timezone
from uuid import UUID, uuid4

from sqlalchemy import UniqueConstraint
from sqlmodel import Field, SQLModel


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class PaymentCard(SQLModel, table=True):
    __tablename__ = "wallet_payment_cards"

    id: UUID = Field(default_factory=uuid4, primary_key=True)
    owner_id: str = Field(index=True, max_length=128)
    label: str = Field(max_length=80)
    brand: str = Field(max_length=40)
    last4: str = Field(max_length=4)
    expires_month: int
    expires_year: int
    created_at: datetime = Field(default_factory=utc_now)


class LoyaltyCard(SQLModel, table=True):
    __tablename__ = "wallet_loyalty_cards"

    id: UUID = Field(default_factory=uuid4, primary_key=True)
    owner_id: str = Field(index=True, max_length=128)
    issuer: str = Field(max_length=80)
    label: str = Field(max_length=80)
    code_last4: str = Field(max_length=4)
    created_at: datetime = Field(default_factory=utc_now)


class Payment(SQLModel, table=True):
    __tablename__ = "wallet_payments"
    __table_args__ = (
        UniqueConstraint("owner_id", "idempotency_key", name="uq_wallet_payment_owner_idempotency"),
    )

    id: UUID = Field(default_factory=uuid4, primary_key=True)
    owner_id: str = Field(index=True, max_length=128)
    payment_card_id: UUID = Field(index=True)
    amount_cents: int
    currency: str = Field(max_length=3)
    status: str = Field(default="pending", max_length=20)
    idempotency_key: str = Field(max_length=100)
    failure_reason: str | None = Field(default=None, max_length=120)
    confirmation_token: str | None = Field(default=None, max_length=128)
    created_at: datetime = Field(default_factory=utc_now)
    updated_at: datetime = Field(default_factory=utc_now)

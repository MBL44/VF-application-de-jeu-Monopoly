from uuid import UUID

from sqlalchemy import column, desc
from db.engine import get_session_maker
from db.models.wallet import LoyaltyCard, Payment, PaymentCard, utc_now
from sqlmodel import select


async def list_payment_cards(owner_id: str) -> list[PaymentCard]:
    async with get_session_maker()() as session:
        result = await session.execute(
            select(PaymentCard).where(PaymentCard.owner_id == owner_id).order_by(column("created_at"))
        )
        return list(result.scalars().all())


async def add_payment_card(card: PaymentCard) -> PaymentCard:
    async with get_session_maker()() as session:
        session.add(card)
        await session.commit()
        await session.refresh(card)
        return card


async def get_payment_card(owner_id: str, card_id: UUID) -> PaymentCard | None:
    async with get_session_maker()() as session:
        result = await session.execute(
            select(PaymentCard).where(PaymentCard.owner_id == owner_id, PaymentCard.id == card_id)
        )
        return result.scalar_one_or_none()


async def list_loyalty_cards(owner_id: str) -> list[LoyaltyCard]:
    async with get_session_maker()() as session:
        result = await session.execute(
            select(LoyaltyCard).where(LoyaltyCard.owner_id == owner_id).order_by(column("created_at"))
        )
        return list(result.scalars().all())


async def add_loyalty_card(card: LoyaltyCard) -> LoyaltyCard:
    async with get_session_maker()() as session:
        session.add(card)
        await session.commit()
        await session.refresh(card)
        return card


async def get_payment(owner_id: str, payment_id: UUID) -> Payment | None:
    async with get_session_maker()() as session:
        result = await session.execute(
            select(Payment).where(Payment.owner_id == owner_id, Payment.id == payment_id)
        )
        return result.scalar_one_or_none()


async def list_payments(owner_id: str, limit: int) -> list[Payment]:
    async with get_session_maker()() as session:
        result = await session.execute(
            select(Payment)
            .where(Payment.owner_id == owner_id)
            .order_by(desc(column("created_at")))
            .limit(limit)
        )
        return list(result.scalars().all())


async def get_payment_by_idempotency(owner_id: str, idempotency_key: str) -> Payment | None:
    async with get_session_maker()() as session:
        result = await session.execute(
            select(Payment).where(
                Payment.owner_id == owner_id,
                Payment.idempotency_key == idempotency_key,
            )
        )
        return result.scalar_one_or_none()


async def add_payment(payment: Payment) -> Payment:
    async with get_session_maker()() as session:
        session.add(payment)
        await session.commit()
        await session.refresh(payment)
        return payment


async def set_payment_result(
    owner_id: str,
    payment_id: UUID,
    status: str,
    failure_reason: str | None,
    confirmation_token: str | None,
) -> Payment | None:
    async with get_session_maker()() as session:
        result = await session.execute(
            select(Payment).where(Payment.owner_id == owner_id, Payment.id == payment_id)
        )
        payment = result.scalar_one_or_none()
        if payment is None:
            return None
        payment.status = status
        payment.failure_reason = failure_reason
        payment.confirmation_token = confirmation_token
        payment.updated_at = utc_now()
        session.add(payment)
        await session.commit()
        await session.refresh(payment)
        return payment

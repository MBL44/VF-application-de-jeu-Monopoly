import hashlib
import hmac
import secrets
from datetime import datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query, Request
from pydantic import BaseModel, ConfigDict, Field
from db.accessors import wallet as store
from db.models.wallet import LoyaltyCard, Payment, PaymentCard
from env.wallet import env as wallet_env
from mistralai_capabilities.workflows.client import start_workflow
from worker.workflows.simulate_payment import SimulatePaymentInput, SimulatePaymentWorkflow

router = APIRouter()


class PaymentCardCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    label: str = Field(min_length=1, max_length=80)
    brand: str = Field(min_length=1, max_length=40)
    last4: str = Field(pattern=r"^\d{4}$")
    expires_month: int = Field(ge=1, le=12)
    expires_year: int = Field(ge=2000, le=2100)


class PaymentCardOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    label: str
    brand: str
    last4: str
    expires_month: int
    expires_year: int
    created_at: datetime


class LoyaltyCardCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    issuer: str = Field(min_length=1, max_length=80)
    label: str = Field(min_length=1, max_length=80)
    code_last4: str = Field(pattern=r"^[A-Za-z0-9]{4}$")


class LoyaltyCardOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    issuer: str
    label: str
    code_last4: str
    created_at: datetime


class PaymentCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    payment_card_id: UUID
    amount_cents: int = Field(gt=0, le=100_000_000)
    currency: str = Field(pattern=r"^[A-Za-z]{3}$")
    idempotency_key: str = Field(min_length=8, max_length=100)


class PaymentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    payment_card_id: UUID
    amount_cents: int
    currency: str
    status: str
    failure_reason: str | None
    confirmation_token: str | None
    created_at: datetime
    updated_at: datetime


def _confirmation_token(payment: Payment, status: str) -> str:
    payload = f"{payment.id}|{payment.owner_id}|{payment.amount_cents}|{payment.currency}|{status}".encode()
    if wallet_env.wallet_simulation_secret:
        return hmac.new(wallet_env.wallet_simulation_secret.encode(), payload, hashlib.sha256).hexdigest()
    return secrets.token_urlsafe(32)


def _result_dict(result: object) -> dict:
    if isinstance(result, BaseModel):
        return result.model_dump(mode="json")
    if isinstance(result, dict):
        return result
    raise ValueError("invalid workflow result")


@router.get("/payment-cards")
async def list_payment_cards(request: Request) -> list[PaymentCardOut]:
    cards = await store.list_payment_cards(request.state.owner_id)
    return [PaymentCardOut.model_validate(card) for card in cards]


@router.post("/payment-cards", status_code=201)
async def create_payment_card(data: PaymentCardCreate, request: Request) -> PaymentCardOut:
    card = PaymentCard(owner_id=request.state.owner_id, **data.model_dump())
    return PaymentCardOut.model_validate(await store.add_payment_card(card))


@router.get("/loyalty-cards")
async def list_loyalty_cards(request: Request) -> list[LoyaltyCardOut]:
    cards = await store.list_loyalty_cards(request.state.owner_id)
    return [LoyaltyCardOut.model_validate(card) for card in cards]


@router.post("/loyalty-cards", status_code=201)
async def create_loyalty_card(data: LoyaltyCardCreate, request: Request) -> LoyaltyCardOut:
    values = data.model_dump()
    values["code_last4"] = values["code_last4"].upper()
    card = LoyaltyCard(owner_id=request.state.owner_id, **values)
    return LoyaltyCardOut.model_validate(await store.add_loyalty_card(card))


@router.post("/payments", status_code=202)
async def create_payment(data: PaymentCreate, request: Request) -> PaymentOut:
    owner_id = request.state.owner_id
    existing = await store.get_payment_by_idempotency(owner_id, data.idempotency_key)
    if existing is not None:
        if (
            existing.payment_card_id != data.payment_card_id
            or existing.amount_cents != data.amount_cents
            or existing.currency != data.currency.upper()
        ):
            raise HTTPException(
                status_code=409,
                detail="Idempotency key already used for a different payment",
            )
        return PaymentOut.model_validate(existing)
    card = await store.get_payment_card(owner_id, data.payment_card_id)
    if card is None:
        raise HTTPException(status_code=404, detail="Payment card not found")
    payment = Payment(
        owner_id=owner_id,
        payment_card_id=card.id,
        amount_cents=data.amount_cents,
        currency=data.currency.upper(),
        idempotency_key=data.idempotency_key,
    )
    payment = await store.add_payment(payment)
    try:
        run = await start_workflow(
            SimulatePaymentWorkflow,
            SimulatePaymentInput(
                payment_id=str(payment.id),
                amount_cents=payment.amount_cents,
                card_last4=card.last4,
            ),
            wait_for_result=True,
            timeout_seconds=15,
            execution_id=str(payment.id),
        )
        result = _result_dict(run.result)
        status = result.get("status")
        if status not in {"succeeded", "failed"}:
            raise ValueError("invalid payment status")
        failure_reason = result.get("failure_reason")
    except Exception:
        payment = await store.set_payment_result(owner_id, payment.id, "failed", "simulation_unavailable", None)
        if payment is None:
            raise HTTPException(status_code=404, detail="Payment not found")
        return PaymentOut.model_validate(payment)
    confirmation = _confirmation_token(payment, status) if status == "succeeded" else None
    payment = await store.set_payment_result(owner_id, payment.id, status, failure_reason, confirmation)
    if payment is None:
        raise HTTPException(status_code=404, detail="Payment not found")
    return PaymentOut.model_validate(payment)


@router.get("/payments")
async def list_payments(
    request: Request,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
) -> list[PaymentOut]:
    payments = await store.list_payments(request.state.owner_id, limit)
    return [PaymentOut.model_validate(payment) for payment in payments]


@router.get("/payments/{payment_id}")
async def get_payment(payment_id: UUID, request: Request) -> PaymentOut:
    payment = await store.get_payment(request.state.owner_id, payment_id)
    if payment is None:
        raise HTTPException(status_code=404, detail="Payment not found")
    return PaymentOut.model_validate(payment)

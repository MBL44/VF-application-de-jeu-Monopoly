from types import SimpleNamespace
from uuid import uuid4

import pytest
from api.routers.api.v1 import authenticate_caller
from api.routers.api.v1 import wallet as wallet_routes
from db.accessors import wallet as store
from db.models.wallet import Payment, PaymentCard
from fastapi import FastAPI, Request
from fastapi.testclient import TestClient

from conftest import build_app


def make_card(owner_id: str = "user-1", last4: str = "1234") -> PaymentCard:
    return PaymentCard(
        id=uuid4(),
        owner_id=owner_id,
        label="Carte de test",
        brand="Visa",
        last4=last4,
        expires_month=12,
        expires_year=2030,
    )


def make_payment(card: PaymentCard) -> Payment:
    return Payment(
        id=uuid4(),
        owner_id=card.owner_id,
        payment_card_id=card.id,
        amount_cents=1000,
        currency="EUR",
        idempotency_key="test-key-1234",
    )


@pytest.fixture
def app() -> FastAPI:
    app = build_app()

    async def fake_auth(request: Request) -> None:
        request.state.owner_id = "user-1"

    app.dependency_overrides[authenticate_caller] = fake_auth
    return app


@pytest.fixture
def client(app: FastAPI) -> TestClient:
    return TestClient(app)


def test_list_payment_cards(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    card = make_card()

    async def fake_list(owner_id: str) -> list[PaymentCard]:
        assert owner_id == "user-1"
        return [card]

    monkeypatch.setattr(store, "list_payment_cards", fake_list)
    response = client.get("/api/v1/wallet/payment-cards")
    assert response.status_code == 200
    assert response.json()[0]["last4"] == "1234"


def test_list_payments(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    payment = make_payment(make_card())

    async def fake_list(owner_id: str, limit: int) -> list[Payment]:
        assert owner_id == "user-1"
        assert limit == 10
        return [payment]

    monkeypatch.setattr(store, "list_payments", fake_list)
    response = client.get("/api/v1/wallet/payments?limit=10")
    assert response.status_code == 200
    assert response.json()[0]["id"] == str(payment.id)


def test_create_payment_card(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    card = make_card()

    async def fake_add(value: PaymentCard) -> PaymentCard:
        assert value.owner_id == "user-1"
        return card

    monkeypatch.setattr(store, "add_payment_card", fake_add)
    response = client.post(
        "/api/v1/wallet/payment-cards",
        json={
            "label": "Carte de test",
            "brand": "Visa",
            "last4": "1234",
            "expires_month": 12,
            "expires_year": 2030,
        },
    )
    assert response.status_code == 201
    assert response.json()["id"] == str(card.id)


def test_create_payment_card_rejects_real_pan(client: TestClient) -> None:
    response = client.post(
        "/api/v1/wallet/payment-cards",
        json={
            "label": "Carte réelle",
            "brand": "Visa",
            "last4": "1234",
            "expires_month": 12,
            "expires_year": 2030,
            "pan": "4111111111111111",
            "cvc": "123",
        },
    )
    assert response.status_code == 422


def test_create_loyalty_card_normalizes_code(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    async def fake_add(value) -> object:
        return value

    monkeypatch.setattr(store, "add_loyalty_card", fake_add)
    response = client.post(
        "/api/v1/wallet/loyalty-cards",
        json={"issuer": "CITADELLE", "label": "Fidélité", "code_last4": "a1b2"},
    )
    assert response.status_code == 201
    assert response.json()["code_last4"] == "A1B2"


def test_payment_idempotency_returns_existing(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    card = make_card()
    payment = make_payment(card)
    payment.status = "succeeded"

    async def fake_existing(owner_id: str, key: str) -> Payment:
        return payment

    async def fail_start(*args, **kwargs) -> None:
        raise AssertionError("workflow must not restart")

    monkeypatch.setattr(store, "get_payment_by_idempotency", fake_existing)
    monkeypatch.setattr(wallet_routes, "start_workflow", fail_start)
    response = client.post(
        "/api/v1/wallet/payments",
        json={
            "payment_card_id": str(card.id),
            "amount_cents": 1000,
            "currency": "EUR",
            "idempotency_key": "test-key-1234",
        },
    )
    assert response.status_code == 202
    assert response.json()["status"] == "succeeded"


def test_payment_idempotency_rejects_different_payload(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    card = make_card()
    payment = make_payment(card)

    async def fake_existing(owner_id: str, key: str) -> Payment:
        return payment

    monkeypatch.setattr(store, "get_payment_by_idempotency", fake_existing)
    response = client.post(
        "/api/v1/wallet/payments",
        json={
            "payment_card_id": str(card.id),
            "amount_cents": 2000,
            "currency": "EUR",
            "idempotency_key": "test-key-1234",
        },
    )
    assert response.status_code == 409


def test_payment_success(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    card = make_card()
    payment = make_payment(card)

    async def no_existing(owner_id: str, key: str) -> None:
        return None

    async def fake_card(owner_id: str, card_id) -> PaymentCard:
        return card

    async def fake_add(value: Payment) -> Payment:
        return value

    async def fake_start(*args, **kwargs) -> SimpleNamespace:
        return SimpleNamespace(result={"status": "succeeded"})

    async def fake_result(owner_id, payment_id, status, failure_reason, confirmation_token) -> Payment:
        payment.status = status
        payment.failure_reason = failure_reason
        payment.confirmation_token = confirmation_token
        return payment

    monkeypatch.setattr(store, "get_payment_by_idempotency", no_existing)
    monkeypatch.setattr(store, "get_payment_card", fake_card)
    monkeypatch.setattr(store, "add_payment", fake_add)
    monkeypatch.setattr(wallet_routes, "start_workflow", fake_start)
    monkeypatch.setattr(store, "set_payment_result", fake_result)
    response = client.post(
        "/api/v1/wallet/payments",
        json={
            "payment_card_id": str(card.id),
            "amount_cents": 1000,
            "currency": "eur",
            "idempotency_key": "test-key-1234",
        },
    )
    assert response.status_code == 202
    assert response.json()["status"] == "succeeded"
    assert response.json()["currency"] == "EUR"
    assert response.json()["confirmation_token"]


def test_payment_decline(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    card = make_card(last4="0000")
    payment = make_payment(card)

    async def no_existing(owner_id: str, key: str) -> None:
        return None

    async def fake_card(owner_id: str, card_id) -> PaymentCard:
        return card

    async def fake_add(value: Payment) -> Payment:
        return value

    async def fake_start(*args, **kwargs) -> SimpleNamespace:
        return SimpleNamespace(result={"status": "failed", "failure_reason": "simulated_decline"})

    async def fake_result(owner_id, payment_id, status, failure_reason, confirmation_token) -> Payment:
        payment.status = status
        payment.failure_reason = failure_reason
        payment.confirmation_token = confirmation_token
        return payment

    monkeypatch.setattr(store, "get_payment_by_idempotency", no_existing)
    monkeypatch.setattr(store, "get_payment_card", fake_card)
    monkeypatch.setattr(store, "add_payment", fake_add)
    monkeypatch.setattr(wallet_routes, "start_workflow", fake_start)
    monkeypatch.setattr(store, "set_payment_result", fake_result)
    response = client.post(
        "/api/v1/wallet/payments",
        json={
            "payment_card_id": str(card.id),
            "amount_cents": 1000,
            "currency": "EUR",
            "idempotency_key": "test-key-1234",
        },
    )
    assert response.status_code == 202
    assert response.json()["status"] == "failed"
    assert response.json()["failure_reason"] == "simulated_decline"


def test_payment_unknown_card(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    async def no_existing(owner_id: str, key: str) -> None:
        return None

    async def no_card(owner_id: str, card_id) -> None:
        return None

    monkeypatch.setattr(store, "get_payment_by_idempotency", no_existing)
    monkeypatch.setattr(store, "get_payment_card", no_card)
    response = client.post(
        "/api/v1/wallet/payments",
        json={
            "payment_card_id": str(uuid4()),
            "amount_cents": 1000,
            "currency": "EUR",
            "idempotency_key": "test-key-1234",
        },
    )
    assert response.status_code == 404


def test_payment_rejects_negative_amount(client: TestClient) -> None:
    response = client.post(
        "/api/v1/wallet/payments",
        json={
            "payment_card_id": str(uuid4()),
            "amount_cents": -1,
            "currency": "EUR",
            "idempotency_key": "test-key-1234",
        },
    )
    assert response.status_code == 422


def test_get_payment_cross_user(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    async def no_payment(owner_id: str, payment_id) -> None:
        return None

    monkeypatch.setattr(store, "get_payment", no_payment)
    response = client.get(f"/api/v1/wallet/payments/{uuid4()}")
    assert response.status_code == 404


def test_wallet_requires_caller() -> None:
    client = TestClient(build_app())
    response = client.get("/api/v1/wallet/payment-cards")
    assert response.status_code == 401

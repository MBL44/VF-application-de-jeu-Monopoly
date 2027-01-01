import pytest
from mistralai.workflows.testing import create_test_worker

from worker.workflows.simulate_payment import SimulatePaymentWorkflow, simulate_payment


@pytest.mark.asyncio
async def test_simulated_payment_succeeds() -> None:
    result = await simulate_payment("1234")
    assert result.status == "succeeded"
    assert result.failure_reason is None


@pytest.mark.asyncio
async def test_simulated_payment_declines_zero_last4() -> None:
    result = await simulate_payment("0000")
    assert result.status == "failed"
    assert result.failure_reason == "simulated_decline"


@pytest.mark.asyncio
async def test_simulated_payment_workflow(temporal_env) -> None:
    async with create_test_worker(
        temporal_env,
        workflows=[SimulatePaymentWorkflow],
        activities=[simulate_payment],
    ):
        result = await temporal_env.client.execute_workflow(
            "simulate_payment",
            {
                "payment_id": "11111111-1111-1111-1111-111111111111",
                "amount_cents": 1000,
                "card_last4": "1234",
            },
            id="test-simulate-payment",
            task_queue="test-task-queue",
        )
    status = getattr(result, "status", None) or result["status"]
    assert status == "succeeded"

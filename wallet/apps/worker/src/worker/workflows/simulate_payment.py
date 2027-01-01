from typing import Literal

import mistralai.workflows as workflows
from pydantic import BaseModel


class SimulatePaymentInput(BaseModel):
    payment_id: str
    amount_cents: int
    card_last4: str


class SimulatePaymentResult(BaseModel):
    status: Literal["succeeded", "failed"]
    failure_reason: str | None = None


@workflows.activity(retry_policy_max_attempts=1)
async def simulate_payment(card_last4: str) -> SimulatePaymentResult:
    if card_last4 == "0000":
        return SimulatePaymentResult(status="failed", failure_reason="simulated_decline")
    return SimulatePaymentResult(status="succeeded")


@workflows.workflow.define(name="simulate_payment")
class SimulatePaymentWorkflow:
    @workflows.workflow.entrypoint
    async def run(self, data: SimulatePaymentInput) -> SimulatePaymentResult:
        return await simulate_payment(data.card_last4)

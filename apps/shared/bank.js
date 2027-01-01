export const BANK_ID = "bank";
export const MAX_AMOUNT = 999999999;

function operationError(message) {
  return Object.assign(new Error(message), { status: 400 });
}

export function takeUndoBatch(state) {
  if (!state?.history?.length) return null;
  const last = state.history.at(-1);
  const group = last.metadata?.undoGroup;
  const batch = [];
  if (!group) {
    batch.push(last);
  } else {
    for (let index = state.history.length - 1; index >= 0; index -= 1) {
      if (state.history[index].metadata?.undoGroup !== group) break;
      batch.unshift(state.history[index]);
    }
  }
  const removed = state.history.splice(state.history.length - batch.length, batch.length).reverse();
  const primary = removed.find((transaction) => transaction.metadata?.action === "property-trade") || removed[0];
  return { transactions: removed, metadata: primary.metadata || {} };
}

export function applyBankTransfer(state, {
  from,
  to,
  amount,
  description = "Opération bancaire fictive",
  metadata = {},
  timestamp = Date.now(),
}) {
  if (
    !state ||
    !Array.isArray(state.players) ||
    !Array.isArray(state.history) ||
    from === to ||
    !Number.isSafeInteger(amount) ||
    amount <= 0 ||
    amount > MAX_AMOUNT
  ) {
    throw operationError("Cette opération n'est pas valide.");
  }

  const payer = from === BANK_ID ? null : state.players.find((player) => player.id === from);
  const receiver = to === BANK_ID ? null : state.players.find((player) => player.id === to);
  if ((from !== BANK_ID && !payer) || (to !== BANK_ID && !receiver)) {
    throw operationError("Un des comptes sélectionnés est introuvable.");
  }
  if (payer && payer.balance < amount) {
    throw operationError(`${payer.name} n'a pas assez de fonds de jeu.`);
  }

  const updatedState = JSON.parse(JSON.stringify(state));
  const updatedPayer = from === BANK_ID ? null : updatedState.players.find((player) => player.id === from);
  const updatedReceiver = to === BANK_ID ? null : updatedState.players.find((player) => player.id === to);
  const changes = {};
  if (updatedPayer) {
    updatedPayer.balance -= amount;
    changes[from] = -amount;
  }
  if (updatedReceiver) {
    updatedReceiver.balance += amount;
    if (!Number.isSafeInteger(updatedReceiver.balance)) {
      throw operationError(`${updatedReceiver.name} dépasserait la limite de solde autorisée.`);
    }
    changes[to] = amount;
  }

  const transaction = {
    from,
    to,
    amount,
    description: String(description || "Opération bancaire fictive"),
    time: new Date(timestamp).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }),
    timestamp,
    changes,
    metadata,
  };
  updatedState.history.push(transaction);
  updatedState.updatedAt = timestamp;
  return { state: updatedState, transaction };
}

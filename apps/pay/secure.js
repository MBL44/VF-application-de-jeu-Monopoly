import { BANK_ID, canUsePlayerAccount, loadGame, money, transact } from "../shared/game-state.js";
import { isSpectatorGame } from "../shared/events-bus.js";
import { PROPERTIES } from "../shared/properties.js";
import { propertyPriceForPlayer } from "../shared/loyalty.mjs";

const noGameScreen = document.querySelector("#no-game");
const paymentScreen = document.querySelector("#secure-payment-screen");
const payerSelect = document.querySelector("#payer");
const propertySelect = document.querySelector("#property");
const modeSelect = document.querySelector("#payment-mode");
const countSelect = document.querySelector("#installment-count");
const countField = document.querySelector("#installment-count-field");
const confirmInput = document.querySelector("#confirm-fictive");
const submitButton = document.querySelector("#confirm-payment");
const walletButton = document.querySelector("#wallet-payment");
const message = document.querySelector("#message");
const receipt = document.querySelector("#receipt");
const receiptDetails = document.querySelector("#receipt-details");
let game = null;

function showMessage(text, success = false) {
  message.textContent = text;
  message.classList.toggle("success", success);
}

function playerById(id, source = game) {
  return source?.players.find((player) => player.id === id);
}

function propertyById(id) {
  return PROPERTIES.find((property) => property.id === id);
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function scheduleFor(total, count) {
  const base = Math.floor(total / count);
  const remainder = total % count;
  return Array.from({ length: count }, (_, index) => base + (index < remainder ? 1 : 0));
}

function renderPlayers() {
  const selected = payerSelect.value;
  payerSelect.replaceChildren();
  if (!game) {
    payerSelect.add(new Option("Créez d'abord une partie", ""));
    payerSelect.disabled = true;
    return;
  }
  const players = game.players.filter((player) => canUsePlayerAccount(game, player.id));
  players.forEach((player) => {
    payerSelect.add(new Option(`${player.name} · ${money(player.balance)}`, player.id));
  });
  payerSelect.disabled = players.length === 0;
  if (!players.length) payerSelect.add(new Option("Session joueur requise", ""));
  const activePlayer = players.find((player) => player.id === game.players[game.activePlayer]?.id);
  payerSelect.value = players.some((player) => player.id === selected)
    ? selected
    : (activePlayer || players[0])?.id || "";
}

function selectedPlayer() {
  return playerById(payerSelect.value);
}

function renderProperties() {
  const selected = propertySelect.value;
  propertySelect.replaceChildren(new Option("Choisir une propriété", ""));
  if (!game) {
    propertySelect.disabled = true;
    return;
  }
  propertySelect.disabled = false;
  const player = selectedPlayer();
  PROPERTIES.forEach((property) => {
    const ownerId = game.owners[property.id];
    const plan = game.installments[property.id];
    if (ownerId || (plan && plan.playerId !== player?.id)) return;
    const pricing = propertyPriceForPlayer(property, player);
    const label = plan
      ? `${property.name} · échéance ${plan.payments.length + 1}/${plan.schedule.length}`
      : `${property.name} · ${money(pricing.price)}${pricing.discount ? " · fidélité -10 %" : ""}`;
    propertySelect.add(new Option(label, property.id));
  });
  if ([...propertySelect.options].some((option) => option.value === selected)) propertySelect.value = selected;
}

function configurePaymentMode() {
  const plan = game?.installments[propertySelect.value];
  if (plan) {
    modeSelect.replaceChildren(new Option("Continuer l'échéancier", "installments"));
    return;
  }
  const hasBothModes = modeSelect.options.length === 2;
  if (!hasBothModes) {
    modeSelect.replaceChildren(new Option("Comptant", "full"), new Option("Paiement échelonné", "installments"));
    modeSelect.value = "full";
  }
}

function currentPayment() {
  const property = propertyById(propertySelect.value);
  const player = selectedPlayer();
  if (!game || !property || !player) return null;
  const plan = game.installments[property.id];
  if (plan && plan.playerId !== player.id) return null;
  const pricing = propertyPriceForPlayer(property, player);
  const total = plan ? plan.total : pricing.price;
  const mode = plan ? "installments" : modeSelect.value;
  const schedule = plan ? plan.schedule : mode === "installments"
    ? scheduleFor(total, Number(countSelect.value))
    : [total];
  const paid = plan ? plan.payments.reduce((sum, payment) => sum + payment.amount, 0) : 0;
  const due = plan
    ? schedule[plan.payments.length]
    : mode === "installments"
      ? schedule[0]
      : total;
  return {
    property,
    player,
    plan,
    mode,
    schedule,
    paid,
    due,
    total,
    discount: plan ? Math.max(0, property.price - plan.total) : pricing.discount,
    remaining: total - paid,
  };
}

function updateSubmitState() {
  const payment = currentPayment();
  const disabled = !payment || payment.due > payment.player.balance || !confirmInput.checked;
  submitButton.disabled = disabled;
  walletButton.disabled = disabled;
}

function renderSummary() {
  const payment = currentPayment();
  const activePlan = payment?.plan;
  const installmentMode = Boolean(activePlan) || modeSelect.value === "installments";
  countField.hidden = Boolean(activePlan) || !payment || !installmentMode;
  modeSelect.disabled = Boolean(activePlan) || !payment;
  countSelect.disabled = Boolean(activePlan) || !payment || !installmentMode;
  document.querySelector("#payment-heading").textContent = payment
    ? payment.property.name
    : "Choisir une propriété";
  document.querySelector("#secure-total-price").textContent = payment ? money(payment.total) : money(0);
  document.querySelector("#secure-amount-paid").textContent = payment ? money(payment.paid) : money(0);
  document.querySelector("#secure-amount-remaining").textContent = payment ? money(payment.remaining) : money(0);
  document.querySelector("#secure-wallet-balance").textContent = payment ? money(payment.player.balance) : money(0);
  document.querySelector("#secure-amount-due").textContent = payment ? money(payment.due) : money(0);
  const note = document.querySelector("#payment-note");
  if (!payment) {
    note.textContent = game ? "Sélectionnez un titre libre ou un échéancier à poursuivre." : "Créez d'abord une partie dans CITADELLE Banque.";
  } else if (activePlan) {
    note.textContent = `Échéance ${activePlan.payments.length + 1} sur ${activePlan.schedule.length}. La propriété est réservée à ${payment.player.name}.`;
  } else if (installmentMode) {
    note.textContent = `Échéancier sans frais : ${payment.schedule.length} paiements. Le titre sera attribué au dernier règlement.`;
  } else {
    note.textContent = "Le paiement comptant attribue immédiatement le titre au joueur sélectionné.";
  }
  if (payment?.discount) note.textContent += ` Remise fidélité : ${money(payment.discount)}.`;
  updateSubmitState();
}

function render() {
  noGameScreen.hidden = Boolean(game);
  paymentScreen.hidden = !game;
  if (!game) return;
  renderPlayers();
  renderProperties();
  configurePaymentMode();
  renderSummary();
  if (isSpectatorGame(game.gameId)) {
    document.querySelectorAll("main button, main input, main select, main textarea").forEach((control) => {
      control.disabled = true;
    });
  }
}

function hideReceipt() {
  receipt.hidden = true;
  receiptDetails.replaceChildren();
}

function addReceiptRow(label, value) {
  const row = document.createElement("div");
  const term = document.createElement("dt");
  term.textContent = label;
  const description = document.createElement("dd");
  description.textContent = value;
  row.append(term, description);
  receiptDetails.append(row);
}

function showReceipt(payment, reference, installmentNumber = null, totalInstallments = null, paymentMethod = "account") {
  receiptDetails.replaceChildren();
  addReceiptRow("Propriété", payment.property.name);
  addReceiptRow("Joueur", payment.player.name);
  addReceiptRow("Montant", money(payment.due));
  addReceiptRow("Mode", payment.mode === "installments" ? "Paiement échelonné" : "Comptant");
  addReceiptRow("Moyen", paymentMethod === "wallet" ? "Wallet fictif" : "Compte joueur");
  if (installmentNumber && totalInstallments) addReceiptRow("Échéance", `${installmentNumber}/${totalInstallments}`);
  addReceiptRow("Nouveau solde", money(payment.player.balance - payment.due));
  addReceiptRow("Référence", reference);
  receipt.hidden = false;
}

function processPayment(method) {
  hideReceipt();
  if (!confirmInput.checked) {
    showMessage("Confirmez qu'il s'agit d'un paiement fictif de jeu.");
    return;
  }
  const payment = currentPayment();
  if (!payment) {
    showMessage("Choisissez un compte joueur et une propriété disponible.");
    return;
  }
  if (!canUsePlayerAccount(game, payment.player.id)) {
    showMessage("Vous ne pouvez payer qu'avec votre propre compte.");
    return;
  }
  if (payment.due > payment.player.balance) {
    showMessage(`${payment.player.name} n'a pas assez de fonds pour cette échéance.`);
    return;
  }

  const paymentMethod = method === "wallet" ? "wallet" : "account";
  const label = paymentMethod === "wallet" ? "Wallet fictif" : "Compte joueur";
  const descriptionPrefix = paymentMethod === "wallet" ? "CITADELLE Pay · Wallet ·" : "CITADELLE Pay ·";
  const date = new Date().toISOString();
  if (!payment.plan && payment.mode === "full") {
    try {
      transact(
        game,
        payment.player.id,
        BANK_ID,
        payment.total,
        `${descriptionPrefix} ${payment.property.name}`,
        { action: "property-purchase", propertyId: payment.property.id, paymentSource: "citadelle-pay", paymentMethod, loyaltyDiscount: payment.discount },
        (updatedGame) => { updatedGame.owners[payment.property.id] = payment.player.id; },
      );
      showMessage(`Paiement fictif confirmé par ${label.toLowerCase()}. ${payment.property.name} appartient à ${payment.player.name}.`, true);
      render();
      showReceipt(payment, `Achat comptant · ${payment.property.name}`, null, null, paymentMethod);
    } catch (error) {
      showMessage(error.message);
    }
    return;
  }

  const previousPlan = payment.plan ? clone(payment.plan) : null;
  const previousOwner = game.owners[payment.property.id] || null;
  const nextPlan = payment.plan ? clone(payment.plan) : {
    id: crypto.randomUUID(),
    propertyId: payment.property.id,
    propertyName: payment.property.name,
    playerId: payment.player.id,
    total: payment.total,
    schedule: payment.schedule,
    payments: [],
    createdAt: date,
  };
  const installmentNumber = nextPlan.payments.length + 1;
  nextPlan.payments.push({ amount: payment.due, paidAt: date });
  nextPlan.updatedAt = date;
  const completed = nextPlan.payments.length === nextPlan.schedule.length;
  try {
    transact(
      game,
      payment.player.id,
      BANK_ID,
      payment.due,
      `${descriptionPrefix} ${payment.property.name} · échéance ${installmentNumber}/${nextPlan.schedule.length}`,
      {
        action: "property-installment",
        propertyId: payment.property.id,
        paymentSource: "citadelle-pay",
        paymentMethod,
        previousPlan,
        previousOwner,
        loyaltyDiscount: payment.discount,
      },
      (updatedGame) => {
        if (completed) {
          delete updatedGame.installments[payment.property.id];
          updatedGame.owners[payment.property.id] = payment.player.id;
        } else {
          updatedGame.installments[payment.property.id] = nextPlan;
        }
      },
    );
    showMessage(
      completed
        ? `Dernière échéance fictive réglée par ${label.toLowerCase()}. ${payment.property.name} appartient maintenant à ${payment.player.name}.`
        : `Échéance ${installmentNumber} fictive réglée par ${label.toLowerCase()}. ${money(nextPlan.total - nextPlan.payments.reduce((sum, part) => sum + part.amount, 0))} restent à payer.`,
      true,
    );
    render();
    showReceipt(payment, `Échéance ${installmentNumber}/${nextPlan.schedule.length} · ${payment.property.name}`, installmentNumber, nextPlan.schedule.length, paymentMethod);
  } catch (error) {
    showMessage(error.message);
  }
}

function payForProperty(event) {
  event.preventDefault();
  processPayment("account");
}

function payWithWallet(event) {
  event.preventDefault();
  processPayment("wallet");
}

try {
  game = loadGame();
} catch (error) {
  showMessage(`Impossible de charger la partie : ${error.message}`);
}

render();

payerSelect.addEventListener("change", () => {
  hideReceipt();
  renderProperties();
  configurePaymentMode();
  renderSummary();
});
propertySelect.addEventListener("change", () => {
  hideReceipt();
  const hasPlan = Boolean(game?.installments[propertySelect.value]);
  modeSelect.value = hasPlan ? "installments" : "full";
  configurePaymentMode();
  renderSummary();
});
modeSelect.addEventListener("change", () => {
  hideReceipt();
  renderSummary();
});
countSelect.addEventListener("change", () => {
  hideReceipt();
  renderSummary();
});
confirmInput.addEventListener("change", updateSubmitState);
document.querySelector("#secure-payment-form").addEventListener("submit", payForProperty);
walletButton.addEventListener("click", payWithWallet);

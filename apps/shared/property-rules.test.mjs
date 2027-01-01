import test from "node:test";
import assert from "node:assert/strict";
import { PROPERTIES } from "./properties.js";
import {
  buildingAction,
  calculatePropertyRent,
  mortgageInterest,
  mortgageRedemptionAmount,
  mortgageTradeBankAmount,
  mortgageValue,
} from "./property-rules.js";
import { applyBankTransfer, takeUndoBatch } from "./bank.js";

test("calcule les frais de rachat d'une gare hypothéquée", () => {
  const property = PROPERTIES.find((item) => item.id === "gare-montparnasse");
  assert.equal(mortgageValue(property), 100);
  assert.equal(mortgageInterest(property), 10);
  assert.equal(mortgageRedemptionAmount(property), 110);
  assert.equal(mortgageTradeBankAmount(property, "keep"), 10);
  assert.equal(mortgageTradeBankAmount(property, "redeem"), 110);
  assert.equal(150 + mortgageTradeBankAmount(property, "redeem"), 260);
  assert.equal(150 + mortgageTradeBankAmount(property, "keep") + mortgageRedemptionAmount(property), 270);
});

test("arrondit les intérêts au supérieur à l'unité de jeu", () => {
  const property = { price: 350 };
  assert.equal(mortgageValue(property), 175);
  assert.equal(mortgageInterest(property), 18);
  assert.equal(mortgageRedemptionAmount(property), 193);
});

test("autorise une maison uniquement sur une rue au niveau minimal", () => {
  const group = PROPERTIES.filter((item) => item.group === "Marron");
  const buildings = {
    belleville: { houses: 0, hotel: false },
    lecourbe: { houses: 1, hotel: false },
  };
  assert.equal(buildingAction(group[0], group, buildings), "house");
  assert.equal(buildingAction(group[1], group, buildings), null);
  buildings.belleville = { houses: 4, hotel: false };
  buildings.lecourbe = { houses: 4, hotel: false };
  assert.equal(buildingAction(group[0], group, buildings), "hotel");
});

test("double le loyer de base seulement si tout le groupe est nu", () => {
  const group = PROPERTIES.filter((item) => item.group === "Marron");
  const state = {
    owners: { belleville: "p1", lecourbe: "p1" },
    buildings: {},
    mortgages: {},
  };
  assert.equal(calculatePropertyRent(group[0], PROPERTIES, state), 4);
  state.buildings.lecourbe = { houses: 1, hotel: false };
  assert.equal(calculatePropertyRent(group[0], PROPERTIES, state), 2);
  state.buildings = {};
  state.mortgages.belleville = true;
  assert.equal(calculatePropertyRent(group[0], PROPERTIES, state), 0);
});

test("retire ensemble les écritures d'un échange hypothéqué", () => {
  const state = {
    history: [
      { metadata: { action: "other" } },
      { metadata: { action: "property-trade", undoGroup: "trade-1" } },
      { metadata: { action: "property-trade-fee", undoGroup: "trade-1" } },
    ],
  };
  const batch = takeUndoBatch(state);
  assert.equal(state.history.length, 1);
  assert.equal(batch.transactions.length, 2);
  assert.equal(batch.metadata.action, "property-trade");
});

test("restaure les soldes du prix et des frais lors de l'annulation", () => {
  let state = {
    players: [
      { id: "buyer", name: "Acheteur", balance: 500 },
      { id: "seller", name: "Vendeur", balance: 0 },
    ],
    history: [],
  };
  state = applyBankTransfer(state, {
    from: "buyer",
    to: "seller",
    amount: 150,
    metadata: { action: "property-trade", undoGroup: "trade-2" },
  }).state;
  state = applyBankTransfer(state, {
    from: "buyer",
    to: "bank",
    amount: 10,
    metadata: { action: "property-trade-fee", undoGroup: "trade-2" },
  }).state;
  assert.equal(state.players[0].balance, 340);
  assert.equal(state.players[1].balance, 150);
  const batch = takeUndoBatch(state);
  batch.transactions.forEach((transaction) => {
    state.players.forEach((player) => {
      if (transaction.changes[player.id]) player.balance -= transaction.changes[player.id];
    });
  });
  assert.equal(state.players[0].balance, 500);
  assert.equal(state.players[1].balance, 0);
  assert.equal(state.history.length, 0);
});

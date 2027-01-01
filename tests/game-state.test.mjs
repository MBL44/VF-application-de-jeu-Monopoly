import test from "node:test";
import assert from "node:assert/strict";

const storage = new Map();
globalThis.localStorage = {
  getItem: (key) => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, String(value)),
  removeItem: (key) => storage.delete(key),
};
globalThis.window = {};
globalThis.location = { search: "", port: "4173" };

const { canUsePlayerAccount, transact, transactMany } = await import("../apps/shared/game-state.js");

function makeGame() {
  return {
    players: [
      { id: "player-1", name: "Joueur 1", balance: 100 },
      { id: "player-2", name: "Joueur 2", balance: 100 },
    ],
    history: [],
  };
}

test("un spectateur ne peut pas modifier la partie", () => {
  storage.clear();
  localStorage.setItem("citadelle-spectator-game-v1", "game-1");
  const game = { ...makeGame(), gameId: "game-1" };

  assert.throws(
    () => transactMany(game, [{ from: "player-1", to: "bank", amount: 25 }]),
    /spectateurs ne peuvent pas modifier/,
  );
  assert.equal(game.players[0].balance, 100);
  assert.equal(game.history.length, 0);
});

test("une transaction normale reste fonctionnelle", () => {
  storage.clear();
  const game = makeGame();

  transactMany(game, [{ from: "player-1", to: "bank", amount: 25 }]);

  assert.equal(game.players[0].balance, 75);
  assert.equal(game.history.length, 1);
});

test("un joueur ne peut pas payer avec le compte d’un autre joueur", () => {
  storage.clear();
  localStorage.setItem(
    "citadelle-multiplayer-session-v1:game-1",
    JSON.stringify({ playerId: "player-1", token: "token" }),
  );
  const game = { ...makeGame(), gameId: "game-1" };

  assert.equal(canUsePlayerAccount(game, "player-1"), true);
  assert.equal(canUsePlayerAccount(game, "player-2"), false);
  assert.throws(
    () => transact(game, "player-2", "bank", 25, "Paiement", { paymentSource: "citadelle-pay" }),
    /propre compte/,
  );
  assert.equal(game.players[1].balance, 100);
  assert.equal(game.history.length, 0);
});

test("un joueur peut payer avec son propre compte", () => {
  storage.clear();
  localStorage.setItem(
    "citadelle-multiplayer-session-v1:game-1",
    JSON.stringify({ playerId: "player-1", token: "token" }),
  );
  const game = { ...makeGame(), gameId: "game-1" };

  transact(game, "player-1", "bank", 25, "Paiement", { paymentSource: "citadelle-pay" });

  assert.equal(game.players[0].balance, 75);
  assert.equal(game.history.length, 1);
});

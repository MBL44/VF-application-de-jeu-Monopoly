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

const { transactMany } = await import("../apps/shared/game-state.js");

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

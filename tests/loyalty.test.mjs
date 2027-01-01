import test from "node:test";
import assert from "node:assert/strict";
import {
  completeTurn,
  gameFeatures,
  hasLoyaltyDiscount,
  propertyPriceForPlayer,
} from "../apps/shared/loyalty.mjs";

test("les constructions sont désactivées par défaut", () => {
  assert.deepEqual(gameFeatures(null), { houses: false, hotels: false });
  assert.deepEqual(gameFeatures({ features: { houses: true, hotels: false } }), { houses: true, hotels: false });
});

test("la remise de 10 % est active après le premier tour joué", () => {
  const property = { price: 60 };
  const player = { id: "player-1", turnsCompleted: 0 };
  assert.equal(hasLoyaltyDiscount(player), false);
  assert.deepEqual(propertyPriceForPlayer(property, player), {
    basePrice: 60,
    discount: 0,
    price: 60,
    eligible: false,
  });

  player.turnsCompleted = 1;
  assert.equal(hasLoyaltyDiscount(player), true);
  assert.deepEqual(propertyPriceForPlayer(property, player), {
    basePrice: 60,
    discount: 6,
    price: 54,
    eligible: true,
  });
});

test("completeTurn incrémente uniquement le joueur dont le tour est terminé", () => {
  const game = {
    players: [
      { id: "player-1", turnsCompleted: 0 },
      { id: "player-2", turnsCompleted: 2 },
    ],
  };
  completeTurn(game, "player-1");
  assert.equal(game.players[0].turnsCompleted, 1);
  assert.equal(game.players[1].turnsCompleted, 2);
  completeTurn(game, "unknown");
  assert.equal(game.players[0].turnsCompleted, 1);
});

test("une ancienne partie sans compteur retrouve un état valide", () => {
  const game = { players: [{ id: "player-1" }] };
  completeTurn(game, "player-1");
  assert.equal(game.players[0].turnsCompleted, 1);
});

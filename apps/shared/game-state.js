import {
  eventsBus,
  GAME_STORAGE_KEY,
  getActiveGameId,
  getMultiplayerSession,
  getScopedStorageKey,
  isSpectatorGame,
  readGameState,
  setActiveGame,
  writeGameState,
} from "./events-bus.js";
import { applyBankTransfer, BANK_ID, MAX_AMOUNT, takeUndoBatch } from "./bank.js";
import { gameFeatures } from "./loyalty.mjs";

export const STORAGE_KEY = GAME_STORAGE_KEY;
export const TRAVEL_BOOKINGS_KEY = "citadelle-travel-bookings-v1";
export { BANK_ID, MAX_AMOUNT, takeUndoBatch };

export function loadGame() {
  const game = readGameState();
  if (!game) return null;
  if (
    !game ||
    !Array.isArray(game.players) ||
    !Array.isArray(game.history) ||
    game.players.length < 2 ||
    game.players.length > 6 ||
    game.players.some((player) =>
      !player ||
      typeof player.id !== "string" ||
      typeof player.name !== "string" ||
      !Number.isSafeInteger(player.balance)
    )
  ) {
    throw new Error("La partie sauvegardée est invalide.");
  }
  game.positions = game.positions || Object.fromEntries(game.players.map((player) => [player.id, 0]));
  game.activePlayer = Number.isInteger(game.activePlayer) ? game.activePlayer % game.players.length : 0;
  game.doubles = game.doubles || {};
  game.owners = game.owners || {};
  game.buildings = game.buildings || {};
  game.mortgages = game.mortgages || {};
  game.installments = game.installments || {};
  game.tradeOffers = Array.isArray(game.tradeOffers) ? game.tradeOffers : [];
  game.boardLog = Array.isArray(game.boardLog) ? game.boardLog : [];
  game.turnNumber = Number.isSafeInteger(game.turnNumber) ? game.turnNumber : game.boardLog.length;
  game.features = gameFeatures(game);
  game.players.forEach((player) => {
    if (!Number.isSafeInteger(player.turnsCompleted)) player.turnsCompleted = 0;
  });
  return game;
}

export function saveGame(game) {
  if (game && isSpectatorGame(game.gameId || getActiveGameId())) return;
  writeGameState(game, { publish: Boolean(game?.gameId) });
}

export function connectGameEvents(game, onState) {
  return eventsBus.attachGame(game, onState);
}

export function restoreLastGame(onState) {
  return eventsBus.restoreLastGame(onState);
}

export function scopedStorageKey(baseKey) {
  return getScopedStorageKey(baseKey);
}

export function activateGame(gameId) {
  setActiveGame(gameId);
}

export function currentPlayerId(gameId = getActiveGameId()) {
  return getMultiplayerSession(gameId)?.playerId || null;
}

export function canUsePlayerAccount(game, playerId) {
  return !game?.gameId || currentPlayerId(game.gameId) === playerId;
}

export function transactMany(game, operations) {
  if (game && isSpectatorGame(game.gameId || getActiveGameId())) {
    throw new Error("Les spectateurs ne peuvent pas modifier la partie.");
  }
  let updatedGame = JSON.parse(JSON.stringify(game));
  operations.forEach((operation) => {
    if (operation.metadata?.paymentSource === "citadelle-pay" && !canUsePlayerAccount(updatedGame, operation.from)) {
      throw new Error("Vous ne pouvez payer qu'avec votre propre compte.");
    }
    const result = applyBankTransfer(updatedGame, operation);
    updatedGame = result.state;
    if (operation.mutation) operation.mutation(updatedGame);
  });
  updatedGame.updatedAt = Date.now();
  saveGame(updatedGame);
  Object.assign(game, updatedGame);
}

export function transact(game, from, to, amount, description, metadata = {}, mutation = null) {
  transactMany(game, [{ from, to, amount, description, metadata, mutation }]);
}

export function money(value) {
  return `${new Intl.NumberFormat("fr-FR").format(value)} M`;
}

export function playerName(game, id) {
  if (id === BANK_ID) return "Banque";
  return game.players.find((player) => player.id === id)?.name || "Joueur";
}

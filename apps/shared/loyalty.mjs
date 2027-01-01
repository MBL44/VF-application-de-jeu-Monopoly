export const LOYALTY_DISCOUNT_PERCENT = 10;

export function gameFeatures(game) {
  return {
    houses: game?.features?.houses === true,
    hotels: game?.features?.hotels === true,
  };
}

export function hasLoyaltyDiscount(player) {
  return Number.isSafeInteger(player?.turnsCompleted) && player.turnsCompleted > 0;
}

export function propertyPriceForPlayer(property, player) {
  const basePrice = property.price;
  const eligible = hasLoyaltyDiscount(player);
  const discount = eligible ? Math.round(basePrice * LOYALTY_DISCOUNT_PERCENT / 100) : 0;
  return {
    basePrice,
    discount,
    price: basePrice - discount,
    eligible,
  };
}

export function completeTurn(game, playerId) {
  const player = game?.players?.find((item) => item.id === playerId);
  if (!player) return;
  const completed = Number.isSafeInteger(player.turnsCompleted) ? player.turnsCompleted : 0;
  player.turnsCompleted = completed + 1;
}

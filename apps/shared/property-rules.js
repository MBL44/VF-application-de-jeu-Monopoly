export function buildingLevel(building) {
  if (building?.hotel) return 5;
  return Number.isSafeInteger(building?.houses) ? building.houses : 0;
}

export function mortgageValue(property) {
  const value = property.mortgageValue ?? property.price / 2;
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error("La valeur hypothécaire du titre est invalide.");
  }
  return value;
}

export function mortgageInterest(property) {
  return Math.ceil(mortgageValue(property) * 0.1);
}

export function mortgageRedemptionAmount(property) {
  return mortgageValue(property) + mortgageInterest(property);
}

export function mortgageTradeBankAmount(property, choice) {
  if (choice === "redeem") return mortgageRedemptionAmount(property);
  if (choice === "keep") return mortgageInterest(property);
  throw new Error("Choisissez de lever ou de conserver l'hypothèque.");
}

export function buildingAction(property, group, buildings) {
  const current = buildings[property.id] || { houses: 0, hotel: false };
  if (current.hotel || !group.length) return null;
  const levels = group.map((item) => buildingLevel(buildings[item.id]));
  const minimum = Math.min(...levels);
  if (current.houses === 4 && levels.every((level) => level >= 4)) return "hotel";
  if (current.houses < 4 && current.houses === minimum) return "house";
  return null;
}

export function calculatePropertyRent(property, properties, state, diceTotal = 7) {
  const ownerId = state.owners?.[property.id];
  if (!ownerId || state.mortgages?.[property.id]) return 0;
  if (property.type === "utility" || property.type === "station") {
    const ownedCount = properties.filter((item) =>
      item.type === property.type && state.owners?.[item.id] === ownerId).length;
    const rentIndex = Math.max(0, Math.min(ownedCount, property.rents.length) - 1);
    const baseRent = property.rents[rentIndex] || 0;
    return property.type === "utility" ? baseRent * Number(diceTotal) : baseRent;
  }
  const building = state.buildings?.[property.id] || { houses: 0, hotel: false };
  if (building.hotel) return property.rents[5];
  if (building.houses) return property.rents[building.houses];
  const group = properties.filter((item) => item.group === property.group);
  const groupOwned = group.every((item) => state.owners?.[item.id] === ownerId);
  const groupUnbuilt = group.every((item) => buildingLevel(state.buildings?.[item.id]) === 0);
  return property.rents[0] * (groupOwned && groupUnbuilt ? 2 : 1);
}

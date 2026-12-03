// The stores: four counters with a ceiling, the ember the hearths eat, the farms' slow yield, and
// the arithmetic that turns a surviving colony into a score. Only this module moves a resource.
import { BUILDINGS, ECONOMY, SEASONS } from './config.js';
import { nightFactor, seasonOf } from './world.js';
import { eventEffects } from './events.js';

export function makeStores() {
  return { ...ECONOMY.start };
}

/** Every resource shares the base ceiling; a storehouse lifts all four. Ember has its own. */
export function capFor(state, resource) {
  const stores = state.world.buildings.filter((b) => b.type === 'storehouse' && b.built).length;
  const base = resource === 'ember' ? ECONOMY.emberCap : ECONOMY.baseCap;
  return base + stores * ECONOMY.storeBonus;
}

export function canAfford(state, cost) {
  return Object.entries(cost).every(([key, amount]) => (state.stores[key] ?? 0) >= amount);
}

export function spend(state, cost) {
  if (!canAfford(state, cost)) return false;
  for (const [key, amount] of Object.entries(cost)) state.stores[key] -= amount;
  return true;
}

/** Add up to the cap; returns what actually fit, so a hauler can report a wasted trip. */
export function give(state, resource, amount) {
  const room = capFor(state, resource) - state.stores[resource];
  const took = Math.max(0, Math.min(room, amount));
  state.stores[resource] += took;
  return took;
}

export function take(state, resource, amount) {
  const took = Math.max(0, Math.min(state.stores[resource], amount));
  state.stores[resource] -= took;
  return took;
}

/**
 * A day's economy every frame: the hearths burn ember (all or nothing — when the store is dry the
 * fires go out), farms ripen in their two seasons, and a Deepwinter store spoils at the edges.
 */
export function tickEconomy(state, dt) {
  const { world } = state;
  const season = seasonOf(world.day);
  const effects = eventEffects(world);
  const night = nightFactor(world.dayT);
  const hearths = world.buildings.filter((b) => b.type === 'hearth' && b.built);

  if (hearths.length > 0 && state.stores.ember > 0) {
    const perSecond = (ECONOMY.dayBurn + (ECONOMY.nightBurn - ECONOMY.dayBurn) * night)
      * season.emberBurn * effects.ember * hearths.length;
    state.stores.ember = Math.max(0, state.stores.ember - perSecond * dt);
  }
  for (const hearth of hearths) {
    hearth.lit = state.stores.ember > 0;
    if (hearth.lit) hearth.glow = Math.min(1, (hearth.glow ?? 0) + dt * 2);
    else hearth.glow = Math.max(0, (hearth.glow ?? 0) - dt * 2);
  }

  if (season.farm && night < 0.5) {
    const farms = world.buildings.filter((b) => b.type === 'farm' && b.built).length;
    if (farms > 0) give(state, 'food', ECONOMY.farmFoodPerSecond * farms * dt);
  }
  if (season.foodDecay > 0) {
    state.stores.food = Math.max(0, state.stores.food - season.foodDecay * dt);
  }
  for (const key of ['wood', 'stone', 'food', 'ember']) {
    const cap = capFor(state, key);
    if (state.stores[key] > cap) state.stores[key] = cap;
  }
}

/** The colony's worth, read on the end card: days held, folk kept, roofs raised, stores left. */
export function score(state) {
  const built = state.world.buildings.filter((b) => b.built).length;
  const resources = Math.floor(state.stores.wood + state.stores.stone + state.stores.food + state.stores.ember);
  return {
    days: state.world.day,
    peak: state.stats.peakPop,
    built,
    resources,
    total: state.world.day * ECONOMY.score.day
      + state.stats.peakPop * ECONOMY.score.peak
      + built * ECONOMY.score.building
      + Math.floor(resources / 4) * ECONOMY.score.resource,
  };
}

/** The build menu's price line: "9 wood · 2 stone". */
export function costLabel(cost) {
  return Object.entries(cost).map(([key, amount]) => `${amount} ${key}`).join(' · ');
}

/** What a completed building means to the stores, for the panel's one-line summary. */
export function buildingSummary(state, building) {
  const def = BUILDINGS[building.type];
  if (building.type === 'storehouse') return `+${ECONOMY.storeBonus} to every store`;
  if (building.type === 'workshop') return 'All work 25% faster';
  if (building.type === 'hearth') return `Warms ${Math.round((building.access ? 5.4 : 5.4) * 10) / 10} plots around`;
  return def.purpose;
}

/** The seasonal almanac line under the day ring. */
export function seasonLine(day) {
  return seasonOf(day).blurb;
}

export { SEASONS };

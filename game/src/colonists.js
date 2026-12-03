// The five hearthfolk: their needs, their health, and the small state machine that makes them walk,
// work, carry, eat, warm themselves and sleep. A colonist is a body with a mind the player can
// override; jobs.js decides what work exists, this file decides when a body refuses it.
import { COLONISTS, NEEDS, WORK } from './config.js';
import { eventEffects } from './events.js';
import { clamp } from './random.js';
import {
  buildingAt, buildingsOf, findPath, nearestOpen, seasonOf, tileAt, warmedBy, walkable,
} from './world.js';

/** One fresh colonist, standing by the hearth on the first morning. */
export function makeColonist(def, index, world) {
  const spots = [{ x: 14, y: 9 }, { x: 10, y: 9 }, { x: 12, y: 9 }, { x: 15, y: 10 }, { x: 10, y: 10 }];
  const spot = spots[index % spots.length];
  return {
    id: index + 1,
    name: def.name,
    role: def.role,
    cloak: def.cloak,
    hood: def.hood,
    skin: def.skin,
    x: spot.x,
    y: spot.y,
    home: { ...spot },
    need: { hunger: 86, warmth: 92, rest: 88 },
    health: 100,
    dead: false,
    state: 'idle',
    intent: null,
    path: [],
    carry: null,
    workT: 0,
    anim: index * 1.7,
    facing: 1,
    swing: 0,
    moving: false,
    bubble: null,
    bubbleT: 0,
    order: null,
    trips: 0,
    deathT: 0,
  };
}

export function makeColonists(world) {
  return COLONISTS.map((def, i) => makeColonist(def, i, world));
}

export function announce(c, text, seconds = 2.4) {
  c.bubble = text;
  c.bubbleT = seconds;
}

/** The colony's shared stockpile: the first built storehouse, else the old hearth ring. */
export function storeTarget(state) {
  const { world } = state;
  const store = buildingsOf(world, 'storehouse')[0];
  if (store) return store;
  const hearth = world.buildings.find((b) => b.type === 'hearth');
  return hearth ?? null;
}

/** Where a body stands to use a plot: the plot itself when it can be walked, else the nearest open. */
export function standTile(world, tile) {
  if (!tile) return null;
  if (walkable(world, tile.x, tile.y)) return { x: tile.x, y: tile.y };
  return nearestOpen(world, tile.x, tile.y, 3);
}

export function walkTo(state, c, tile) {
  const goal = standTile(state.world, tile);
  if (!goal) return false;
  const from = { x: Math.round(c.x), y: Math.round(c.y) };
  const path = findPath(state.world, from, goal);
  if (!path || path.length === 0) return false;
  c.path = path;
  if (c.path.length > 0 && c.path[0].x === from.x && c.path[0].y === from.y) c.path.shift();
  return true;
}

export function walkToBuilding(state, c, building) {
  if (!building) return false;
  const access = building.access ?? nearestOpen(state.world, building.x, building.y, 4);
  if (!access) return false;
  const from = { x: Math.round(c.x), y: Math.round(c.y) };
  const path = findPath(state.world, from, access);
  if (!path || path.length === 0) return false;
  c.path = path;
  if (c.path.length > 0 && c.path[0].x === from.x && c.path[0].y === from.y) c.path.shift();
  return true;
}

export function atTile(c, tile, radius = 0.55) {
  return tile != null && Math.abs(c.x - tile.x) <= radius && Math.abs(c.y - tile.y) <= radius;
}

export function atBuilding(c, building, radius = 1.1) {
  if (!building) return false;
  const access = building.access;
  if (!access) return false;
  return Math.abs(c.x - access.x) <= radius && Math.abs(c.y - access.y) <= radius;
}

/** The nearest lit hearth that can warm a body at (x, y). */
export function hearthNear(state, x, y) {
  return warmedBy(state.world, x, y);
}

function nearestLitHearth(state, c) {
  let best = null;
  let bestD = Infinity;
  for (const b of state.world.buildings) {
    if (b.type !== 'hearth' || !b.built || !b.lit) continue;
    const d = Math.abs(b.x - c.x) + Math.abs(b.y - c.y);
    if (d < bestD) { bestD = d; best = b; }
  }
  return best;
}

function nearestShelter(state, c) {
  let best = null;
  let bestD = Infinity;
  for (const b of buildingsOf(state.world, 'shelter')) {
    const d = Math.abs(b.x - c.x) + Math.abs(b.y - c.y);
    if (d < bestD) { bestD = d; best = b; }
  }
  return best;
}

/** The mood a body shows over its head, from its worst need. */
export function mood(c) {
  if (c.dead) return null;
  if (c.need.warmth <= 12) return { icon: 'cold', tone: 'bad', text: 'freezing' };
  if (c.need.hunger <= 12) return { icon: 'hunger', tone: 'bad', text: 'starving' };
  if (c.need.rest <= 10) return { icon: 'rest', tone: 'warn', text: 'spent' };
  if (c.need.warmth <= 32) return { icon: 'cold', tone: 'warn', text: 'cold' };
  if (c.need.hunger <= 32) return { icon: 'hunger', tone: 'warn', text: 'hungry' };
  return null;
}

/** Decay and regrowth: the push and pull every other decision is measured against. */
export function updateNeeds(state, c, dt) {
  const { world } = state;
  const season = seasonOf(world.day);
  const effects = eventEffects(world);
  const warm = hearthNear(state, c.x, c.y);
  const sleeping = c.state === 'rest';
  const night = world.dayT >= 0.72 || world.dayT < 0.08;

  c.need.hunger = clamp(c.need.hunger - NEEDS.hungerDecay * dt * (sleeping ? 0.55 : 1), 0, 100);
  c.need.rest = clamp(
    c.need.rest + (sleeping ? NEEDS.shelterRest * dt : -NEEDS.restAwake * dt),
    0, 100,
  );
  if (warm) {
    c.need.warmth = clamp(c.need.warmth + NEEDS.hearthWarmth * dt * (season.id === 'deepwinter' ? 0.75 : 1), 0, 100);
  } else {
    const drain = (night ? NEEDS.warmthNight : NEEDS.warmthDay) * season.warmthDrain * effects.warmth;
    c.need.warmth = clamp(c.need.warmth - drain * dt, 0, 100);
  }

  const freezing = c.need.warmth <= 0.5 && !warm;
  const starving = c.need.hunger <= 0.5;
  if (freezing || starving) {
    c.health -= (freezing ? NEEDS.healthCold : 0) * dt + (starving ? NEEDS.healthStarve : 0) * dt;
    if (freezing) c.state = 'down';
  } else if (c.health < 100) {
    c.health = clamp(c.health + NEEDS.healthHeal * dt, 0, 100);
  }
  if (c.health <= 0 && !c.dead) {
    c.dead = true;
    c.state = 'dead';
    c.deathT = 0;
    c.path = [];
    c.carry = null;
    state.notes.push({ kind: 'death', colonist: c });
  }
  if (c.bubbleT > 0) {
    c.bubbleT -= dt;
    if (c.bubbleT <= 0) c.bubble = null;
  }
}

/** Drop a job that a body is too cold, too hungry or too tired to keep doing. */
function urgentIntent(state, c) {
  const hearth = nearestLitHearth(state, c);
  if (c.need.warmth <= NEEDS.warmAt && !hearthNear(state, c.x, c.y)) {
    if (hearth) return { kind: 'warm', hearth };
  }
  if (c.need.hunger <= NEEDS.eatAt && state.stores.food >= NEEDS.meal) {
    return { kind: 'eat' };
  }
  if (c.need.rest <= NEEDS.sleepAt) {
    const shelter = nearestShelter(state, c);
    if (shelter) return { kind: 'sleep', shelter };
    return { kind: 'doze' };
  }
  return null;
}

/** What the body does when nothing is urgent: its player order, else the work its role finds. */
function chooseIntent(state, c) {
  const urgent = urgentIntent(state, c);
  if (urgent) return urgent;
  if (c.order) {
    const order = c.order;
    if (order.tile) {
      const tile = tileAt(state.world, order.tile.x, order.tile.y);
      if (tile && tile.kind === 'pine' && tile.wood > 0) return { kind: 'chop', tile };
      if (tile && tile.kind === 'berry' && tile.food >= 2) return { kind: 'forage', tile };
      if (tile && tile.kind === 'scree' && tile.stone > 0) return { kind: 'quarry', tile };
      return { kind: 'goto', tile };
    }
    if (order.building) return { kind: 'use', building: order.building };
  }
  return null;
}

/** Pick the next intent, from needs first, then the player's order, then the role's work. */
export function refreshIntent(state, c) {
  if (c.dead) return;
  const urgent = urgentIntent(state, c);
  if (urgent) {
    c.intent = urgent;
    c.state = urgent.kind === 'warm' ? 'warm' : urgent.kind;
    return;
  }
  if (c.carry) {
    c.intent = { kind: 'haul' };
    c.state = 'haul';
    return;
  }
  if (c.order) {
    c.intent = chooseIntent(state, c);
    if (c.intent) c.state = 'walk';
    return;
  }
  c.intent = null;
}

/** Finish the current intent and let the body think again. */
export function endIntent(c) {
  c.intent = null;
  c.path = [];
  c.state = 'idle';
}

/** A body that dies mid-order stops being an actor; the panel keeps the name with a line through it. */
export function livingColonists(state) {
  return state.colonists.filter((c) => !c.dead);
}

export function nearestBuildingTo(state, type, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const b of state.world.buildings) {
    if (b.type !== type || !b.built) continue;
    const d = Math.abs(b.x - x) + Math.abs(b.y - y);
    if (d < bestD) { bestD = d; best = b; }
  }
  return best;
}

/** How fast a body works: its own hands, the workshop's tools, the gale, and the season's cold. */
export function workSpeed(state, c) {
  const effects = eventEffects(state.world);
  let speed = 1;
  if (buildingsOf(state.world, 'workshop').length > 0) speed *= WORK.toolsBonus;
  if (c.role === 'builder') speed *= WORK.builderBonus;
  speed *= effects.work;
  if (seasonOf(state.world.day).id === 'deepwinter') speed *= 0.85;
  return speed;
}

/** Walk the current path. Returns true while still travelling. */
export function moveAlong(state, c, dt) {
  if (c.path.length === 0) {
    c.moving = false;
    return false;
  }
  const node = c.path[0];
  const dx = node.x - c.x;
  const dy = node.y - c.y;
  const dist = Math.hypot(dx, dy);
  const winter = seasonOf(state.world.day).snow > 0.4 ? WORK.walkSpeedWinter : WORK.walkSpeed;
  const gale = eventEffects(state.world).work < 1 ? 0.82 : 1;
  const speed = winter * gale;
  if (dist < 0.06) {
    c.x = node.x;
    c.y = node.y;
    c.path.shift();
    c.moving = false;
    return c.path.length > 0;
  }
  const step = Math.min(dist, speed * dt);
  c.x += (dx / dist) * step;
  c.y += (dy / dist) * step;
  if (Math.abs(dx) > 0.01) c.facing = dx > 0 ? 1 : -1;
  c.moving = true;
  c.state = c.intent && c.intent.kind === 'haul' ? 'haul' : 'walk';
  return true;
}

export function distanceTiles(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** A cheap read of the tile a body is standing on, for tooltips and the order marker. */
export function standingOn(state, c) {
  return tileAt(state.world, Math.round(c.x), Math.round(c.y));
}

export { buildingAt };

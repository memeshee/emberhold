// Work: the job board each role reads, the swing of an axe, the delivery trip, the hammer on a
// rising wall, the stoke that keeps the ember. jobs.js runs every colonist's intent, and it is the
// only module that changes a plot's wood, food or stone.
import { BUILDINGS, GRID, NEEDS, WORK } from './config.js';
import { eventEffects } from './events.js';
import { buildingsOf, findPlot, seasonOf, tileAt, warmedBy } from './world.js';
import { clamp } from './random.js';
import {
  atBuilding, atTile, distanceTiles, endIntent, moveAlong, refreshIntent, workSpeed, walkTo,
  walkToBuilding, storeTarget, announce,
} from './colonists.js';

/** A plot already spoken for by another worker is skipped, so two axes never ring one trunk. */
function freeTile(tile, c) {
  return !tile.reservedBy || tile.reservedBy === c.id;
}

function reserve(c, tile) {
  release(c);
  if (tile) {
    tile.reservedBy = c.id;
    c.reservedTile = tile;
  }
}

export function release(c) {
  if (c.reservedTile && c.reservedTile.reservedBy === c.id) c.reservedTile.reservedBy = null;
  c.reservedTile = null;
}

function nearestTile(state, c, filter, maxDistance = 40) {
  let best = null;
  let bestD = Infinity;
  for (let y = 0; y < GRID.rows; y += 1) {
    for (let x = 0; x < GRID.cols; x += 1) {
      const tile = state.world.tiles[y][x];
      if (!filter(tile)) continue;
      if (!freeTile(tile, c)) continue;
      const d = Math.abs(x - c.x) + Math.abs(y - c.y);
      if (d < bestD && d <= maxDistance) { bestD = d; best = tile; }
    }
  }
  return best;
}

/** The open construction site that most needs a pair of hands (at most two on one roof). */
function nextSite(state, c) {
  let best = null;
  let bestD = Infinity;
  for (const b of state.world.buildings) {
    if (b.built) continue;
    const crew = state.colonists.filter((o) => !o.dead && o.intent && o.intent.kind === 'build' && o.intent.site === b).length;
    if (crew >= 2) continue;
    const access = b.access;
    if (!access) continue;
    const d = Math.abs(access.x - c.x) + Math.abs(access.y - c.y);
    if (d < bestD) { bestD = d; best = b; }
  }
  return best;
}

function woodlotBonus(state, tile) {
  const lots = buildingsOf(state.world, 'woodlot');
  for (const lot of lots) {
    const d = Math.hypot(lot.x - tile.x, lot.y - tile.y);
    if (d <= 4.5) return WORK.hutBonus.wood;
  }
  return 0;
}

function hutBonus(state, tile, type, bonus) {
  const huts = buildingsOf(state.world, type);
  for (const hut of huts) {
    if (Math.hypot(hut.x - tile.x, hut.y - tile.y) <= 4.5) return bonus;
  }
  return 0;
}

/** What a colonist's role makes it do when nothing is urgent and no order stands. */
export function roleJob(state, c) {
  const site = nextSite(state, c);
  if (c.role === 'builder' && site) return { kind: 'build', site };
  if (c.role === 'firekeeper') {
    const hearth = state.world.buildings.find((b) => b.type === 'hearth' && b.built);
    if (hearth && state.stores.ember < 26 && state.stores.wood >= WORK.stokeWood) return { kind: 'stoke', hearth };
  }
  const { world } = state;
  if (c.role === 'woodcutter') {
    const tile = nearestTile(state, c, (t) => t.kind === 'pine' && t.wood > 0);
    if (tile) { reserve(c, tile); return { kind: 'chop', tile }; }
  }
  if (c.role === 'forager') {
    const tile = nearestTile(state, c, (t) => t.kind === 'berry' && t.food >= 3);
    if (tile) { reserve(c, tile); return { kind: 'forage', tile }; }
  }
  if (c.role === 'mason') {
    const tile = nearestTile(state, c, (t) => t.kind === 'scree' && t.stone > 0);
    if (tile) { reserve(c, tile); return { kind: 'quarry', tile }; }
  }
  if (site) return { kind: 'build', site };
  const fallback = nearestTile(state, c, (t) => t.kind === 'pine' && t.wood > 0);
  if (fallback) { reserve(c, fallback); return { kind: 'chop', tile: fallback }; }
  return null;
}

function shouldDropWork(state, c) {
  const intent = c.intent;
  if (!intent) return false;
  if (intent.kind === 'warm' || intent.kind === 'eat' || intent.kind === 'sleep' || intent.kind === 'doze') return false;
  if (c.need.warmth <= NEEDS.warmAt && !warmedBy(state.world, c.x, c.y)) return true;
  if (c.need.hunger <= NEEDS.eatAt && state.stores.food >= NEEDS.meal) return true;
  if (c.need.rest <= NEEDS.sleepAt) return true;
  return false;
}

/** Walk toward a plot or building and report whether the body has arrived. */
function travel(state, c, target, byBuilding) {
  if (byBuilding) {
    if (atBuilding(c, target)) return true;
    if (c.path.length === 0 && !walkToBuilding(state, c, target)) return 'blocked';
    return false;
  }
  if (atTile(c, target)) return true;
  if (c.path.length === 0 && !walkTo(state, c, target)) return 'blocked';
  return false;
}

function finish(c) {
  endIntent(c);
  release(c);
}

/** Harvest one trip: the swing runs, the plot gives, the body shoulders the load. */
function harvest(state, c, tile, dt, resource, seconds, amount) {
  if (c.path.length > 0) { moveAlong(state, c, dt); return; }
  if (!atTile(c, tile, 0.8)) {
    if (!walkTo(state, c, tile)) finish(c);
    return;
  }
  c.state = 'work';
  c.workT += dt * workSpeed(state, c);
  c.swing = Math.sin(c.workT * 11) * 0.5 + 0.5;
  if (c.workT < seconds) return;
  c.workT = 0;
  const took = Math.min(tile[resource], amount);
  if (took <= 0) { finish(c); return; }
  tile[resource] -= took;
  if (resource === 'food') tile.food = Math.max(0, tile.food);
  c.carry = { resource, amount: took };
  c.bubble = `+${took}`;
  c.bubbleT = 1.6;
  state.notes.push({ kind: 'harvest', resource, amount: took, tile });
  finish(c);
}

function intentChop(state, c, dt, intent) {
  const tile = intent.tile;
  if (!tile || tile.wood <= 0) { finish(c); return; }
  const bonus = woodlotBonus(state, tile);
  harvest(state, c, tile, dt, 'wood', WORK.chopSeconds, WORK.carry.wood + bonus);
}

function intentForage(state, c, dt, intent) {
  const tile = intent.tile;
  if (!tile || tile.food < 2) { finish(c); return; }
  const effects = eventEffects(state.world);
  const bonus = hutBonus(state, tile, 'forager', WORK.hutBonus.food);
  const amount = Math.max(1, Math.round((WORK.carry.food + bonus) * effects.berry));
  harvest(state, c, tile, dt, 'food', WORK.forageSeconds, amount);
}

function intentQuarry(state, c, dt, intent) {
  const tile = intent.tile;
  if (!tile || tile.stone <= 0) { finish(c); return; }
  const bonus = hutBonus(state, tile, 'quarry', WORK.hutBonus.stone);
  const hasQuarry = buildingsOf(state.world, 'quarry').length > 0;
  harvest(state, c, tile, dt, 'stone', WORK.quarrySeconds, (WORK.carry.stone + bonus) * (hasQuarry ? 1 : 0.6));
}

function intentBuild(state, c, dt, intent) {
  const site = intent.site;
  if (!site || site.built) { finish(c); return; }
  const arrived = travel(state, c, site, true);
  if (arrived === 'blocked') { finish(c); return; }
  if (!arrived) { moveAlong(state, c, dt); return; }
  c.state = 'work';
  c.workT += dt * workSpeed(state, c) * eventEffects(state.world).build;
  c.swing = Math.sin(c.workT * 9) * 0.5 + 0.5;
  site.workDone += dt * workSpeed(state, c) * eventEffects(state.world).build * WORK.buildPerSecond;
  site.progress = clamp(site.workDone / site.work, 0, 1);
  if (site.workDone >= site.work) {
    site.built = true;
    site.progress = 1;
    site.justBuilt = 1.2;
    c.workT = 0;
    state.notes.push({ kind: 'built', building: site });
    finish(c);
  }
}

function intentStoke(state, c, dt, intent) {
  const hearth = intent.hearth;
  if (!hearth || !hearth.built) { finish(c); return; }
  if (state.stores.wood < WORK.stokeWood) { announce(c, 'no wood', 2); finish(c); return; }
  const arrived = travel(state, c, hearth, true);
  if (arrived === 'blocked') { finish(c); return; }
  if (!arrived) { moveAlong(state, c, dt); return; }
  c.state = 'work';
  c.workT += dt * workSpeed(state, c);
  c.swing = Math.sin(c.workT * 8) * 0.5 + 0.5;
  if (c.workT < WORK.stokeSeconds) return;
  c.workT = 0;
  state.stores.wood -= WORK.stokeWood;
  const room = 60 - state.stores.ember;
  state.stores.ember = Math.min(60, state.stores.ember + WORK.stokeEmber);
  c.bubble = `+${WORK.stokeEmber} ember`;
  c.bubbleT = 1.8;
  state.notes.push({ kind: 'stoke', hearth, room });
  finish(c);
}

function intentHaul(state, c, dt) {
  const store = storeTarget(state);
  if (!store) { finish(c); return; }
  const arrived = travel(state, c, store, true);
  if (arrived === 'blocked') { finish(c); return; }
  if (!arrived) { moveAlong(state, c, dt); return; }
  if (!c.carry) { finish(c); return; }
  // The storehouse's ceiling is applied by economy.give in the frame's delivery pass.
  state.deliveries.push({ resource: c.carry.resource, amount: c.carry.amount });
  c.bubble = null;
  c.carry = null;
  c.trips += 1;
  finish(c);
}

function intentEat(state, c, dt) {
  const store = storeTarget(state);
  if (!store || state.stores.food < NEEDS.meal) { finish(c); return; }
  const arrived = travel(state, c, store, true);
  if (arrived === 'blocked') { finish(c); return; }
  if (!arrived) { moveAlong(state, c, dt); return; }
  state.stores.food -= NEEDS.meal;
  c.need.hunger = clamp(c.need.hunger + NEEDS.mealHunger, 0, 100);
  c.bubble = 'a meal';
  c.bubbleT = 2.2;
  state.notes.push({ kind: 'eat', colonist: c });
  finish(c);
}

function intentWarm(state, c, dt, intent) {
  const hearth = intent.hearth;
  if (!hearth || !hearth.lit) { finish(c); return; }
  const access = hearth.access;
  if (!access) { finish(c); return; }
  if (distanceTiles(c, { x: hearth.x + 1, y: hearth.y + 1 }) > 1.6) {
    if (c.path.length === 0 && !walkToBuilding(state, c, hearth)) { finish(c); return; }
    moveAlong(state, c, dt);
    return;
  }
  c.state = 'warm';
  if (c.need.warmth >= NEEDS.warmTo) finish(c);
}

function intentSleep(state, c, dt, intent) {
  const shelter = intent.shelter;
  if (!shelter) { finish(c); return; }
  const arrived = travel(state, c, shelter, true);
  if (arrived === 'blocked') { finish(c); return; }
  if (!arrived) { moveAlong(state, c, dt); return; }
  c.state = 'rest';
  if (c.need.rest >= NEEDS.sleepTo) finish(c);
}

function intentDoze(state, c, dt) {
  c.state = 'rest';
  c.need.rest = clamp(c.need.rest + NEEDS.roughRest * dt, 0, 100);
  if (c.need.rest > 42) finish(c);
}

function intentGoto(state, c, dt, intent) {
  if (c.path.length > 0) { moveAlong(state, c, dt); return; }
  if (atTile(state, c, intent.tile, 0.8)) { finish(c); return; }
  if (!walkTo(state, c, intent.tile)) finish(c);
}

function intentUse(state, c, dt, intent) {
  const b = intent.building;
  if (!b) { finish(c); return; }
  if (b.type === 'hearth') { c.intent = { kind: 'stoke', hearth: b }; return; }
  if (b.type === 'shelter') { c.intent = { kind: 'sleep', shelter: b }; return; }
  if (b.type === 'woodlot' || b.type === 'quarry' || b.type === 'forager') { finish(c); return; }
  if (!b.built) { c.intent = { kind: 'build', site: b }; return; }
  finish(c);
}

/** Run one body's intent for a frame. */
export function runIntent(state, c, dt) {
  const intent = c.intent;
  if (!intent) return;
  if (shouldDropWork(state, c)) {
    finish(c);
    return;
  }
  switch (intent.kind) {
    case 'chop': intentChop(state, c, dt, intent); break;
    case 'forage': intentForage(state, c, dt, intent); break;
    case 'quarry': intentQuarry(state, c, dt, intent); break;
    case 'build': intentBuild(state, c, dt, intent); break;
    case 'stoke': intentStoke(state, c, dt, intent); break;
    case 'haul': intentHaul(state, c, dt); break;
    case 'eat': intentEat(state, c, dt); break;
    case 'warm': intentWarm(state, c, dt, intent); break;
    case 'sleep': intentSleep(state, c, dt, intent); break;
    case 'doze': intentDoze(state, c, dt); break;
    case 'goto': intentGoto(state, c, dt, intent); break;
    case 'use': intentUse(state, c, dt, intent); break;
    default: finish(c); break;
  }
}

/** Berries come back with the season; stone and pine do not. */
export function regrow(state, dt) {
  const season = seasonOf(state.world.day);
  const effects = eventEffects(state.world);
  if (season.berryRegrow <= 0) return;
  const rate = season.berryRegrow * effects.berry;
  for (let y = 0; y < GRID.rows; y += 1) {
    for (let x = 0; x < GRID.cols; x += 1) {
      const tile = state.world.tiles[y][x];
      if (tile.kind !== 'berry') continue;
      if (tile.food < tile.foodMax) tile.food = Math.min(tile.foodMax, tile.food + rate * dt);
    }
  }
}

/** Every body, every frame: think when idle, then act. */
export function tickJobs(state, dt) {
  regrow(state, dt);
  for (const c of state.colonists) {
    if (c.dead) { c.deathT += dt; continue; }
    if (!c.intent) {
      refreshIntent(state, c);
      if (!c.intent && c.carry) c.intent = { kind: 'haul' };
      if (!c.intent) c.intent = roleJob(state, c);
      if (c.intent) {
        c.state = c.intent.kind === 'build' ? 'walk' : c.intent.kind;
      } else {
        c.state = 'idle';
        c.idleT = (c.idleT ?? 0) + dt;
      }
    }
    runIntent(state, c, dt);
  }
}

/** The price of a plot's next trip, for the tooltip. */
export function plotSummary(state, tile) {
  if (!tile) return '';
  if (tile.kind === 'pine') return tile.wood > 0 ? `${Math.round(tile.wood)} wood standing` : 'Stumps — felled out';
  if (tile.kind === 'berry') return `${Math.round(tile.food)} food on the bush`;
  if (tile.kind === 'scree') return tile.stone > 0 ? `${Math.round(tile.stone)} stone in the scree` : 'Scraped bare';
  if (tile.kind === 'rock') return 'Rock — too heavy to move by hand';
  if (tile.kind === 'stream') return 'The stream: no footing';
  if (tile.building) return BUILDINGS[tile.building.type].name;
  return '';
}

/** The tile a role would work next, for the job hint under the roster. */
export function roleTarget(state, c) {
  const { world } = state;
  if (c.role === 'woodcutter') return findPlot(world, (t) => t.kind === 'pine' && t.wood > 0, c);
  if (c.role === 'forager') return findPlot(world, (t) => t.kind === 'berry' && t.food >= 3, c);
  if (c.role === 'mason') return findPlot(world, (t) => t.kind === 'scree' && t.stone > 0, c);
  return null;
}

export { tileAt };

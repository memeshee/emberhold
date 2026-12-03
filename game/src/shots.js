// The four screenshot scenes behind ?shot=cover|winter|build|thaw. Each one builds the valley the
// way a good player would have it on that day, poses the five hearthfolk mid-work, and leaves the
// clock stopped — so a capture is a real frame of this game, and the same seed gives the same frame.
import { BUILDINGS, DAY_SECONDS, GRID } from './config.js';
import { canPlace, placeBuilding, seasonOf, tileAt } from './world.js';

const T = GRID.tile;

function setClock(world, day, dayT) {
  world.day = day;
  world.dayT = dayT;
  world.elapsed = (day - 1 + dayT) * DAY_SECONDS;
  for (const event of world.events) {
    event.started = day >= event.day;
    event.ended = day >= event.day + event.span;
  }
}

/** The nearest plot to an anchor where this building fits, so a scene never hard-codes a bad spot. */
function locate(state, type, ax, ay) {
  let best = null;
  let bestD = Infinity;
  for (let y = 0; y < GRID.rows; y += 1) {
    for (let x = 0; x < GRID.cols; x += 1) {
      if (!canPlace(state.world, type, x, y).ok) continue;
      const d = Math.abs(x - ax) + Math.abs(y - ay);
      if (d < bestD) { bestD = d; best = { x, y }; }
    }
  }
  return best;
}

function raise(state, type, ax, ay, built = true) {
  const spot = locate(state, type, ax, ay);
  if (!spot) return null;
  const building = placeBuilding(state.world, type, spot.x, spot.y, built);
  if (!built) {
    building.workDone = building.work * 0.55;
    building.progress = 0.55;
  }
  return building;
}

function pose(c, x, y, opts = {}) {
  c.x = x;
  c.y = y;
  c.path = [];
  c.state = opts.state ?? 'idle';
  c.intent = opts.intent ?? null;
  c.carry = opts.carry ?? null;
  c.facing = opts.facing ?? 1;
  c.anim = opts.anim ?? 0.2;
  c.moving = opts.moving ?? false;
  c.health = opts.health ?? 100;
  c.dead = false;
  c.order = null;
  if (opts.need) Object.assign(c.need, opts.need);
  if (opts.bubble) { c.bubble = opts.bubble; c.bubbleT = 3; }
  else c.bubble = null;
}

function freeNear(state, filter, ax, ay) {
  let best = null;
  let bestD = Infinity;
  for (let y = 0; y < GRID.rows; y += 1) {
    for (let x = 0; x < GRID.cols; x += 1) {
      const tile = state.world.tiles[y][x];
      if (tile.building) continue;
      if (!filter(tile)) continue;
      const d = Math.abs(x - ax) + Math.abs(y - ay);
      if (d < bestD) { bestD = d; best = tile; }
    }
  }
  return best;
}

/** Farmland wants open meadow: the locator treats scree as buildable, the scene does not. */
function meadowSpot(state, type, ax, ay) {
  let best = null;
  let bestD = Infinity;
  const def = BUILDINGS[type];
  for (let y = 0; y < GRID.rows; y += 1) {
    for (let x = 0; x < GRID.cols; x += 1) {
      let ok = true;
      for (let yy = y; yy < y + def.h && ok; yy += 1) {
        for (let xx = x; xx < x + def.w && ok; xx += 1) {
          const tile = tileAt(state.world, xx, yy);
          if (!tile || tile.building) ok = false;
          else if (tile.kind !== 'meadow' && tile.kind !== 'heather') ok = false;
        }
      }
      if (!ok) continue;
      const d = Math.abs(x - ax) + Math.abs(y - ay);
      if (d < bestD) { bestD = d; best = { x, y }; }
    }
  }
  return best;
}

function raiseOnMeadow(state, type, ax, ay) {
  const spot = meadowSpot(state, type, ax, ay) ?? locate(state, type, ax, ay);
  if (!spot) return null;
  return placeBuilding(state.world, type, spot.x, spot.y, true);
}

function setStores(state, stores) {
  Object.assign(state.stores, stores);
}

function holdHearth(state) {
  const hearth = state.world.buildings.find((b) => b.type === 'hearth');
  if (hearth) { hearth.built = true; hearth.lit = true; hearth.glow = 1; }
  return hearth;
}

function baseSettlement(state, grown = false) {
  const hearth = holdHearth(state);
  const shelter = raise(state, 'shelter', 9, 5);
  const storehouse = raise(state, 'storehouse', 15, 9);
  const workshop = raise(state, 'workshop', 8, 9);
  const farm = raiseOnMeadow(state, 'farm', 16, 12);
  const woodlot = raise(state, 'woodlot', 16, 3);
  const quarry = raise(state, 'quarry', 19, 14);
  const forager = raise(state, 'forager', 13, 10);
  let secondShelter = null;
  let secondHearth = null;
  let secondFarm = null;
  let secondWoodlot = null;
  if (grown) {
    secondShelter = raise(state, 'shelter', 6, 12);
    secondHearth = raise(state, 'hearth', 16, 12);
    secondFarm = raiseOnMeadow(state, 'farm', 21, 9);
    secondWoodlot = raise(state, 'woodlot', 19, 4);
  }
  return { hearth, shelter, storehouse, workshop, farm, woodlot, quarry, forager, secondShelter, secondHearth, secondFarm, secondWoodlot };
}

const WORK_INTENT = { chop: { kind: 'chop' }, forage: { kind: 'forage' }, quarry: { kind: 'quarry' } };

/** The cover: a developed Emberfall morning with the build menu open over the valley. */
function cover(state) {
  const w = state.world;
  setClock(w, 3, 0.30);
  const b = baseSettlement(state, false);
  const site = raise(state, 'shelter', 17, 7, false);
  setStores(state, { wood: 58, stone: 34, food: 52, ember: 22 });
  state.stats.peakPop = 5;
  state.stats.built = w.buildings.filter((x) => x.built).length;

  const mara = state.colonists[0];
  const tobin = state.colonists[1];
  const sela = state.colonists[2];
  const orin = state.colonists[3];
  const wick = state.colonists[4];

  const pine = freeNear(state, (t) => t.kind === 'pine' && t.wood > 0, b.woodlot ? b.woodlot.x : 17, 4);
  const bush = freeNear(state, (t) => t.kind === 'berry' && t.food > 3, 16, 10);
  const stone = freeNear(state, (t) => t.kind === 'scree' && t.stone > 0, b.quarry ? b.quarry.x : 20, 14);

  if (pine) pose(mara, pine.x, pine.y, {
    state: 'work', intent: WORK_INTENT.chop, anim: 0.08, facing: 1,
    need: { hunger: 78, warmth: 84, rest: 76 }, bubble: '+4',
  });
  if (site && site.access) pose(tobin, site.access.x, site.access.y, {
    state: 'work', intent: { kind: 'build', site }, anim: 0.42, facing: -1,
    need: { hunger: 70, warmth: 80, rest: 64 },
  });
  if (bush) pose(sela, bush.x, bush.y, {
    state: 'work', intent: WORK_INTENT.forage, anim: 0.3, facing: 1,
    need: { hunger: 74, warmth: 86, rest: 80 },
  });
  if (stone) pose(orin, stone.x, stone.y, {
    state: 'work', intent: WORK_INTENT.quarry, anim: 0.16, facing: -1,
    need: { hunger: 66, warmth: 82, rest: 72 },
  });
  const drop = b.storehouse ? { x: b.storehouse.x - 1, y: b.storehouse.y + b.storehouse.h } : { x: 14, y: 9 };
  pose(wick, drop.x, drop.y, {
    state: 'haul', intent: { kind: 'haul' }, carry: { resource: 'wood', amount: 4 },
    moving: true, facing: -1, anim: 1.2, need: { hunger: 72, warmth: 88, rest: 70 }, bubble: null,
  });

  state.selected = mara.id;
  state.hover = { x: 12, y: 10 };
  state.buildOpen = true;
  state.placing = null;
  state.speed = 2;
  state.over = null;
}

/** Winter: Deepwinter night, the cold snap biting, three at the fire and two still out. */
function winter(state) {
  const w = state.world;
  setClock(w, 13, 0.86);
  const b = baseSettlement(state, false);
  setStores(state, { wood: 21, stone: 26, food: 9, ember: 11 });
  state.stats.built = w.buildings.filter((x) => x.built).length;

  const mara = state.colonists[0];
  const tobin = state.colonists[1];
  const sela = state.colonists[2];
  const orin = state.colonists[3];
  const wick = state.colonists[4];

  const hearth = b.hearth;
  const hx = hearth ? hearth.x + 1 : 12;
  const hy = hearth ? hearth.y + 1 : 7;
  const spots = [
    { x: hx - 2, y: hy + 1 }, { x: hx + 2, y: hy + 1 }, { x: hx, y: hy + 2 },
  ];
  const warm = { hunger: 34, warmth: 38, rest: 44 };
  pose(mara, spots[0].x, spots[0].y, {
    state: 'warm', intent: { kind: 'warm', hearth }, need: warm, facing: 1, anim: 0.6,
    health: 78, bubble: 'cold',
  });
  pose(sela, spots[1].x, spots[1].y, {
    state: 'warm', intent: { kind: 'warm', hearth }, need: { ...warm, warmth: 31 }, facing: -1, anim: 1.4,
  });
  pose(orin, spots[2].x, spots[2].y, {
    state: 'warm', intent: { kind: 'warm', hearth }, need: { ...warm, hunger: 26 }, facing: 1, anim: 2.2,
  });

  const toStore = freeNear(state, (t) => t.kind === 'path' || t.kind === 'meadow', 17, 9);
  pose(wick, toStore ? toStore.x : 14, toStore ? toStore.y : 9, {
    state: 'haul', intent: { kind: 'haul' }, carry: { resource: 'wood', amount: 4 },
    need: { hunger: 40, warmth: 44, rest: 52 }, moving: true, facing: -1, anim: 3.1,
  });
  if (b.quarry) {
    pose(tobin, b.quarry.x - 1, b.quarry.y + 1, {
      state: 'walk', intent: { kind: 'goto', tile: { x: b.quarry.x - 1, y: b.quarry.y + 1 } },
      need: { hunger: 38, warmth: 36, rest: 48 }, moving: true, facing: 1, anim: 0.9,
    });
  } else {
    pose(tobin, 16, 12, { state: 'walk', moving: true, facing: 1, anim: 0.9, need: { hunger: 38, warmth: 36, rest: 48 } });
  }

  state.selected = wick.id;
  state.hover = { x: 11, y: 10 };
  state.buildOpen = false;
  state.placing = null;
  state.speed = 1;
  state.over = null;
}

/** Build: a Frost morning, a farm ghost on the plot and the price at the cursor. */
function build(state) {
  const w = state.world;
  setClock(w, 6, 0.40);
  const b = baseSettlement(state, false);
  setStores(state, { wood: 17, stone: 9, food: 33, ember: 13 });
  state.stats.built = w.buildings.filter((x) => x.built).length;

  const mara = state.colonists[0];
  const tobin = state.colonists[1];
  const sela = state.colonists[2];
  const orin = state.colonists[3];
  const wick = state.colonists[4];

  const pine = freeNear(state, (t) => t.kind === 'pine' && t.wood > 0, 17, 3);
  const bush = freeNear(state, (t) => t.kind === 'berry' && t.food > 3, 16, 10);
  const stone = freeNear(state, (t) => t.kind === 'scree' && t.stone > 0, 20, 14);
  if (pine) pose(mara, pine.x, pine.y, { state: 'work', intent: WORK_INTENT.chop, anim: 0.14, facing: 1, need: { hunger: 62, warmth: 70, rest: 66 } });
  if (bush) pose(sela, bush.x, bush.y, { state: 'work', intent: WORK_INTENT.forage, anim: 0.5, facing: 1, need: { hunger: 58, warmth: 74, rest: 60 } });
  if (stone) pose(orin, stone.x, stone.y, { state: 'work', intent: WORK_INTENT.quarry, anim: 0.24, facing: -1, need: { hunger: 66, warmth: 72, rest: 58 } });
  pose(tobin, 12, 10, { state: 'walk', moving: true, facing: 1, anim: 0.4, need: { hunger: 60, warmth: 76, rest: 62 }, intent: { kind: 'goto', tile: { x: 14, y: 10 } } });
  pose(wick, 10, 9, { state: 'walk', moving: true, facing: 1, anim: 2.0, need: { hunger: 70, warmth: 82, rest: 70 }, intent: { kind: 'stoke', hearth: b.hearth } });

  state.selected = tobin.id;
  state.hover = { x: 18, y: 12 };
  state.buildOpen = true;
  state.placing = 'farm';
  state.speed = 1;
  state.over = null;
}

/** Thaw: day eighteen, the settlement grown, the stream open, the folk in good heart. */
function thaw(state) {
  const w = state.world;
  setClock(w, 18, 0.34);
  const b = baseSettlement(state, true);
  setStores(state, { wood: 72, stone: 58, food: 64, ember: 31 });
  state.stats.peakPop = 5;
  state.stats.built = w.buildings.filter((x) => x.built).length;

  const mara = state.colonists[0];
  const tobin = state.colonists[1];
  const sela = state.colonists[2];
  const orin = state.colonists[3];
  const wick = state.colonists[4];

  const pine = freeNear(state, (t) => t.kind === 'pine' && t.wood > 0, 18, 3);
  const bush = freeNear(state, (t) => t.kind === 'berry' && t.food > 3, 16, 10);
  const stone = freeNear(state, (t) => t.kind === 'scree' && t.stone > 0, 20, 14);
  if (pine) pose(mara, pine.x, pine.y, { state: 'work', intent: WORK_INTENT.chop, anim: 0.2, facing: 1, need: { hunger: 84, warmth: 88, rest: 78 }, bubble: '+6' });
  if (bush) pose(sela, bush.x, bush.y, { state: 'work', intent: WORK_INTENT.forage, anim: 0.7, facing: -1, need: { hunger: 80, warmth: 86, rest: 82 } });
  if (stone) pose(orin, stone.x, stone.y, { state: 'work', intent: WORK_INTENT.quarry, anim: 0.1, facing: -1, need: { hunger: 76, warmth: 84, rest: 74 } });
  const h2 = b.secondHearth;
  const drop = b.storehouse ? { x: b.storehouse.x, y: b.storehouse.y + b.storehouse.h } : { x: 14, y: 10 };
  pose(wick, drop.x, drop.y, { state: 'haul', intent: { kind: 'haul' }, carry: { resource: 'food', amount: 6 }, moving: true, facing: 1, anim: 1.6, need: { hunger: 82, warmth: 90, rest: 80 } });
  pose(tobin, h2 ? h2.x - 1 : 16, h2 ? h2.y + 3 : 15, { state: 'work', intent: { kind: 'stoke', hearth: h2 }, anim: 0.55, facing: 1, need: { hunger: 78, warmth: 86, rest: 72 }, bubble: 'raised!' });

  state.selected = tobin.id;
  state.hover = { x: 16, y: 11 };
  state.buildOpen = false;
  state.placing = null;
  state.speed = 3;
  state.over = null;
}

export function stageShot(name, state, step) {
  if (name === 'winter') winter(state);
  else if (name === 'build') build(state);
  else if (name === 'thaw') thaw(state);
  else cover(state);
  state.shotMode = true;
  // The scene is posed, not played: no simulation step runs, so a capture is exactly this frame.
  for (const c of state.colonists) { c.path = []; c.moving = c.state === 'walk' || c.state === 'haul'; }
  return name;
}

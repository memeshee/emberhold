// The valley itself: the plot grid, what stands on each plot, the clock of days and seasons, and
// the short paths the folk walk. Nothing here draws; render.js reads what this module builds.
import {
  DAYS, DAYS_PER_SEASON, DAY_SECONDS, EVENTS, GRID, MAP_LAYOUT, PLOT_YIELD, SEASONS, TILE_KIND, BUILDINGS,
} from './config.js';
import { clamp, makeRng, noise2, smoothstep } from './random.js';

/** The season a day falls in: five days each, Emberfall first. */
export function seasonOf(day) {
  const index = clamp(Math.floor((day - 1) / DAYS_PER_SEASON), 0, SEASONS.length - 1);
  return SEASONS[index];
}

export function seasonIndex(day) {
  return clamp(Math.floor((day - 1) / DAYS_PER_SEASON), 0, SEASONS.length - 1);
}

/** How much of the scene is night: 0 at noon, 1 in the dead of night, soft at dawn and dusk. */
export function nightFactor(dayT) {
  if (dayT < 0.06) return 1 - smoothstep(0, 0.06, dayT);
  if (dayT < 0.60) return 0;
  if (dayT < 0.80) return smoothstep(0.60, 0.80, dayT);
  return 1;
}

/** True while the hearths must be fed: the fire runs from dusk to dawn. */
export function isNight(dayT) {
  return nightFactor(dayT) > 0.45;
}

/** The hour a child would call it, from the day fraction. */
export function clockLabel(dayT) {
  const hours = (dayT * 24 + 6) % 24;
  const h = Math.floor(hours);
  const m = Math.floor((hours - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** Build the grid: one plain object per plot, its kind and what it still holds. */
export function makeTiles(seed) {
  const tiles = [];
  for (let y = 0; y < GRID.rows; y += 1) {
    const row = [];
    for (let x = 0; x < GRID.cols; x += 1) {
      const ch = MAP_LAYOUT[y][x];
      const kind = { '.': 'meadow', ',': 'heather', '=': 'path', p: 'pine', s: 'scree', b: 'berry', r: 'rock', '~': 'stream', H: 'hearth' }[ch] ?? 'meadow';
      const yieldHere = PLOT_YIELD[kind] ?? {};
      row.push({
        x, y, kind, variant: noise2(seed, x, y),
        wood: yieldHere.wood ?? 0,
        food: yieldHere.food ?? 0,
        foodMax: yieldHere.foodMax ?? 0,
        stone: yieldHere.stone ?? 0,
        building: null,
        marked: false,
      });
    }
    tiles.push(row);
  }
  return tiles;
}

/** A fresh world: the grid, the empty lists, and the clock at the first morning. */
export function makeWorld(seed = 1) {
  const world = {
    seed,
    rng: makeRng(seed * 7919 + 13),
    tiles: makeTiles(seed),
    buildings: [],
    nextBuildingId: 1,
    day: 1,
    dayT: 0.18,
    elapsed: 0,
    events: EVENTS.map((e) => ({ ...e, started: false, ended: false, warned: false })),
    activeEvent: null,
    banner: null,
  };
  world.tiles[GRID.rows - 1][0].kind = 'stream';
  return world;
}

export function tileAt(world, x, y) {
  if (x < 0 || y < 0 || x >= GRID.cols || y >= GRID.rows) return null;
  return world.tiles[y][x];
}

export function buildingAt(world, x, y) {
  const tile = tileAt(world, x, y);
  return tile ? tile.building : null;
}

/** A plot can take a building of this type only if every tile under its footprint agrees. */
export function canPlace(world, type, tx, ty) {
  const def = BUILDINGS[type];
  if (!def) return { ok: false, why: 'Unknown building' };
  for (let y = ty; y < ty + def.h; y += 1) {
    for (let x = tx; x < tx + def.w; x += 1) {
      const tile = tileAt(world, x, y);
      if (!tile) return { ok: false, why: 'Outside the valley' };
      if (tile.building) return { ok: false, why: 'That plot is taken' };
      if (type === 'quarry') {
        if (tile.kind !== 'scree') return { ok: false, why: 'A quarry needs scree under it' };
        continue;
      }
      if (type === 'woodlot' && tile.kind === 'pine') continue;
      if (!TILE_KIND[tile.kind].build) return { ok: false, why: `Cannot build on ${TILE_KIND[tile.kind].name.toLowerCase()}` };
    }
  }
  return { ok: true, why: '' };
}

/** Put a building on the grid. It starts as a site unless `built` is true. */
export function placeBuilding(world, type, tx, ty, built = false) {
  const def = BUILDINGS[type];
  const building = {
    id: world.nextBuildingId++, type, x: tx, y: ty, w: def.w, h: def.h,
    built, progress: built ? 1 : 0, workDone: 0, work: def.work,
    warmth: type === 'hearth', lit: built && type === 'hearth',
    access: null, justBuilt: 0,
  };
  for (let y = ty; y < ty + def.h; y += 1) {
    for (let x = tx; x < tx + def.w; x += 1) {
      world.tiles[y][x].building = building;
      if (type === 'woodlot') world.tiles[y][x].wood = 0;
    }
  }
  building.access = accessTile(world, building);
  world.buildings.push(building);
  return building;
}

/** The walkable plot beside a building that a worker stands on to use it. */
export function accessTile(world, building) {
  const cx = building.x + (building.w - 1) / 2;
  const cy = building.y + (building.h - 1) / 2;
  let best = null;
  let bestD = Infinity;
  for (let y = building.y - 1; y <= building.y + building.h; y += 1) {
    for (let x = building.x - 1; x <= building.x + building.w; x += 1) {
      const inside = x >= building.x && x < building.x + building.w && y >= building.y && y < building.y + building.h;
      if (inside) continue;
      const tile = tileAt(world, x, y);
      if (!tile || !TILE_KIND[tile.kind].walk || tile.building) continue;
      const d = Math.abs(x - cx) + Math.abs(y - cy);
      if (d < bestD) { bestD = d; best = { x, y }; }
    }
  }
  return best;
}

export function removeBuilding(world, building) {
  for (let y = building.y; y < building.y + building.h; y += 1) {
    for (let x = building.x; x < building.x + building.w; x += 1) {
      world.tiles[y][x].building = null;
    }
  }
  const i = world.buildings.indexOf(building);
  if (i >= 0) world.buildings.splice(i, 1);
}

export function buildingsOf(world, type) {
  return world.buildings.filter((b) => b.type === type && b.built);
}

export function countBuilt(world) {
  return world.buildings.filter((b) => b.built).length;
}

/** True when a plot can be walked on: meadow ground, forest floor, not water, rock or a wall. */
export function walkable(world, x, y) {
  const tile = tileAt(world, x, y);
  if (!tile) return false;
  if (tile.building) return false;
  return TILE_KIND[tile.kind].walk;
}

/** The nearest walkable plot to a target, searched in rings; the target itself when it is open. */
export function nearestOpen(world, x, y, maxRadius = 4) {
  if (walkable(world, x, y)) return { x, y };
  for (let r = 1; r <= maxRadius; r += 1) {
    for (let dy = -r; dy <= r; dy += 1) {
      for (let dx = -r; dx <= r; dx += 1) {
        if (Math.abs(dx) + Math.abs(dy) !== r) continue;
        if (walkable(world, x + dx, y + dy)) return { x: x + dx, y: y + dy };
      }
    }
  }
  return null;
}

/** Shortest walk over open plots, breadth first. Returns plots from start to goal, or null. */
export function findPath(world, from, to) {
  if (!from || !to) return null;
  const startX = Math.round(from.x);
  const startY = Math.round(from.y);
  const goalX = Math.round(to.x);
  const goalY = Math.round(to.y);
  if (startX === goalX && startY === goalY) return [{ x: goalX, y: goalY }];
  if (!walkable(world, goalX, goalY)) return null;
  const w = GRID.cols;
  const key = (x, y) => y * w + x;
  const seen = new Uint8Array(GRID.cols * GRID.rows);
  const prev = new Int16Array(GRID.cols * GRID.rows).fill(-1);
  const queue = [key(startX, startY)];
  seen[key(startX, startY)] = 1;
  const goal = key(goalX, goalY);
  let head = 0;
  const steps = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  while (head < queue.length) {
    const node = queue[head++];
    if (node === goal) break;
    const nx = node % w;
    const ny = (node - nx) / w;
    for (const [dx, dy] of steps) {
      const x = nx + dx;
      const y = ny + dy;
      if (!walkable(world, x, y)) continue;
      const k = key(x, y);
      if (seen[k]) continue;
      seen[k] = 1;
      prev[k] = node;
      queue.push(k);
    }
  }
  if (!seen[goal]) return null;
  const path = [];
  let node = goal;
  while (node !== -1) {
    const x = node % w;
    path.push({ x, y: (node - x) / w });
    if (node === key(startX, startY)) break;
    node = prev[node];
  }
  return path.reverse();
}

/** Every plot within `radius` of a building's centre, building tiles included. */
export function plotsNear(world, building, radius) {
  const out = [];
  const cx = building.x + (building.w - 1) / 2;
  const cy = building.y + (building.h - 1) / 2;
  for (let y = Math.floor(cy - radius); y <= Math.ceil(cy + radius); y += 1) {
    for (let x = Math.floor(cx - radius); x <= Math.ceil(cx + radius); x += 1) {
      const tile = tileAt(world, x, y);
      if (!tile) continue;
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy <= radius * radius) out.push(tile);
    }
  }
  return out;
}

/** True when a plot stands inside a lit hearth's warm ring. */
export function warmedBy(world, x, y) {
  for (const b of world.buildings) {
    if (b.type !== 'hearth' || !b.built || !b.lit) continue;
    const cx = b.x + (b.w - 1) / 2;
    const cy = b.y + (b.h - 1) / 2;
    const r = b.warmRadius ?? 5.4;
    const dx = x - cx;
    const dy = y - cy;
    if (dx * dx + dy * dy <= r * r) return b;
  }
  return null;
}

/** The nearest plot of a kind that still holds something, by walking distance in plots. */
export function findPlot(world, filter, from) {
  let best = null;
  let bestD = Infinity;
  for (let y = 0; y < GRID.rows; y += 1) {
    for (let x = 0; x < GRID.cols; x += 1) {
      const tile = world.tiles[y][x];
      if (!filter(tile)) continue;
      const d = from ? Math.abs(x - from.x) + Math.abs(y - from.y) : 0;
      if (d < bestD) { bestD = d; best = tile; }
    }
  }
  return best;
}

/** Step the clock. Returns the list of things that happened: day turns, season turns, events. */
export function advanceClock(world, dt) {
  const notes = [];
  world.elapsed += dt;
  let remaining = dt / DAY_SECONDS;
  let guard = 0;
  while (remaining > 0 && guard < 8) {
    guard += 1;
    const dayBefore = world.day;
    world.dayT += remaining;
    remaining = 0;
    if (world.dayT >= 1) {
      world.dayT -= 1;
      world.day += 1;
      notes.push({ kind: 'day', day: world.day });
      if (world.day > DAYS) {
        world.day = DAYS;
        world.dayT = 0.999;
        notes.push({ kind: 'end' });
        remaining = 0;
      }
      if (seasonIndex(dayBefore) !== seasonIndex(world.day)) notes.push({ kind: 'season', season: seasonOf(world.day) });
    }
  }
  for (const event of world.events) {
    if (event.started && !event.ended && world.day >= event.day + event.span) {
      event.ended = true;
      notes.push({ kind: 'event-end', event });
    }
    if (!event.started && world.day >= event.day) {
      event.started = true;
      notes.push({ kind: 'event-start', event });
    }
  }
  return notes;
}

/** The event that is biting today, if any. */
export function activeEvent(world) {
  return world.events.find((e) => e.started && !e.ended) ?? null;
}

/** The event forecast for the next two days: the banner the player plans by. */
export function forecast(world) {
  for (const e of world.events) {
    if (e.started) continue;
    const away = e.day - world.day;
    if (away >= 1 && away <= 2) return { event: e, away };
  }
  return null;
}

// Emberhold's front door: it builds the valley, starts the five hearthfolk, runs the clock at a
// fixed step so every seed plays the same, reads the notes the other modules leave behind, and
// hands the frame to the renderer and the panel. Nothing else owns the game loop.
import {
  BUILDINGS, COLONISTS, ECONOMY, GRID, SPEEDS,
} from './config.js';
import { makeWorld, advanceClock, placeBuilding, canPlace, seasonOf } from './world.js';
import { makeColonists, updateNeeds, storeTarget } from './colonists.js';
import { tickJobs } from './jobs.js';
import { makeStores, spend, canAfford, give, tickEconomy, score, costLabel } from './economy.js';
import { initRenderer, render, updateParticles, setSeed } from './render.js';
import { initUI, syncUI, showToast } from './ui.js';
import { initInput } from './input.js';
import {
  initAudio, playChime, playPlace, playSelect, playOrder, playError, playDawn, playDeath, playChop,
} from './audio.js';
import { stageShot } from './shots.js';

const STEP = 1 / 60;
const canvas = document.getElementById('game');

export const state = {
  seed: 1,
  world: null,
  colonists: [],
  stores: makeStores(),
  stats: { peakPop: 5, deaths: 0, built: 0, days: 0 },
  notes: [],
  deliveries: [],
  particles: [],
  selected: null,
  hover: null,
  placing: null,
  buildOpen: false,
  speed: 1,
  lastSpeed: 1,
  pointer: { x: 0, y: 0, inPanel: false },
  time: 0,
  over: null,
  endless: false,
  shotMode: false,
  showHelp: false,
  ui: null,
  accumulator: 0,
  toastCooldown: 0,
};

let builtHearth = null;

/** A fresh valley. The same seed always lays the same plots and the same weather. */
export function resetGame(seed = 1) {
  state.seed = seed;
  setSeed(seed);
  state.world = makeWorld(seed);
  state.colonists = makeColonists(state.world);
  state.stores = makeStores();
  state.stats = { peakPop: 5, deaths: 0, built: 0, days: 0 };
  state.notes = [];
  state.deliveries = [];
  state.particles = [];
  state.selected = state.colonists[0]?.id ?? null;
  state.hover = null;
  state.placing = null;
  state.buildOpen = false;
  state.speed = 1;
  state.lastSpeed = 1;
  state.time = 0;
  state.over = null;
  state.endless = false;
  state.shotMode = false;
  state.accumulator = 0;
  builtHearth = placeBuilding(state.world, 'hearth', 11, 6, true);
  builtHearth.lit = true;
  builtHearth.glow = 1;
  state.stats.built = 1;
  state.world.dayT = 0.2;
  return state;
}

/** Try to raise a building: the cost first, then the ground. */
export function tryPlace(type, tx, ty) {
  const def = BUILDINGS[type];
  if (!def) return { ok: false, why: 'Unknown building' };
  if (!canAfford(state, def.cost)) return { ok: false, why: `Not enough: ${costLabel(def.cost)}` };
  const check = canPlace(state.world, type, tx, ty);
  if (!check.ok) return { ok: false, why: check.why };
  spend(state, def.cost);
  placeBuilding(state.world, type, tx, ty, false);
  playPlace();
  showToast(state, `${def.name} sited — the crew will raise it`, 'good');
  return { ok: true };
}

function announceNote(note) {
  if (note.kind === 'built') {
    playChime();
    state.stats.built = state.world.buildings.filter((b) => b.built).length;
    showToast(state, `${BUILDINGS[note.building.type].name} stands`, 'good');
    for (let i = 0; i < 14; i += 1) {
      state.particles.push({
        kind: 'dust', x: (note.building.x + note.building.w / 2) * GRID.tile,
        y: (note.building.y + note.building.h) * GRID.tile,
        vx: (state.world.rng() - 0.5) * 26, vy: -8 - state.world.rng() * 16,
        life: 0.5 + state.world.rng() * 0.5, maxLife: 1, size: 3 + state.world.rng() * 3,
      });
    }
  } else if (note.kind === 'death') {
    playDeath();
    state.stats.deaths += 1;
    showToast(state, `${note.colonist.name} is lost to the frost`, 'bad');
  } else if (note.kind === 'season') {
    showToast(state, `${note.season.name} — ${note.season.blurb}`, '');
  } else if (note.kind === 'event-start') {
    showToast(state, `${note.event.name}: ${note.event.text}`, 'bad');
  } else if (note.kind === 'day') {
    if (note.day === 5 || note.day === 10 || note.day === 15) playDawn();
  } else if (note.kind === 'harvest') {
    if (note.resource === 'wood') playChop();
  }
}

function endGame(win) {
  if (state.over) return;
  const living = state.colonists.filter((c) => !c.dead).length;
  const s = score(state);
  state.over = {
    win,
    sub: win
      ? `Twenty days kept, ${living} of the five still at the fire. The stream is open and the valley is yours.`
      : `The last of the hearthfolk is gone on day ${state.world.day}. ${state.stats.deaths} were lost to the frost.`,
    stats: [
      { k: 'Days held', v: String(s.days) },
      { k: 'Peak folk', v: String(state.stats.peakPop) },
      { k: 'Roofs raised', v: String(s.built) },
      { k: 'Stores left', v: String(s.resources) },
    ],
    score: s.total,
    line: `${s.days} days · ${state.stats.peakPop} folk · ${s.built} roofs`,
  };
  if (win) playChime();
  else playDeath();
}

/** One fixed step of the whole colony. Everything that changes, changes here. */
export function step(dt) {
  if (state.over) return;
  const world = state.world;
  for (const c of state.colonists) {
    if (!c.dead) updateNeeds(state, c, dt);
  }
  const clockNotes = advanceClock(world, dt);
  tickJobs(state, dt);

  for (const d of state.deliveries) {
    const took = give(state, d.resource, d.amount);
    if (took <= 0 && d.amount > 0) {
      if (state.toastCooldown <= 0) {
        showToast(state, 'The store is full — build shelves', 'bad');
        state.toastCooldown = 6;
      }
    }
  }
  state.deliveries.length = 0;
  tickEconomy(state, dt);

  for (const note of state.notes) announceNote(note);
  state.notes.length = 0;
  for (const note of clockNotes) {
    if (note.kind === 'end') {
      const living = state.colonists.filter((c) => !c.dead).length;
      if (world.endless) continue;
      endGame(living >= 2);
    } else announceNote(note);
  }
  state.toastCooldown = Math.max(0, state.toastCooldown - dt);

  const living = state.colonists.filter((c) => !c.dead).length;
  state.stats.peakPop = Math.max(state.stats.peakPop, living);
  if (living === 0) endGame(false);
}

function simulate(dt) {
  state.accumulator += dt;
  let guard = 0;
  while (state.accumulator >= STEP && guard < 8) {
    step(STEP);
    state.accumulator -= STEP;
    guard += 1;
  }
  if (guard >= 8) state.accumulator = 0;
}

// ---------------------------------------------------------------- boot

function boot() {
  initRenderer(canvas);
  const params = new URLSearchParams(location.search);
  const seed = Number(params.get('seed') ?? 1) || 1;
  resetGame(seed);
  state.pointer = { x: 640, y: 360, inPanel: false };
  initUI(state, {
    onSelect: (name) => {
      const c = state.colonists.find((x) => x.name === name);
      if (c && !c.dead) { state.selected = c.id; playSelect(); }
    },
    onSpeed: (speed) => {
      state.speed = speed;
      if (speed > 0) state.lastSpeed = speed;
      initAudio();
    },
    onPick: (type) => {
      state.placing = type;
      state.buildOpen = true;
      playSelect();
    },
    onCloseBuild: () => { state.buildOpen = false; state.placing = null; },
    onPlace: (type, x, y) => tryPlace(type, x, y),
    onToast: (text, tone) => showToast(state, text, tone),
    onSelectSound: () => playSelect(),
    onOrderSound: () => playOrder(),
    onInspect: () => {},
    onRestart: () => {
      if (state.over && state.over.win) {
        state.world.endless = true;
        state.over = null;
        showToast(state, 'The Thaw goes on — keep the hearth', 'good');
      } else {
        resetGame(state.seed);
      }
    },
  });
  initInput(state, canvas, {
    onPlace: tryPlace,
    onToast: (text, tone) => showToast(state, text, tone),
    onSelectSound: () => playSelect(),
    onOrderSound: () => playOrder(),
    onInspect: () => {},
  });
  canvas.addEventListener('pointerdown', () => initAudio(), { once: true });

  const shot = params.get('shot');
  if (shot) {
    stageShot(shot, state, step);
    state.shotMode = true;
  }

  let last = performance.now();
  function frame(now) {
    const real = Math.min(0.06, Math.max(0, (now - last) / 1000));
    last = now;
    if (!state.shotMode && !state.over && state.speed > 0) {
      simulate(real * state.speed);
      state.time += real * state.speed;
    } else if (!state.shotMode && state.over) {
      state.time += real * 0.25;
    }
    updateParticles(state, real, state.time);
    render(state, state.time);
    syncUI(state, real);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  document.documentElement.dataset.ready = '1';
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}

export { GRID, SPEEDS, COLONISTS, storeTarget, seasonOf };

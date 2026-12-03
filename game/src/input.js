// Mouse and keys: hover a plot, click a face, place a building, send a colonist with a right click.
// The map answers every pointer move — that answer is half the feel of the game.
import { BUILDINGS, GRID } from './config.js';
import { tileFromScreen, screenOfTile } from './render.js';

export function initInput(state, canvas, handlers) {
  const pointer = state.pointer ?? { x: 0, y: 0, inPanel: false };
  state.pointer = pointer;

  function localPoint(event) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = 1280 / rect.width;
    const scaleY = 720 / rect.height;
    pointer.moved = true;
    return { x: (event.clientX - rect.left) * scaleX, y: (event.clientY - rect.top) * scaleY };
  }

  function updateHover(event) {
    const p = localPoint(event);
    pointer.x = p.x;
    pointer.y = p.y;
    state.hover = tileFromScreen(p.x, p.y);
  }

  canvas.addEventListener('mousemove', (event) => {
    updateHover(event);
    const p = state.pointer;
    const hit = colonistAt(state, p.x, p.y);
    canvas.style.cursor = state.placing ? 'copy' : hit ? 'pointer' : 'default';
  });

  canvas.addEventListener('mouseleave', () => {
    state.hover = null;
  });

  canvas.addEventListener('mousedown', (event) => {
    if (event.button !== 0) return;
    updateHover(event);
    const p = state.pointer;
    const hit = colonistAt(state, p.x, p.y);
    if (state.placing) {
      if (!state.hover) return;
      const result = handlers.onPlace(state.placing, state.hover.x, state.hover.y);
      if (result && result.ok) {
        if (!event.shiftKey) state.placing = null;
      } else if (result) {
        handlers.onToast(result.why, 'bad');
      }
      return;
    }
    if (hit) {
      state.selected = state.selected === hit.id ? null : hit.id;
      handlers.onSelectSound();
      return;
    }
    if (state.hover) {
      const tile = state.world.tiles[state.hover.y][state.hover.x];
      if (tile.building) {
        handlers.onInspect(tile.building);
        return;
      }
    }
    state.selected = null;
  });

  canvas.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    if (state.placing) {
      state.placing = null;
      return;
    }
    const p = localPoint(event);
    const tile = tileFromScreen(p.x, p.y);
    if (!tile || !state.selected) return;
    const c = state.colonists.find((x) => x.id === state.selected);
    if (!c || c.dead) return;
    const plot = state.world.tiles[tile.y][tile.x];
    if (plot.building) c.order = { building: plot.building };
    else c.order = { tile: { x: tile.x, y: tile.y } };
    c.intent = null;
    c.path = [];
    c.state = 'walk';
    handlers.onOrderSound();
    handlers.onToast(`${c.name} → ${plotName(plot)}`, '');
  });

  window.addEventListener('keydown', (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const key = event.key.toLowerCase();
    if (key === 'b') {
      state.buildOpen = !state.buildOpen;
      if (!state.buildOpen) state.placing = null;
      event.preventDefault();
    } else if (key === 'escape') {
      if (state.placing) state.placing = null;
      else if (state.buildOpen) state.buildOpen = false;
      else state.selected = null;
    } else if (key === ' ') {
      state.speed = state.speed === 0 ? (state.lastSpeed || 1) : 0;
      if (state.speed !== 0) state.lastSpeed = state.speed;
      event.preventDefault();
    } else if (key === '1') state.speed = 1;
    else if (key === '2') state.speed = 2;
    else if (key === '3') state.speed = 3;
    else if (key === 'tab') {
      const living = state.colonists.filter((c) => !c.dead);
      if (living.length === 0) return;
      const index = living.findIndex((c) => c.id === state.selected);
      state.selected = living[(index + 1) % living.length].id;
      event.preventDefault();
    } else if (key === '?') {
      state.showHelp = !state.showHelp;
    }
  });

  window.addEventListener('blur', () => {
    state.hover = null;
  });
}

function plotName(tile) {
  const names = {
    meadow: 'meadow', heather: 'heather', path: 'path', pine: 'pines', scree: 'scree',
    berry: 'berry bushes', rock: 'rock', stream: 'stream', hearth: 'the hearth ring',
  };
  if (tile.building) return BUILDINGS[tile.building.type].name;
  return names[tile.kind] ?? 'plot';
}

function colonistAt(state, sx, sy) {
  let best = null;
  let bestD = 22;
  for (const c of state.colonists) {
    if (c.dead) continue;
    const p = screenOfTile(c.x, c.y);
    const fx = p.x;
    const fy = p.y + 8;
    const d = Math.hypot(sx - fx, sy - fy);
    if (d < bestD) { bestD = d; best = c; }
  }
  return best;
}

/** Screen position of the plot under the pointer, for anything that needs to draw there. */
export function plotScreen(state) {
  if (!state.hover) return null;
  return screenOfTile(state.hover.x, state.hover.y);
}

export { GRID };

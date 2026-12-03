// Everything you see: the valley painted tile by tile, the buildings drawn as shapes you can read
// at a glance, the hearthfolk with their cloaks and tools, the ember glow and the winter dark.
// No images, no fonts — only canvas paths and the palette in config.js.
import { BUILDINGS, COLORS, FRAME, GRID, SEASONS } from './config.js';
import { seasonIndex, seasonOf, nightFactor } from './world.js';
import { hash2, noise2, clamp, smoothstep } from './random.js';
import { hearthNear } from './colonists.js';

const T = GRID.tile;
let canvas = null;
let ctx = null;
let cache = null;
let cacheCtx = null;
let lightCanvas = null;
let lightCtx = null;
let cachedSeason = -1;
let seed = 1;
let nowT = 0;

export function initRenderer(theCanvas) {
  canvas = theCanvas;
  ctx = canvas.getContext('2d');
  cache = document.createElement('canvas');
  cache.width = FRAME.w;
  cache.height = FRAME.h;
  cacheCtx = cache.getContext('2d');
  lightCanvas = document.createElement('canvas');
  lightCanvas.width = 1280;
  lightCanvas.height = 720;
  lightCtx = lightCanvas.getContext('2d');
}

export function setSeed(value) {
  seed = value;
}

export function tileFromScreen(sx, sy) {
  const x = Math.floor((sx - FRAME.x) / T);
  const y = Math.floor((sy - FRAME.y) / T);
  if (x < 0 || y < 0 || x >= GRID.cols || y >= GRID.rows) return null;
  return { x, y };
}

export function screenOfTile(tx, ty) {
  return { x: FRAME.x + tx * T + T / 2, y: FRAME.y + ty * T + T / 2 };
}

function roundRect(c, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + rr, y);
  c.arcTo(x + w, y, x + w, y + h, rr);
  c.arcTo(x + w, y + h, x, y + h, rr);
  c.arcTo(x, y + h, x, y, rr);
  c.arcTo(x, y, x + w, y, rr);
  c.closePath();
}

function ellipse(c, x, y, rx, ry, fill) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fillStyle = fill;
  c.fill();
}

// ---------------------------------------------------------------- terrain

const GROUND = {
  meadow: '#687d4e',
  heather: '#6e674f',
  path: '#806c51',
  pine: '#445839',
  scree: '#82878f',
  berry: '#5b6e44',
  rock: '#686d75',
  stream: '#335877',
  hearth: '#7a7364',
};

function blend(hexA, hexB, t) {
  const a = parseInt(hexA.slice(1), 16);
  const b = parseInt(hexB.slice(1), 16);
  const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
  const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
  const r = Math.round(ar + (br - ar) * t);
  const g = Math.round(ag + (bg - ag) * t);
  const bl = Math.round(ab + (bb - ab) * t);
  return `rgb(${r},${g},${bl})`;
}

function drawPine(c, px, py, variant, snow) {
  const r = hash2(seed, px, py);
  const height = 26 + (r % 11);
  const baseX = px + T * 0.5 + ((r >> 3) % 7) - 3;
  const baseY = py + T * 0.82;
  ellipse(c, baseX + 2, baseY + 1, 11, 3.5, 'rgba(8,14,10,0.32)');
  c.fillStyle = '#3a2a1d';
  c.fillRect(baseX - 1.6, baseY - 9, 3.2, 10);
  const tones = ['#2f4a34', '#37553a', '#2a4230'];
  for (let i = 0; i < 3; i += 1) {
    const w = 13 - i * 3;
    const y = baseY - 7 - i * (height / 4.2);
    c.beginPath();
    c.moveTo(baseX, y - height / 2.6);
    c.lineTo(baseX - w, y);
    c.lineTo(baseX + w, y);
    c.closePath();
    c.fillStyle = tones[i % tones.length];
    c.fill();
  }
  if (snow > 0) {
    c.globalAlpha = 0.5 * snow;
    c.fillStyle = '#e8eef7';
    c.beginPath();
    c.moveTo(baseX, baseY - 9 - height * 0.85);
    c.lineTo(baseX - 5, baseY - 9 - height * 0.5);
    c.lineTo(baseX + 5, baseY - 9 - height * 0.5);
    c.closePath();
    c.fill();
    c.globalAlpha = 1;
  }
}

function drawBush(c, px, py, variant, snow) {
  const cx = px + T / 2;
  const cy = py + T * 0.58;
  ellipse(c, cx + 1, cy + 9, 12, 4, 'rgba(10,16,10,0.28)');
  const g = ['#425f38', '#4d6c40', '#38522f'];
  for (let i = 0; i < 4; i += 1) {
    const a = (variant * 9 + i * 1.7) % 6.283;
    ellipse(c, cx + Math.cos(a) * 7, cy + Math.sin(a) * 4 + 2, 8.5, 7, g[i % 3]);
  }
  if (snow > 0.4) {
    c.globalAlpha = 0.35 * snow;
    ellipse(c, cx, cy - 4, 10, 3.5, '#e8eef7');
    c.globalAlpha = 1;
  }
}

function drawRock(c, px, py, variant) {
  const cx = px + T / 2;
  const cy = py + T * 0.62;
  ellipse(c, cx + 2, cy + 8, 13, 4, 'rgba(8,10,14,0.3)');
  c.beginPath();
  c.moveTo(cx - 13, cy + 7);
  c.lineTo(cx - 9, cy - 7);
  c.lineTo(cx - 1, cy - 12);
  c.lineTo(cx + 10, cy - 5);
  c.lineTo(cx + 12, cy + 7);
  c.closePath();
  c.fillStyle = '#6b7078';
  c.fill();
  c.beginPath();
  c.moveTo(cx - 9, cy - 7);
  c.lineTo(cx - 1, cy - 12);
  c.lineTo(cx + 2, cy + 2);
  c.lineTo(cx - 7, cy + 3);
  c.closePath();
  c.fillStyle = '#7f858d';
  c.fill();
}

function drawScree(c, px, py, variant) {
  for (let i = 0; i < 7; i += 1) {
    const n = noise2(seed + i * 31, px, py);
    const x = px + 4 + n * (T - 8);
    const y = py + 6 + ((n * 97) % 1) * (T - 12);
    const r = 1 + ((n * 13) % 1) * 2.2;
    c.fillStyle = n > 0.55 ? '#8b9099' : '#5f646c';
    c.beginPath();
    c.arc(x, y, r, 0, 6.283);
    c.fill();
  }
}

function drawTufts(c, px, py, variant) {
  const n = 2 + Math.floor(variant * 3);
  for (let i = 0; i < n; i += 1) {
    const h = noise2(seed + 7, px + i, py);
    const x = px + 5 + ((h * 71) % 1) * (T - 10);
    const y = py + 8 + ((h * 37) % 1) * (T - 14);
    c.strokeStyle = h > 0.6 ? '#748a56' : '#65794c';
    c.lineWidth = 1.2;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x - 2, y - 4 - h * 3);
    c.moveTo(x, y);
    c.lineTo(x + 2, y - 3 - h * 4);
    c.stroke();
  }
  if (variant > 0.82) {
    for (let i = 0; i < 3; i += 1) {
      c.fillStyle = i % 2 ? '#8a6d94' : '#7d5f88';
      c.beginPath();
      c.arc(px + 8 + i * 8, py + 12 + (i % 2) * 6, 1.8, 0, 6.283);
      c.fill();
    }
  }
}

function drawWater(c, px, py, variant) {
  c.fillStyle = '#2b4a66';
  c.fillRect(px, py, T, T);
  c.fillStyle = 'rgba(80,130,170,0.22)';
  const y = py + 10 + variant * 12;
  c.fillRect(px + 4, y, T - 8, 2);
  c.fillRect(px + 10, y + 11, T - 20, 1.5);
}

function drawFlagstones(c, px, py, variant) {
  c.fillStyle = '#6a6356';
  c.fillRect(px, py, T, T);
  for (let i = 0; i < 3; i += 1) {
    const n = noise2(seed + 3 + i, px, py);
    c.fillStyle = i % 2 ? '#726b5d' : '#615a4e';
    const w = 8 + n * 10;
    const h = 7 + ((n * 53) % 1) * 9;
    c.fillRect(px + 3 + ((n * 29) % 1) * (T - w - 6), py + 3 + ((n * 17) % 1) * (T - h - 6), w, h);
  }
}

function paintTerrain(state) {
  const season = seasonOf(state.world.day);
  const snow = season.snow;
  const c = cacheCtx;
  c.clearRect(0, 0, FRAME.w, FRAME.h);
  for (let y = 0; y < GRID.rows; y += 1) {
    for (let x = 0; x < GRID.cols; x += 1) {
      const tile = state.world.tiles[y][x];
      const px = x * T;
      const py = y * T;
      const variant = tile.variant;
      let base = GROUND[tile.kind] ?? GROUND.meadow;
      const jitter = (variant - 0.5) * 0.09;
      base = blend(base, variant > 0.5 ? '#8fa06a' : '#26301f', Math.abs(jitter) + 0.02);
      if (snow > 0) {
        const snowGround = tile.kind === 'pine' ? 0.22 : tile.kind === 'stream' ? 0.06 : 0.82;
        base = blend(base, '#dfe7f2', snow * snowGround * (0.75 + variant * 0.35));
      }
      c.fillStyle = base;
      c.fillRect(px, py, T, T);
      if (tile.kind === 'pine') drawPine(c, px, py, variant, snow);
      else if (tile.kind === 'berry') drawBush(c, px, py, variant, snow);
      else if (tile.kind === 'rock') drawRock(c, px, py, variant);
      else if (tile.kind === 'scree') drawScree(c, px, py, variant);
      else if (tile.kind === 'hearth') drawFlagstones(c, px, py, variant);
      else if (tile.kind === 'stream') drawWater(c, px, py, variant);
      else if (tile.kind === 'path') {
        c.fillStyle = 'rgba(120,100,72,0.35)';
        c.fillRect(px + 5, py + 6, T - 10, T - 12);
        drawTufts(c, px, py, variant * 0.4);
      } else drawTufts(c, px, py, variant);
    }
  }
  cachedSeason = seasonIndex(state.world.day);
}

// ---------------------------------------------------------------- buildings

function buildingPixels(b) {
  return { x: b.x * T, y: b.y * T, w: b.w * T, h: b.h * T };
}

function flame(c, cx, baseY, halfW, height, phase, color) {
  const sway = Math.sin(phase) * halfW * 0.4;
  c.beginPath();
  c.moveTo(cx - halfW, baseY);
  c.quadraticCurveTo(cx - halfW * 0.92, baseY - height * 0.56, cx + sway, baseY - height);
  c.quadraticCurveTo(cx + halfW * 0.92, baseY - height * 0.56, cx + halfW, baseY);
  c.closePath();
  c.fillStyle = color;
  c.fill();
}

function drawHearth(c, x, y, w, h, t, lit) {
  const cx = x + w / 2;
  const cy = y + h / 2 + 6;
  ellipse(c, cx, cy + 24, w * 0.44, 9, 'rgba(6,8,14,0.35)');
  // the old ring's flagstones
  ellipse(c, cx, cy + 2, w * 0.40, h * 0.30, '#6d675a');
  ellipse(c, cx, cy + 2, w * 0.32, h * 0.23, '#514c43');
  // a ring of soot-blackened stones
  for (let i = 0; i < 14; i += 1) {
    const a = (i / 14) * Math.PI * 2;
    const sx = cx + Math.cos(a) * w * 0.37;
    const sy = cy + 2 + Math.sin(a) * h * 0.27;
    c.save();
    c.translate(sx, sy);
    c.rotate(a);
    c.fillStyle = i % 3 === 0 ? '#8b877d' : i % 3 === 1 ? '#79756b' : '#6c685f';
    roundRect(c, -8.5, -6.5, 17, 13, 4);
    c.fill();
    c.fillStyle = 'rgba(255,255,255,0.14)';
    c.fillRect(-6.5, -5, 13, 3);
    c.restore();
  }
  // two crossed logs
  c.save();
  c.translate(cx, cy + 6);
  c.rotate(-0.32);
  c.fillStyle = '#5d3b22';
  roundRect(c, -13, -3, 26, 6, 3);
  c.fill();
  c.rotate(0.64);
  c.fillStyle = '#6d4728';
  roundRect(c, -12, -2.5, 24, 5, 2.5);
  c.fill();
  c.restore();
  // the fire: three tongues, never still
  const fire = lit ? 1 : 0.12;
  flame(c, cx, cy + 4, 10 * fire + 1, 30 * fire + 3, t * 3.2, '#b93f16');
  flame(c, cx, cy + 4, 7 * fire + 1, 22 * fire + 2, t * 4.4 + 1.2, '#ef8526');
  flame(c, cx, cy + 4, 3.6 * fire + 0.8, 13 * fire + 1.5, t * 5.6 + 2.4, '#ffd47c');
  if (lit) {
    c.globalAlpha = 0.9;
    for (let i = 0; i < 5; i += 1) {
      const f = (t * 0.45 + i * 0.21) % 1;
      c.fillStyle = i % 2 ? '#ff9a3c' : '#ffcf6a';
      c.beginPath();
      c.arc(cx + Math.sin(t * 2 + i * 2.3) * 11, cy - 6 - f * 34, 1.8 * (1 - f) + 0.5, 0, 6.283);
      c.fill();
    }
    c.globalAlpha = 1;
  }
}

function drawShelter(c, x, y, w, h, t, snow) {
  const cx = x + w / 2;
  const base = y + h * 0.84;
  ellipse(c, cx, base + 2, w * 0.46, 8, 'rgba(6,8,14,0.32)');
  c.beginPath();
  c.moveTo(cx - w * 0.44, base);
  c.lineTo(cx, y + h * 0.14);
  c.lineTo(cx + w * 0.44, base);
  c.closePath();
  c.fillStyle = COLORS.rust;
  c.fill();
  c.beginPath();
  c.moveTo(cx, y + h * 0.14);
  c.lineTo(cx + w * 0.44, base);
  c.lineTo(cx + w * 0.2, base);
  c.closePath();
  c.fillStyle = COLORS.rustDark;
  c.fill();
  c.strokeStyle = '#d9cdb4';
  c.lineWidth = 1.6;
  c.beginPath();
  c.moveTo(cx - w * 0.44, base);
  c.lineTo(cx, y + h * 0.14);
  c.lineTo(cx + w * 0.44, base);
  c.stroke();
  c.beginPath();
  c.moveTo(cx - w * 0.14, base);
  c.lineTo(cx, y + h * 0.42);
  c.lineTo(cx + w * 0.14, base);
  c.closePath();
  c.fillStyle = '#3a2018';
  c.fill();
  if (snow > 0.3) {
    c.globalAlpha = 0.7 * snow;
    c.fillStyle = '#e8eef7';
    c.beginPath();
    c.moveTo(cx, y + h * 0.14);
    c.lineTo(cx + w * 0.44, base);
    c.lineTo(cx + w * 0.34, base);
    c.closePath();
    c.fill();
    c.globalAlpha = 1;
  }
  // the smoke curl that says somebody lives here
  c.strokeStyle = 'rgba(200,205,215,0.22)';
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(cx + 2, y + h * 0.2);
  c.bezierCurveTo(cx + 12, y + h * 0.02, cx - 8, y - 10, cx + 4, y - 22);
  c.stroke();
}

function drawWoodlot(c, x, y, w, h) {
  const cx = x + w / 2;
  const cy = y + h * 0.6;
  ellipse(c, cx, cy + 10, w * 0.42, 5, 'rgba(6,8,14,0.3)');
  const logs = [
    { x: cx - 8, y: cy + 6, r: 6 }, { x: cx + 2, y: cy + 7, r: 6 }, { x: cx + 11, y: cy + 6, r: 5.5 },
    { x: cx - 3, y: cy - 1, r: 5.5 }, { x: cx + 6, y: cy, r: 5.5 },
  ];
  for (const log of logs) {
    ellipse(c, log.x, log.y, log.r, log.r, '#6d4a2c');
    ellipse(c, log.x, log.y, log.r * 0.62, log.r * 0.62, '#b58a5c');
    c.strokeStyle = '#7d5733';
    c.lineWidth = 1;
    c.beginPath();
    c.arc(log.x, log.y, log.r * 0.36, 0, 6.283);
    c.stroke();
  }
  c.strokeStyle = '#8f6a3e';
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(cx - 12, cy + 12);
  c.lineTo(cx + 14, cy - 4);
  c.stroke();
  c.fillStyle = '#9aa0a6';
  c.beginPath();
  c.moveTo(cx + 12, cy - 6);
  c.lineTo(cx + 18, cy - 10);
  c.lineTo(cx + 16, cy - 2);
  c.closePath();
  c.fill();
}

function drawQuarry(c, x, y, w, h) {
  const cx = x + w / 2;
  const base = y + h * 0.82;
  ellipse(c, cx, base + 1, w * 0.42, 5, 'rgba(6,8,14,0.3)');
  c.fillStyle = '#4d5158';
  c.fillRect(x + w * 0.14, y + h * 0.38, w * 0.72, h * 0.46);
  const blocks = [
    { x: cx - 12, y: base - 8, w: 12, h: 8 }, { x: cx - 1, y: base - 8, w: 12, h: 8 },
    { x: cx - 7, y: base - 17, w: 12, h: 8 }, { x: cx + 4, y: base - 17, w: 10, h: 8 },
    { x: cx - 2, y: base - 26, w: 11, h: 8 },
  ];
  for (const b of blocks) {
    c.fillStyle = '#8a9099';
    c.fillRect(b.x, b.y, b.w, b.h);
    c.fillStyle = '#a6acb4';
    c.fillRect(b.x, b.y, b.w, 2);
  }
  c.strokeStyle = '#6b4a2a';
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(cx + 10, base);
  c.lineTo(cx + 18, base - 20);
  c.stroke();
  c.strokeStyle = '#9aa0a6';
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(cx + 15, base - 22);
  c.lineTo(cx + 24, base - 26);
  c.stroke();
}

function drawForager(c, x, y, w, h) {
  const cx = x + w / 2;
  const base = y + h * 0.84;
  ellipse(c, cx, base + 1, w * 0.4, 5, 'rgba(6,8,14,0.3)');
  c.fillStyle = '#5b4530';
  c.fillRect(cx - 8, base - 14, 16, 14);
  c.beginPath();
  c.moveTo(cx - 14, base - 13);
  c.lineTo(cx, y + h * 0.22);
  c.lineTo(cx + 14, base - 13);
  c.closePath();
  c.fillStyle = '#7f6a3f';
  c.fill();
  c.strokeStyle = '#9c8450';
  c.lineWidth = 1;
  for (let i = 0; i < 3; i += 1) {
    c.beginPath();
    c.moveTo(cx - 13 + i * 3, base - 12);
    c.lineTo(cx, y + h * 0.24 + i * 3);
    c.stroke();
  }
  c.fillStyle = '#3b2a1c';
  c.fillRect(cx - 3, base - 10, 6, 10);
  ellipse(c, cx + 11, base - 3, 6, 4, '#8a6a3c');
  c.fillStyle = '#a34a5c';
  for (let i = 0; i < 3; i += 1) c.fillRect(cx + 8 + i * 3, base - 5, 2, 2);
}

function drawFarm(c, x, y, w, h, season) {
  const cx = x + w / 2;
  c.fillStyle = season.farm ? '#5b4a30' : '#4c4438';
  c.fillRect(x + 4, y + 4, w - 8, h - 8);
  for (let i = 0; i < 4; i += 1) {
    c.fillStyle = season.farm ? '#6d5836' : '#564c3c';
    c.fillRect(x + 7 + i * (w - 14) / 4, y + 8, (w - 14) / 4 - 3, h - 16);
  }
  if (season.farm) {
    for (let i = 0; i < 12; i += 1) {
      const n = noise2(seed + 11, x + i, y);
      const px = x + 9 + (i % 4) * ((w - 18) / 4) + n * 4;
      const py = y + 12 + Math.floor(i / 4) * ((h - 20) / 3) + n * 3;
      c.strokeStyle = i % 3 ? '#7fa04f' : '#93b45c';
      c.lineWidth = 1.4;
      c.beginPath();
      c.moveTo(px, py + 4);
      c.lineTo(px - 2, py - 3);
      c.moveTo(px, py + 4);
      c.lineTo(px + 2, py - 4);
      c.stroke();
    }
  } else {
    c.fillStyle = 'rgba(220,228,240,0.45)';
    c.fillRect(x + 6, y + 6, w - 12, h - 12);
  }
  c.strokeStyle = '#7a5f3a';
  c.lineWidth = 2;
  c.strokeRect(x + 4, y + 4, w - 8, h - 8);
}

function drawStorehouse(c, x, y, w, h, snow) {
  const base = y + h * 0.86;
  ellipse(c, x + w / 2, base + 2, w * 0.46, 7, 'rgba(6,8,14,0.32)');
  c.fillStyle = '#6b5236';
  c.fillRect(x + w * 0.1, y + h * 0.38, w * 0.8, h * 0.48);
  c.beginPath();
  c.moveTo(x + w * 0.04, y + h * 0.4);
  c.lineTo(x + w * 0.5, y + h * 0.12);
  c.lineTo(x + w * 0.96, y + h * 0.4);
  c.closePath();
  c.fillStyle = COLORS.rust;
  c.fill();
  c.beginPath();
  c.moveTo(x + w * 0.5, y + h * 0.12);
  c.lineTo(x + w * 0.96, y + h * 0.4);
  c.lineTo(x + w * 0.72, y + h * 0.4);
  c.closePath();
  c.fillStyle = COLORS.rustDark;
  c.fill();
  c.fillStyle = '#3c2a1a';
  c.fillRect(x + w * 0.36, y + h * 0.58, w * 0.28, h * 0.28);
  c.strokeStyle = '#8a6a44';
  c.lineWidth = 1.2;
  c.strokeRect(x + w * 0.36, y + h * 0.58, w * 0.28, h * 0.28);
  c.fillStyle = '#8a6a44';
  c.fillRect(x + w * 0.08, y + h * 0.66, w * 0.12, h * 0.14);
  c.fillStyle = '#a58250';
  c.fillRect(x + w * 0.08, y + h * 0.66, w * 0.12, 3);
  ellipse(c, x + w * 0.86, y + h * 0.78, w * 0.07, h * 0.08, '#6b4a2c');
  if (snow > 0.3) {
    c.globalAlpha = 0.65 * snow;
    c.fillStyle = '#e8eef7';
    c.beginPath();
    c.moveTo(x + w * 0.04, y + h * 0.4);
    c.lineTo(x + w * 0.5, y + h * 0.12);
    c.lineTo(x + w * 0.72, y + h * 0.27);
    c.closePath();
    c.fill();
    c.globalAlpha = 1;
  }
}

function drawWorkshop(c, x, y, w, h, t, snow) {
  const base = y + h * 0.86;
  ellipse(c, x + w / 2, base + 2, w * 0.44, 7, 'rgba(6,8,14,0.32)');
  c.fillStyle = '#5a4c3c';
  c.fillRect(x + w * 0.12, y + h * 0.4, w * 0.76, h * 0.46);
  c.beginPath();
  c.moveTo(x + w * 0.06, y + h * 0.42);
  c.lineTo(x + w * 0.5, y + h * 0.16);
  c.lineTo(x + w * 0.94, y + h * 0.42);
  c.closePath();
  c.fillStyle = '#4b5566';
  c.fill();
  c.fillStyle = '#6b7280';
  c.fillRect(x + w * 0.66, y + h * 0.02, w * 0.1, h * 0.2);
  c.fillStyle = '#2b2f36';
  c.fillRect(x + w * 0.3, y + h * 0.54, w * 0.24, h * 0.2);
  c.fillStyle = '#8e959e';
  c.fillRect(x + w * 0.26, y + h * 0.52, w * 0.3, 5);
  c.strokeStyle = '#9c7a4a';
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(x + w * 0.18, y + h * 0.44);
  c.lineTo(x + w * 0.18, y + h * 0.3);
  c.stroke();
  c.fillStyle = '#b9a06a';
  c.fillRect(x + w * 0.16, y + h * 0.28, w * 0.05, h * 0.05);
  if (snow > 0.3) {
    c.globalAlpha = 0.6 * snow;
    c.fillStyle = '#e8eef7';
    c.beginPath();
    c.moveTo(x + w * 0.06, y + h * 0.42);
    c.lineTo(x + w * 0.5, y + h * 0.16);
    c.lineTo(x + w * 0.7, y + h * 0.29);
    c.closePath();
    c.fill();
    c.globalAlpha = 1;
  }
  smoke(c, x + w * 0.71, y + h * 0.02, t);
}

function smoke(c, x, y, t) {
  c.strokeStyle = 'rgba(190,196,210,0.2)';
  c.lineWidth = 3;
  const wobble = Math.sin(t * 1.6) * 3;
  c.beginPath();
  c.moveTo(x, y);
  c.bezierCurveTo(x + 8 + wobble, y - 12, x - 8 + wobble, y - 24, x + 2, y - 36);
  c.stroke();
}

function drawBuildingShape(c, type, x, y, w, h, t, opts = {}) {
  const season = opts.season ?? SEASONS[0];
  if (type === 'hearth') drawHearth(c, x, y, w, h, t, opts.lit ?? true);
  else if (type === 'shelter') drawShelter(c, x, y, w, h, t, season.snow);
  else if (type === 'woodlot') drawWoodlot(c, x, y, w, h);
  else if (type === 'quarry') drawQuarry(c, x, y, w, h);
  else if (type === 'forager') drawForager(c, x, y, w, h);
  else if (type === 'farm') drawFarm(c, x, y, w, h, season);
  else if (type === 'storehouse') drawStorehouse(c, x, y, w, h, season.snow);
  else if (type === 'workshop') drawWorkshop(c, x, y, w, h, t, season.snow);
}

function drawBuilding(state, b, t) {
  const { x, y, w, h } = buildingPixels(b);
  const season = seasonOf(state.world.day);
  if (!b.built) {
    ctx.globalAlpha = 0.42;
    drawBuildingShape(ctx, b.type, x, y, w, h, t, { season, lit: false });
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(230,200,140,0.5)';
    ctx.setLineDash([5, 4]);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 3, y + 3, w - 6, h - 6);
    ctx.setLineDash([]);
    for (const [cx, cy] of [[x + 5, y + 5], [x + w - 5, y + 5], [x + 5, y + h - 5], [x + w - 5, y + h - 5]]) {
      ctx.fillStyle = '#8a6a44';
      ctx.fillRect(cx - 1.5, cy - 1.5, 3, 3);
    }
    const barW = Math.max(24, w * 0.6);
    const bx = x + (w - barW) / 2;
    const by = y - 8;
    ctx.fillStyle = 'rgba(10,14,24,0.75)';
    roundRect(ctx, bx - 2, by - 2, barW + 4, 7, 3);
    ctx.fill();
    ctx.fillStyle = COLORS.amber;
    roundRect(ctx, bx, by, Math.max(2, barW * b.progress), 3, 1.5);
    ctx.fill();
  } else {
    drawBuildingShape(ctx, b.type, x, y, w, h, t, { season, lit: b.lit });
    if (b.justBuilt > 0) {
      ctx.globalAlpha = clamp(b.justBuilt, 0, 1) * 0.8;
      ctx.strokeStyle = COLORS.amber;
      ctx.lineWidth = 2;
      roundRect(ctx, x - 3, y - 3, w + 6, h + 6, 6);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
}

/** A small canvas picture of a building, for the build menu's cards. */
export function drawBuildingIcon(target, type, size = 52) {
  const c = target.getContext('2d');
  c.clearRect(0, 0, size, size);
  const def = BUILDINGS[type];
  const maxDim = Math.max(def.w, def.h);
  const scale = (size - 8) / (maxDim * 36);
  c.save();
  c.translate(size / 2, size / 2 + (size * 0.06));
  c.scale(scale, scale);
  drawBuildingShape(c, type, -(def.w * 36) / 2, -(def.h * 36) / 2, def.w * 36, def.h * 36, 0.6, {
    season: SEASONS[0], lit: true,
  });
  c.restore();
}

// ---------------------------------------------------------------- people

function drawColonist(state, c, t) {
  const px = FRAME.x + c.x * T + T / 2;
  const py = FRAME.y + c.y * T + T * 0.72;
  const bob = c.moving ? Math.sin(c.anim * 11) * 1.6 : Math.sin(c.anim * 2.2) * 0.6;
  const sleeping = c.state === 'rest';
  const working = c.state === 'work';
  const down = c.state === 'down' || c.health < 35;
  if (c.dead) {
    ctx.globalAlpha = 0.75;
    ellipse(ctx, px, py + 2, 13, 4, 'rgba(8,10,16,0.4)');
    ctx.fillStyle = '#3a3f4a';
    ctx.beginPath();
    ctx.ellipse(px, py - 3, 11, 5, 0, 0, 6.283);
    ctx.fill();
    ctx.strokeStyle = '#8a6a44';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px - 10, py - 4);
    ctx.lineTo(px - 10, py - 20);
    ctx.moveTo(px - 13, py - 17);
    ctx.lineTo(px - 7, py - 17);
    ctx.stroke();
    ctx.globalAlpha = 1;
    return;
  }
  ellipse(ctx, px, py + 1, working ? 10 : 8.5, 3.6, 'rgba(6,8,14,0.38)');
  const bodyY = py - (sleeping ? 4 : 12) + bob;
  ctx.save();
  ctx.translate(px, py);
  ctx.scale(1.28, 1.28);
  ctx.translate(-px, -py);
  ctx.save();
  if (down) ctx.globalAlpha = 0.85;
  if (sleeping) {
    ctx.fillStyle = c.cloak;
    roundRect(ctx, px - 11, bodyY - 2, 22, 9, 4);
    ctx.fill();
    ctx.fillStyle = c.skin;
    ctx.beginPath();
    ctx.arc(px + 8, bodyY, 4.4, 0, 6.283);
    ctx.fill();
    ctx.strokeStyle = 'rgba(200,210,230,0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(px + 14, bodyY - 8, 3, 0, 5);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(px + 19, bodyY - 13, 2, 0, 5);
    ctx.stroke();
  } else {
    // legs
    ctx.strokeStyle = '#2c2a2c';
    ctx.lineWidth = 2.4;
    const step = c.moving ? Math.sin(c.anim * 11) * 3.4 : 0;
    ctx.beginPath();
    ctx.moveTo(px - 3, bodyY + 8);
    ctx.lineTo(px - 3 + step, py - 1);
    ctx.moveTo(px + 3, bodyY + 8);
    ctx.lineTo(px + 3 - step, py - 1);
    ctx.stroke();
    // cloak
    ctx.beginPath();
    ctx.moveTo(px - 6, bodyY - 6);
    ctx.quadraticCurveTo(px - 10, bodyY + 2, px - 7.5, bodyY + 9);
    ctx.lineTo(px + 7.5, bodyY + 9);
    ctx.quadraticCurveTo(px + 10, bodyY + 2, px + 6, bodyY - 6);
    ctx.closePath();
    ctx.fillStyle = c.cloak;
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(px - 6, bodyY - 4, 2, 11);
    // head and hood
    ctx.fillStyle = c.skin;
    ctx.beginPath();
    ctx.arc(px + (working ? 1 : 0), bodyY - 9, 4.6, 0, 6.283);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(px + (working ? 1 : 0), bodyY - 10.5, 5.6, Math.PI * 1.02, Math.PI * 2.02);
    ctx.fillStyle = c.hood;
    ctx.fill();
    // arms and tool
    const swing = working ? Math.sin(c.anim * 9 + c.swing * 2) : 0;
    ctx.strokeStyle = c.cloak;
    ctx.lineWidth = 2.6;
    if (working) {
      const ax = px + c.facing * 7;
      const ay = bodyY - 4 + swing * 4;
      ctx.beginPath();
      ctx.moveTo(px + c.facing * 3, bodyY - 4);
      ctx.lineTo(ax, ay);
      ctx.stroke();
      const tool = c.intent ? c.intent.kind : 'chop';
      const hx = ax + c.facing * (tool === 'build' ? 5 : 7);
      const hy = ay - (tool === 'build' ? 5 : 8) + swing * 6;
      ctx.strokeStyle = '#8a6a44';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(hx, hy);
      ctx.stroke();
      ctx.fillStyle = '#b8bec6';
      if (tool === 'chop') {
        ctx.beginPath();
        ctx.moveTo(hx, hy);
        ctx.lineTo(hx - c.facing * 4, hy - 4);
        ctx.lineTo(hx + c.facing * 2, hy - 3);
        ctx.closePath();
        ctx.fill();
      } else if (tool === 'quarry') {
        ctx.beginPath();
        ctx.moveTo(hx - 5, hy - 1);
        ctx.lineTo(hx + 5, hy - 3);
        ctx.lineTo(hx + 4, hy + 1);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillRect(hx - 2.5, hy - 2.5, 5, 5);
      }
      // chips and a bright arc: a still frame still reads as a swing
      ctx.strokeStyle = 'rgba(255,246,214,0.55)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(hx, hy + 3, 6.5, -1.5, 0.7);
      ctx.stroke();
      ctx.fillStyle = tool === 'chop' ? '#c9b183' : tool === 'quarry' ? '#b7bcc4' : '#e0d3b4';
      for (let k = 0; k < 3; k += 1) {
        const a = -0.9 + k * 0.8;
        ctx.beginPath();
        ctx.arc(hx + Math.cos(a) * (7 + k * 2), hy + Math.sin(a) * (6 + k) + 2, 1.3, 0, 6.283);
        ctx.fill();
      }
    } else {
      ctx.beginPath();
      ctx.moveTo(px - 5, bodyY - 4);
      ctx.lineTo(px - 8 - (c.moving ? swing * 2 : 0), bodyY + 4);
      ctx.moveTo(px + 5, bodyY - 4);
      ctx.lineTo(px + 8 + (c.moving ? swing * 2 : 0), bodyY + 4);
      ctx.stroke();
    }
    // the load on the shoulder
    if (c.carry) {
      const cx = px + 9;
      const cy = bodyY - 12;
      if (c.carry.resource === 'wood') {
        ctx.fillStyle = '#7a5230';
        ctx.fillRect(cx - 8, cy - 2, 14, 4);
        ctx.fillStyle = '#b58a5c';
        ctx.beginPath();
        ctx.arc(cx + 6, cy, 2, 0, 6.283);
        ctx.fill();
      } else if (c.carry.resource === 'stone') {
        ctx.fillStyle = '#8a9099';
        ctx.fillRect(cx - 3, cy - 4, 7, 6);
        ctx.fillStyle = '#a6acb4';
        ctx.fillRect(cx - 3, cy - 4, 7, 2);
      } else {
        ctx.fillStyle = '#8a6a3c';
        ctx.beginPath();
        ctx.arc(cx, cy, 5, 0, 6.283);
        ctx.fill();
        ctx.fillStyle = '#a34a5c';
        ctx.fillRect(cx - 3, cy - 2, 2, 2);
        ctx.fillRect(cx + 1, cy, 2, 2);
      }
    }
  }
  ctx.restore();
  ctx.restore();

  if (c.selected) {
    ctx.strokeStyle = COLORS.amber;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(px, py + 2, 13, 5.5, 0, 0, 6.283);
    ctx.stroke();
  }
}

// ---------------------------------------------------------------- overlays

function drawTileHighlight(state, hover, t) {
  if (!hover) return;
  const px = FRAME.x + hover.x * T;
  const py = FRAME.y + hover.y * T;
  ctx.fillStyle = 'rgba(242,166,63,0.10)';
  ctx.fillRect(px, py, T, T);
  ctx.strokeStyle = 'rgba(242,166,63,0.75)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(px + 0.75, py + 0.75, T - 1.5, T - 1.5);
  const pulse = 0.35 + Math.sin(t * 4) * 0.15;
  ctx.strokeStyle = `rgba(242,166,63,${pulse})`;
  ctx.strokeRect(px - 2, py - 2, T + 4, T + 4);
}

function drawGhost(state, placing, hover) {
  if (!placing || !hover) return;
  const def = BUILDINGS[placing];
  const x = FRAME.x + hover.x * T;
  const y = FRAME.y + hover.y * T;
  const w = def.w * T;
  const h = def.h * T;
  let ok = true;
  for (let yy = hover.y; yy < hover.y + def.h; yy += 1) {
    for (let xx = hover.x; xx < hover.x + def.w; xx += 1) {
      const tile = state.world.tiles[yy]?.[xx];
      if (!tile) ok = false;
      else if (placing === 'quarry') ok = ok && tile.kind === 'scree' && !tile.building;
      else if (placing === 'woodlot') ok = ok && (tile.kind === 'pine' || !tile.building) && (tile.kind === 'pine' || tile.kind === 'meadow' || tile.kind === 'heather' || tile.kind === 'path');
      else ok = ok && !tile.building && (tile.kind === 'meadow' || tile.kind === 'heather' || tile.kind === 'path' || tile.kind === 'scree');
    }
  }
  ctx.save();
  ctx.globalAlpha = 0.55;
  drawBuildingShape(ctx, placing, x, y, w, h, nowT, { season: seasonOf(state.world.day), lit: false });
  ctx.restore();
  ctx.fillStyle = ok ? 'rgba(143,192,114,0.16)' : 'rgba(210,96,74,0.2)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = ok ? 'rgba(143,192,114,0.95)' : 'rgba(210,96,74,0.95)';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 4]);
  ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
  ctx.setLineDash([]);
  // the price, right at the cursor
  const label = `${def.name}  ${Object.entries(def.cost).map(([k, v]) => `${v} ${k}`).join(' · ')}`;
  ctx.font = '700 12px ui-sans-serif, system-ui, sans-serif';
  const tw = ctx.measureText(label).width + 16;
  ctx.fillStyle = 'rgba(10,14,24,0.92)';
  roundRect(ctx, x, y - 26, tw, 20, 5);
  ctx.fill();
  ctx.fillStyle = ok ? '#e9e3d4' : '#e08a76';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 8, y - 15.6);
}

function drawOrderMarker(state) {
  for (const c of state.colonists) {
    if (!c.order || c.dead) continue;
    const tile = c.order.tile;
    if (!tile) continue;
    const px = FRAME.x + tile.x * T + T / 2;
    const py = FRAME.y + tile.y * T + T / 2;
    ctx.strokeStyle = COLORS.amber;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(px, py, 8 + Math.sin(performance.now() / 220) * 2, 0, 6.283);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(px - 12, py);
    ctx.lineTo(px - 5, py);
    ctx.moveTo(px + 5, py);
    ctx.lineTo(px + 12, py);
    ctx.stroke();
  }
}

function drawWarmth(state, t) {
  const night = nightFactor(state.world.dayT);
  const strength = 0.3 + 0.7 * night;
  for (const b of state.world.buildings) {
    if (b.type !== 'hearth' || !b.built || !b.lit) continue;
    const cx = FRAME.x + (b.x + b.w / 2) * T;
    const cy = FRAME.y + (b.y + b.h / 2) * T;
    const r = 5.4 * T;
    const flick = 0.92 + Math.sin(t * 5 + b.id) * 0.06;
    const grad = ctx.createRadialGradient(cx, cy, 8, cx, cy, r * flick);
    grad.addColorStop(0, `rgba(255,150,60,${0.17 * strength})`);
    grad.addColorStop(0.5, `rgba(255,120,40,${0.08 * strength})`);
    grad.addColorStop(1, 'rgba(255,110,40,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, r * flick, 0, 6.283);
    ctx.fill();
  }
}

function drawLighting(state, t) {
  const night = nightFactor(state.world.dayT);
  if (night < 0.02) return;
  lightCtx.clearRect(0, 0, 1280, 720);
  lightCtx.fillStyle = `rgba(12,18,38,${0.56 * night})`;
  lightCtx.fillRect(0, 0, 1280, 720);
  lightCtx.globalCompositeOperation = 'destination-out';
  for (const b of state.world.buildings) {
    if (b.type !== 'hearth' || !b.built) continue;
    const cx = FRAME.x + (b.x + b.w / 2) * T;
    const cy = FRAME.y + (b.y + b.h / 2) * T;
    const r = (b.lit ? 5.4 : 1.8) * T;
    const a = b.lit ? 0.92 : 0.45;
    const grad = lightCtx.createRadialGradient(cx, cy, 4, cx, cy, r);
    grad.addColorStop(0, `rgba(0,0,0,${a})`);
    grad.addColorStop(0.55, `rgba(0,0,0,${a * 0.55})`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    lightCtx.fillStyle = grad;
    lightCtx.beginPath();
    lightCtx.arc(cx, cy, r * (0.94 + Math.sin(t * 4.7 + b.id) * 0.05), 0, 6.283);
    lightCtx.fill();
  }
  lightCtx.globalCompositeOperation = 'source-over';
  ctx.drawImage(lightCanvas, 0, 0);
  // warm light on the ground nearest the fire
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const b of state.world.buildings) {
    if (b.type !== 'hearth' || !b.built || !b.lit) continue;
    const cx = FRAME.x + (b.x + b.w / 2) * T;
    const cy = FRAME.y + (b.y + b.h / 2) * T;
    const r = 2.6 * T;
    const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, r);
    grad.addColorStop(0, `rgba(255,140,55,${0.22 * night})`);
    grad.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, 6.283);
    ctx.fill();
  }
  ctx.restore();
}

function drawMoonlight(state, t) {
  const night = nightFactor(state.world.dayT);
  if (night < 0.12) return;
  const season = seasonOf(state.world.day);
  const snow = 0.35 + season.snow;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const grad = ctx.createLinearGradient(0, FRAME.y, 0, FRAME.y + FRAME.h);
  grad.addColorStop(0, `rgba(124,166,222,${0.085 * night * snow})`);
  grad.addColorStop(1, `rgba(86,124,186,${0.035 * night * snow})`);
  ctx.fillStyle = grad;
  ctx.fillRect(FRAME.x, FRAME.y, FRAME.w, FRAME.h);
  ctx.restore();
}

function drawVignette() {
  const grad = ctx.createRadialGradient(500, 390, 380, 500, 390, 800);
  grad.addColorStop(0, 'rgba(6,9,18,0)');
  grad.addColorStop(1, 'rgba(6,9,18,0.24)');
  ctx.fillStyle = grad;
  ctx.fillRect(FRAME.x - 20, FRAME.y - 20, FRAME.w + 40, FRAME.h + 40);
}

function drawFrame() {
  ctx.save();
  ctx.strokeStyle = '#0a0e18';
  ctx.lineWidth = 6;
  roundRect(ctx, FRAME.x - 5, FRAME.y - 5, FRAME.w + 10, FRAME.h + 10, 10);
  ctx.stroke();
  ctx.strokeStyle = '#3c4761';
  ctx.lineWidth = 2;
  roundRect(ctx, FRAME.x - 2, FRAME.y - 2, FRAME.w + 4, FRAME.h + 4, 8);
  ctx.stroke();
  ctx.restore();
}

// ---------------------------------------------------------------- particles

export function spawnParticle(state, particle) {
  if (state.particles.length > 260) return;
  state.particles.push(particle);
}

export function updateParticles(state, dt, t) {
  const season = seasonOf(state.world.day);
  for (let i = state.particles.length - 1; i >= 0; i -= 1) {
    const p = state.particles[i];
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.kind === 'snow') {
      p.x += Math.sin(t * 1.3 + p.seed) * 6 * dt;
      if (p.y > FRAME.h - 6) { p.y = 6; p.x = (p.seed * 913) % FRAME.w; }
    }
    if (p.kind === 'ember') p.vy -= 8 * dt;
    if (p.life <= 0) state.particles.splice(i, 1);
  }
  // hearth embers
  for (const b of state.world.buildings) {
    if (b.type !== 'hearth' || !b.built || !b.lit) continue;
    if (state.world.rng() < dt * 6) {
      const cx = (b.x + b.w / 2) * T;
      const cy = (b.y + b.h / 2) * T;
      spawnParticle(state, {
        kind: 'ember', x: cx - 10 + state.world.rng() * 20, y: cy - 4,
        vx: (state.world.rng() - 0.5) * 14, vy: -18 - state.world.rng() * 20,
        life: 0.9 + state.world.rng() * 1.1, maxLife: 2, seed: state.world.rng() * 6,
      });
    }
  }
  if (season.snow > 0.2 && state.particles.filter((p) => p.kind === 'snow').length < 90) {
    for (let i = 0; i < 2; i += 1) {
      spawnParticle(state, {
        kind: 'snow', x: state.world.rng() * FRAME.w, y: -6,
        vx: -6 - state.world.rng() * 10, vy: 16 + state.world.rng() * 22,
        life: 900, maxLife: 900, size: 0.8 + state.world.rng() * 1.6, seed: state.world.rng() * 6,
      });
    }
  }
}

function drawParticles(state) {
  for (const p of state.particles) {
    if (p.kind === 'ember') {
      ctx.globalAlpha = clamp(p.life, 0, 1);
      ctx.fillStyle = p.life > 0.6 ? '#ffb24a' : '#ff7a33';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 1.3, 0, 6.283);
      ctx.fill();
    } else if (p.kind === 'snow') {
      ctx.globalAlpha = 0.75;
      ctx.fillStyle = '#eaf0fa';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, 6.283);
      ctx.fill();
    } else if (p.kind === 'dust') {
      ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1) * 0.5;
      ctx.fillStyle = '#c9bda6';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (1.4 - p.life / p.maxLife), 0, 6.283);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------- labels above the dark

/** Name plates, mood badges and speech bubbles are drawn after the night wash, so a face is never
 *  lost to the dark. This is the layer that makes the folk readable in a winter screenshot. */
function drawNameplates(state) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const c of state.colonists) {
    if (c.dead) continue;
    const px = FRAME.x + c.x * T + T / 2;
    const py = FRAME.y + c.y * T + T * 0.72;
    const sleeping = c.state === 'rest';
    const bodyY = py - (sleeping ? 4 : 12);
    ctx.font = '700 12px ui-sans-serif, system-ui, sans-serif';
    const width = ctx.measureText(c.name).width + 9;
    ctx.fillStyle = 'rgba(8,12,22,0.66)';
    roundRect(ctx, px - width / 2, bodyY - 27, width, 14, 4);
    ctx.fill();
    ctx.fillStyle = '#f0ebdd';
    ctx.fillText(c.name, px, bodyY - 19.7);
    const mood = c.need.warmth <= 14 ? 'cold' : c.need.hunger <= 14 ? 'hunger' : null;
    if (mood) {
      const bx = px + width / 2 + 7;
      const by = bodyY - 21;
      ctx.fillStyle = mood === 'cold' ? '#6fa8d8' : '#d2604a';
      ctx.beginPath();
      ctx.arc(bx, by, 5.6, 0, 6.283);
      ctx.fill();
      ctx.fillStyle = '#0c1120';
      ctx.font = '700 9px ui-sans-serif, sans-serif';
      ctx.fillText(mood === 'cold' ? '❄' : '!', bx, by + 0.5);
    }
    if (c.bubble) {
      ctx.font = '600 10px ui-sans-serif, system-ui, sans-serif';
      const bw = ctx.measureText(c.bubble).width + 10;
      ctx.fillStyle = 'rgba(242,166,63,0.94)';
      roundRect(ctx, px - bw / 2, bodyY - 44, bw, 14, 7);
      ctx.fill();
      ctx.fillStyle = '#231708';
      ctx.fillText(c.bubble, px, bodyY - 37);
    }
  }
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

// ---------------------------------------------------------------- the frame

export function render(state, t) {
  nowT = t;
  if (!ctx) return;
  ctx.clearRect(0, 0, 1280, 720);
  ctx.fillStyle = COLORS.ink;
  ctx.fillRect(0, 0, 1280, 720);
  // a soft wash behind the frame so the map sits in the room
  const wash = ctx.createLinearGradient(0, 0, 1280, 720);
  wash.addColorStop(0, '#131a2c');
  wash.addColorStop(1, '#0b101c');
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, 1280, 720);

  const season = seasonOf(state.world.day);
  if (cachedSeason !== seasonIndex(state.world.day)) paintTerrain(state);

  ctx.save();
  ctx.translate(FRAME.x, FRAME.y);
  ctx.beginPath();
  ctx.rect(0, 0, FRAME.w, FRAME.h);
  ctx.clip();
  ctx.drawImage(cache, 0, 0);

  // water answers the day with a shimmer
  const shimmer = Math.sin(t * 1.4) * 0.06;
  ctx.fillStyle = `rgba(120,170,205,${0.05 + shimmer})`;
  for (let y = 0; y < GRID.rows; y += 1) {
    for (let x = 0; x < GRID.cols; x += 1) {
      if (state.world.tiles[y][x].kind !== 'stream') continue;
      ctx.fillRect(x * T + 3, y * T + 6 + Math.sin(t + x) * 3, T - 6, 1.6);
    }
  }

  // what the plots have given up
  for (let y = 0; y < GRID.rows; y += 1) {
    for (let x = 0; x < GRID.cols; x += 1) {
      const tile = state.world.tiles[y][x];
      if (tile.kind === 'pine' && tile.wood <= 0) {
        const px = x * T + T / 2;
        const py = y * T + T * 0.72;
        ellipse(ctx, px, py, 6, 2.6, '#3a2a1d');
        ctx.fillStyle = '#7a5a38';
        ctx.beginPath();
        ctx.arc(px, py - 2, 3.2, 0, 6.283);
        ctx.fill();
        ctx.fillStyle = '#b58a5c';
        ctx.beginPath();
        ctx.arc(px, py - 2, 1.6, 0, 6.283);
        ctx.fill();
      } else if (tile.kind === 'berry' && tile.food > 1) {
        const px = x * T;
        const py = y * T;
        ctx.fillStyle = 'rgba(160,60,80,0.9)';
        const n = Math.min(7, Math.ceil(tile.food / 5));
        for (let i = 0; i < n; i += 1) {
          const a = tile.variant * 8 + i * 1.9;
          ctx.beginPath();
          ctx.arc(px + T / 2 + Math.cos(a) * 8, py + T * 0.56 + Math.sin(a) * 5, 1.7, 0, 6.283);
          ctx.fill();
        }
      }
    }
  }

  drawWarmth(state, t);
  drawTileHighlight(state, state.hover, t);

  const buildings = state.world.buildings.slice().sort((a, b) => (a.y + a.h) - (b.y + b.h));
  for (const b of buildings) drawBuilding(state, b, t);

  const people = state.colonists.slice().sort((a, b) => a.y - b.y);
  for (const c of people) drawColonist(state, c, t);

  drawOrderMarker(state);
  drawParticles(state);
  drawGhost(state, state.placing, state.hover);
  ctx.restore();

  // the night is painted in screen space over the map only, so a hearth's light lands on its fire
  ctx.save();
  ctx.beginPath();
  ctx.rect(FRAME.x, FRAME.y, FRAME.w, FRAME.h);
  ctx.clip();
  drawLighting(state, t);
  drawMoonlight(state, t);
  ctx.restore();

  drawFrame();
  drawVignette();
  drawNameplates(state);

  // a thin line of season colour at the frame's foot
  ctx.fillStyle = season.tint;
  ctx.globalAlpha = 0.5;
  ctx.fillRect(FRAME.x + 2, FRAME.y + FRAME.h - 3, FRAME.w - 4, 1.5);
  ctx.globalAlpha = 1;
}

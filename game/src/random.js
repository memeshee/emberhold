// Seeded randomness and the small maths the colony leans on. Every random choice in the game
// comes from one of these generators, so a seed always grows the same valley and the screenshot
// scenes are stable frame for frame.

/** Mulberry32: a tiny, fast, seedable generator. Returns a function yielding floats in [0, 1). */
export function makeRng(seed) {
  let a = (seed >>> 0) || 0x9e3779b9;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A stable 32-bit hash of a seed and any number of integer coordinates. */
export function hash2(seed, x, y) {
  let h = (seed ^ 0x811c9dc5) >>> 0;
  h = Math.imul(h ^ (x | 0), 0x01000193) >>> 0;
  h = Math.imul(h ^ (y | 0), 0x01000193) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995) >>> 0;
  return (h ^ (h >>> 15)) >>> 0;
}

/** A float in [0, 1) from a seed and coordinates: the per-tile variation that never shifts. */
export function noise2(seed, x, y) {
  return hash2(seed, x, y) / 4294967296;
}

export function clamp(value, low, high) {
  return value < low ? low : value > high ? high : value;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function pick(list, rng) {
  return list[Math.min(list.length - 1, Math.floor(rng() * list.length))];
}

/** Fisher-Yates on a copy, driven by the seeded generator. */
export function shuffled(list, rng) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

/** A small numeric id maker for colonists, buildings and effect sprites. */
export function makeIds(start = 1) {
  let n = start;
  return () => n++;
}

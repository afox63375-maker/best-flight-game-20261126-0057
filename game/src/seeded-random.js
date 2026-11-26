// Seeded randomness for the Skyline Courier world.
// Every number the world uses comes from one fixed seed, so the same seed
// always builds the same valley, the same river and the same ring course.
export function makeSeededRandom(seed) {
  let state = seed >>> 0;
  // mulberry32: small, fast, deterministic.
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Smooth 2D value noise: a lattice of random heights, bilinearly blended,
// so hills roll instead of stepping.
export function makeValueNoise(seed) {
  const rand = makeSeededRandom(seed);
  const grid = new Map();
  function lattice(ix, iz) {
    const key = ix + ':' + iz;
    let v = grid.get(key);
    if (v === undefined) {
      v = rand();
      grid.set(key, v);
    }
    return v;
  }
  function fade(t) {
    return t * t * (3 - 2 * t);
  }
  return function noise2(x, z) {
    const ix = Math.floor(x);
    const iz = Math.floor(z);
    const fx = x - ix;
    const fz = z - iz;
    const a = lattice(ix, iz);
    const b = lattice(ix + 1, iz);
    const c = lattice(ix, iz + 1);
    const d = lattice(ix + 1, iz + 1);
    const u = fade(fx);
    const v = fade(fz);
    const top = a + (b - a) * u;
    const bottom = c + (d - c) * u;
    return top + (bottom - top) * v;
  };
}

// A stable hash of two integers, for per-cell colour choices that never
// change between runs.
export function hashCell(ix, iz, salt) {
  let h = (ix * 374761393 + iz * 668265263 + salt * 974634211) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

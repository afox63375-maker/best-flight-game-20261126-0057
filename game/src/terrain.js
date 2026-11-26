// Terrain of the Skyline Courier valley: rolling hills, a river winding
// down the valley floor, patchwork fields near the runway, and a ring of
// high mountains hemming the whole map in. All heights come from the
// seeded noise in seeded-random.js, so the world is identical every run.
import { makeValueNoise, hashCell } from './seeded-random.js';

export const WORLD_SEED = 20261126;
export const CELL = 200; // metres per terrain grid cell
export const WORLD_HALF = 4200; // world extends this far in x and z

const noiseLow = makeValueNoise(WORLD_SEED);
const noiseHigh = makeValueNoise(WORLD_SEED + 77);

// Centre line of the river, a slow sine that wanders down the valley.
export function riverCentreX(z) {
  return 620 * Math.sin(z * 0.00042) + 260 * Math.sin(z * 0.0011 + 1.7);
}

// Height of the ground in metres at world (x, z). y = 0 is the valley floor.
export function groundHeight(x, z) {
  const dist = Math.hypot(x, z);
  // Rolling hills, two octaves of noise.
  let h = noiseLow(x * 0.0016, z * 0.0016) * 90;
  h += noiseHigh(x * 0.005, z * 0.005) * 26;
  // Mountains rise toward the map edge.
  const edge = Math.max(0, (dist - 2600) / 1600);
  h += edge * edge * 260;
  // The river valley: carve a smooth channel along the river line.
  const riverGap = Math.abs(x - riverCentreX(z));
  const carve = Math.max(0, 1 - riverGap / 420);
  h = h * (1 - carve * 0.85) - carve * 6;
  // The runway apron is flat ground around the airfield: fully flat out
  // to 250 m from the runway centre, then smoothly back to the hills by
  // 800 m, so the runway sits on level ground and the camera never sits
  // inside a hillside.
  const apronDist = Math.hypot(x, z - 40);
  const apronT = Math.max(0, Math.min(1, (apronDist - 250) / 550));
  const apron = 1 - apronT * apronT * (3 - 2 * apronT);
  h = h * (1 - apron) + 2 * apron;
  return h;
}

// Is this point on the water? The river runs a little below the valley floor.
export function isWater(x, z) {
  const riverGap = Math.abs(x - riverCentreX(z));
  return riverGap < 46 && groundHeight(x, z) < 4;
}

// Colour of one terrain cell, from its height, its wetness and a stable
// per-cell hash, so fields read as patchwork and mountains as rock and snow.
export function cellColour(ix, iz) {
  const cx = (ix + 0.5) * CELL;
  const cz = (iz + 0.5) * CELL;
  const h = groundHeight(cx, cz);
  const roll = hashCell(ix, iz, 5);
  if (isWater(cx, cz)) return '#2f6fb4';
  if (h > 210) return '#e8ecf0'; // snow caps
  if (h > 130) return roll < 0.5 ? '#7d7468' : '#8a7f70'; // bare rock
  if (h > 70) return roll < 0.5 ? '#5d7a45' : '#6b844e'; // high pasture
  // Valley floor: patchwork fields in greens, golds and ploughed brown.
  const patch = hashCell(ix, iz, 11);
  if (patch < 0.22) return '#7fae4e';
  if (patch < 0.44) return '#a8b45a';
  if (patch < 0.62) return '#c2a95e';
  if (patch < 0.8) return '#5f9150';
  return '#8a6f4d';
}

// Shade a base colour by a light factor (0.7 dark .. 1.15 bright).
export function shadeColour(hex, factor) {
  const r = Math.min(255, Math.round(parseInt(hex.slice(1, 3), 16) * factor));
  const g = Math.min(255, Math.round(parseInt(hex.slice(3, 5), 16) * factor));
  const b = Math.min(255, Math.round(parseInt(hex.slice(5, 7), 16) * factor));
  return 'rgb(' + r + ',' + g + ',' + b + ')';
}

// The course: one runway and eight glowing target rings laid out as a
// sightseeing loop over the valley — down the river, over the fields, up
// between the peaks and back to the runway for landing.
import { groundHeight } from './terrain.js';

// The runway: a flat strip on the valley floor, heading north (+z).
export const RUNWAY = {
  x: 0,
  zStart: -260,
  zEnd: 260,
  halfWidth: 14,
  headingDeg: 0, // north
};

// Each ring: a position, an altitude above the ground, a radius and the
// compass direction the pilot should be flying when they pass through it.
function ringAt(x, z, heightAboveGround, radius, approachDeg) {
  return {
    x,
    z,
    y: groundHeight(x, z) + heightAboveGround,
    radius,
    approachDeg,
    passed: false,
  };
}

export function buildRingCourse() {
  return [
    ringAt(0, 700, 70, 26, 0), // climb out straight ahead
    ringAt(480, 1350, 90, 26, 25), // bank right, over the river bend
    ringAt(1050, 1150, 120, 24, 95), // turn east across the fields
    ringAt(900, 350, 150, 24, 170), // south, between the foothills
    ringAt(250, -450, 110, 26, 210), // swing back toward the valley
    ringAt(-620, -1050, 140, 24, 250), // out over the western fields
    ringAt(-1050, -350, 170, 24, 330), // climb toward the peaks
    ringAt(-420, 420, 90, 28, 20), // final turn, line up with the runway
  ];
}

export const RING_COUNT = 8;

// Is a point inside the runway strip (for landing checks)?
export function onRunwayStrip(x, z) {
  return (
    Math.abs(x - RUNWAY.x) <= RUNWAY.halfWidth + 6 &&
    z >= RUNWAY.zStart - 40 &&
    z <= RUNWAY.zEnd + 40
  );
}

// Distance from a point to the runway centre line, for the landing readout.
export function runwayOffset(x) {
  return x - RUNWAY.x;
}

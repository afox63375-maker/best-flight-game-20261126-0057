// The flight model: an arcade prop plane with throttle, bank, pitch,
// lift, stall, fuel and ground contact. Everything is in metres, seconds
// and degrees; heading 0 is north (+z), 90 is east (+x).
import { groundHeight } from './terrain.js';
import { RUNWAY, onRunwayStrip as onStrip } from './course.js';

export const STALL_SPEED = 26; // m/s, below this the wing stops flying
export const MAX_SPEED = 96; // m/s at full throttle, level flight
export const CRUISE_SPEED = 62;
export const FUEL_CAPACITY = 100; // percent

export function makeAircraft() {
  return {
    // Position and attitude.
    x: RUNWAY.x,
    y: groundHeight(RUNWAY.x, 0) + 1.5,
    z: -180,
    headingDeg: 0,
    pitchDeg: 0,
    rollDeg: 0,
    // Energy.
    speed: 0,
    throttle: 0, // 0..1
    fuel: FUEL_CAPACITY,
    // Flight state: 'ground' | 'air' | 'landed' | 'crashed'.
    state: 'ground',
    verticalSpeed: 0,
    // Input, set by the keyboard handler each frame.
    input: { bank: 0, pitch: 0, throttleUp: false, throttleDown: false },
  };
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function degToRad(d) {
  return (d * Math.PI) / 180;
}

// One physics step. Returns an event string ('takeoff' | 'ring' handled by
// the caller | 'landed' | 'crashed' | null) when something notable happens.
export function stepAircraft(plane, dt, rings, nextRingIndex) {
  const input = plane.input;

  // Throttle: W/S (or ArrowUp/Down) spool it up and down.
  if (plane.fuel <= 0) plane.throttle = 0;
  else {
    if (input.throttleUp) plane.throttle = clamp(plane.throttle + dt * 0.55, 0, 1);
    if (input.throttleDown) plane.throttle = clamp(plane.throttle - dt * 0.55, 0, 1);
  }

  // Bank and pitch ease toward the pilot's command.
  const targetRoll = input.bank * 42;
  plane.rollDeg += (targetRoll - plane.rollDeg) * Math.min(1, dt * 3.2);
  const targetPitch = input.pitch * 16;
  plane.pitchDeg += (targetPitch - plane.pitchDeg) * Math.min(1, dt * 2.6);

  // Turn rate grows with bank; a level plane flies straight. Banking
  // right (positive roll) turns the nose right, toward the east.
  const turnRate = plane.rollDeg * 0.42; // deg per second per degree of bank
  plane.headingDeg = (plane.headingDeg + turnRate * dt + 360) % 360;

  // Speed chases the throttle, with drag; a climb bleeds speed.
  const climbFactor = 1 - Math.max(0, plane.pitchDeg) * 0.012;
  const targetSpeed = plane.throttle * MAX_SPEED * climbFactor;
  plane.speed += (targetSpeed - plane.speed) * Math.min(1, dt * 0.9);
  if (plane.state === 'ground') {
    // Rolling drag on the runway keeps the take-off run honest.
    plane.speed += (targetSpeed - plane.speed) * Math.min(1, dt * 0.35);
  }

  // Fuel burns with throttle; empty tanks mean a glide, not a fall.
  if (plane.state !== 'landed' && plane.state !== 'crashed') {
    plane.fuel = Math.max(0, plane.fuel - plane.throttle * dt * 0.55);
  }

  const headingRad = degToRad(plane.headingDeg);
  const forwardX = Math.sin(headingRad);
  const forwardZ = Math.cos(headingRad);

  if (plane.state === 'ground') {
    // Roll along the runway; lift off once fast enough with the nose up.
    plane.x += forwardX * plane.speed * dt;
    plane.z += forwardZ * plane.speed * dt;
    plane.y = groundHeight(plane.x, plane.z) + 1.5;
    if (plane.speed > STALL_SPEED + 6 && plane.pitchDeg > 4) {
      plane.state = 'air';
      return 'takeoff';
    }
    return null;
  }

  if (plane.state !== 'air') return null;

  // In the air: climb from pitch and speed, sink when slow.
  const pitchRad = degToRad(plane.pitchDeg);
  let climb = plane.speed * Math.sin(pitchRad);
  if (plane.speed < STALL_SPEED) {
    // Stalled: the nose drops and the plane sinks fast.
    climb -= (STALL_SPEED - plane.speed) * 1.6;
    plane.pitchDeg += (0 - plane.pitchDeg) * Math.min(1, dt * 1.5);
  }
  plane.verticalSpeed = climb;
  plane.y += climb * dt;
  plane.x += forwardX * plane.speed * Math.cos(pitchRad) * dt;
  plane.z += forwardZ * plane.speed * Math.cos(pitchRad) * dt;

  // Soft world edge: steer the pilot back instead of a hard wall.
  const dist = Math.hypot(plane.x, plane.z);
  if (dist > 3800) {
    plane.headingDeg = (plane.headingDeg + 180 + 360) % 360;
    plane.x = (plane.x / dist) * 3700;
    plane.z = (plane.z / dist) * 3700;
  }

  const ground = groundHeight(plane.x, plane.z);
  if (plane.y <= ground + 1.2) {
    // Touching down: a gentle, slow, runway-aligned arrival is a landing,
    // whether or not every ring is done (an early landing just pays less).
    // Either direction counts: runway 27 heading north, or runway 09
    // heading south down the same strip.
    const heading = plane.headingDeg;
    const aligned =
      heading < 18 || heading > 342 || (heading > 162 && heading < 198);
    const gentle = plane.verticalSpeed > -8 && Math.abs(plane.pitchDeg) < 12;
    if (onStrip(plane.x, plane.z) && plane.speed < 48 && aligned && gentle) {
      plane.state = 'landed';
      plane.y = ground + 1.5;
      plane.speed = Math.min(plane.speed, 20);
      return 'landed';
    }
    // Anything else at ground level is a crash.
    plane.state = 'crashed';
    plane.y = ground + 1.2;
    return 'crashed';
  }
  return null;
}

// Score for passing a ring: base points plus a bonus for a clean, fast line.
export function ringScore(plane, ring) {
  const speedBonus = Math.round(plane.speed * 0.4);
  return 100 + speedBonus;
}

// Reset the plane to the start of the runway, fresh tanks and a fresh course.
export function resetAircraft(plane) {
  const fresh = makeAircraft();
  Object.assign(plane, fresh);
}

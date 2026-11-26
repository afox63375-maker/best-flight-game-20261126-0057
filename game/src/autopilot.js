// A simple autopilot: points the plane at a target (the next ring, or
// the runway threshold on final) and manages throttle and pitch so the
// plane flies a clean line. Used by the ?shot= scenes so each screenshot
// shows real play, and by the title screen as an attract-mode demo.
import { groundHeight } from './terrain.js';
import { RUNWAY } from './course.js';

function angleDifference(targetDeg, currentDeg) {
  let diff = (targetDeg - currentDeg) % 360;
  if (diff > 180) diff -= 360;
  if (diff < -180) diff += 360;
  return diff;
}

// Bearing in degrees from the plane to a world point (0 = north).
function bearingTo(plane, tx, tz) {
  return (Math.atan2(tx - plane.x, tz - plane.z) * 180) / Math.PI;
}

// Steer the plane toward a point at a target altitude. maxPitch caps how
// hard the nose moves, so a final approach descends gently.
export function steerToward(plane, tx, ty, tz, desiredSpeed, maxPitch) {
  const bearing = bearingTo(plane, tx, tz);
  const turnError = angleDifference(bearing, plane.headingDeg);
  // Bank into the turn, harder for a bigger heading error.
  plane.input.bank = Math.max(-1, Math.min(1, turnError / 28));
  // Pitch to hold the target altitude, easing off near the ground.
  const altitudeError = ty - plane.y;
  const pitchLimit = maxPitch === undefined ? 1 : maxPitch;
  const pitchCommand = Math.max(-pitchLimit, Math.min(pitchLimit, altitudeError / 55));
  plane.input.pitch = pitchCommand;
  // Throttle toward the desired speed.
  plane.input.throttleUp = plane.speed < desiredSpeed;
  plane.input.throttleDown = plane.speed > desiredSpeed + 6;
}

// One autopilot step: pick the current target and steer toward it.
export function autopilotStep(plane, rings, nextRingIndex, phase) {
  if (phase === 'final') {
    // Land on the runway in two legs: first fly north of the field and
    // high (leg 1), then turn onto a straight, shallow final from the
    // north, heading south down the runway (leg 2). The turn and the
    // descent stay separate, so the plane arrives lined up and on slope
    // instead of chasing the threshold through a turn.
    const groundAtThreshold = groundHeight(RUNWAY.x, 60);
    const threshold = { x: RUNWAY.x, y: groundAtThreshold + 26, z: 60 };
    const dist = Math.hypot(plane.x - threshold.x, plane.z - threshold.z);
    if (plane._finalLeg !== 2) {
      const setup = { x: RUNWAY.x, y: groundHeight(RUNWAY.x, 1400) + 90, z: 1400 };
      const setupDist = Math.hypot(plane.x - setup.x, plane.z - setup.z);
      const alreadyLinedUp =
        setupDist < 200 ||
        (Math.abs(plane.x) < 60 && plane.z > 800 && Math.abs(plane.headingDeg - 180) < 30);
      if (alreadyLinedUp) {
        plane._finalLeg = 2;
      } else {
        steerToward(plane, setup.x, setup.y, setup.z, 55, 0.8);
        return;
      }
    }
    // Leg 2: track the runway centreline southbound, descending on a
    // 7-degree slope to the threshold. Steer at the line itself, not at
    // a point on it: aiming at a point makes the pilot orbit the point
    // instead of flying straight down the runway. The heading target
    // leans into the centreline in proportion to the cross-track error,
    // so the correction eases off as the plane lines up. Far out the
    // nose may drop hard to catch the slope; close in it flares, so
    // the touchdown stays gentle.
    const crossTrack = plane.x - RUNWAY.x;
    const headingTarget = 180 + Math.max(-1, Math.min(1, crossTrack / 100)) * 30;
    const turnError = angleDifference(headingTarget, plane.headingDeg);
    plane.input.bank = Math.max(-1, Math.min(1, turnError / 28));
    const remaining = Math.max(0, plane.z - 60);
    let slopeAltitude = groundAtThreshold + 8 + Math.max(0, remaining - 100) * 0.12;
    // Past the threshold and low, aim at the ground itself so the plane
    // settles onto the runway instead of levelling off 8 m above it.
    if (remaining === 0 && plane.y < 14) slopeAltitude = groundAtThreshold + 1.5;
    const pitchLimit = remaining < 150 ? 0.3 : 0.8;
    plane.input.pitch = Math.max(-pitchLimit, Math.min(pitchLimit, (slopeAltitude - plane.y) / 25));
    plane.input.throttleUp = plane.speed < 40;
    plane.input.throttleDown = plane.speed > 46;
    return;
  }
  const ring = rings[nextRingIndex];
  if (!ring) {
    // Course complete: head for the runway and land.
    autopilotStep(plane, rings, nextRingIndex, 'final');
    return;
  }
  steerToward(plane, ring.x, ring.y, ring.z, 68);
}

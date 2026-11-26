// Skyline Courier — the game itself: state machine, input, scoring and
// the frame loop. The world (plane, rings, score) lives here; the flight
// model, the renderer, the instruments and the sound each live in their
// own file.
import { makeAircraft, stepAircraft, ringScore, resetAircraft } from './aircraft.js';
import { buildRingCourse, RING_COUNT } from './course.js';
import { groundHeight } from './terrain.js';
import { makeCamera, chaseCamera, drawWorld } from './renderer.js';
import { drawHud, drawOverlayPanel, formatTime } from './instruments.js';
import { makeSoundEngine } from './audio.js';
import { autopilotStep } from './autopilot.js';
import { parseShotQuery, fastForwardShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const sound = makeSoundEngine();

// The world: everything one frame of play needs.
const world = {
  plane: makeAircraft(),
  rings: buildRingCourse(),
  nextRingIndex: 0,
  score: 0,
  ringsPassed: 0,
  ringsTotal: RING_COUNT,
  elapsedSec: 0,
  shotPhase: 'course',
  autopilotOn: false,
  screen: 'title', // title | flying | paused | landed | crashed
  message: '',
  messageUntil: 0,
  flashRing: 0,
  nextRingHint: 'FLY THROUGH THE GOLD RING',
  fuelLow: false,
  startedAt: 0,
};

// Step the physics and check the rings. Returns the physics event.
world.stepPhysics = function stepPhysics(dt) {
  const plane = world.plane;
  const beforeX = plane.x;
  const beforeY = plane.y;
  const beforeZ = plane.z;
  const event = stepAircraft(plane, dt, world.rings, world.nextRingIndex);
  world.checkRingPass(beforeX, beforeY, beforeZ);
  return event;
};

// Did the plane just fly through the next ring? The ring is a hoop whose
// plane faces the approach direction; a pass is crossing that plane
// inside the hoop's radius.
world.checkRingPass = function checkRingPass(bx, by, bz) {
  const ring = world.rings[world.nextRingIndex];
  if (!ring || ring.passed) return;
  const approachRad = (ring.approachDeg * Math.PI) / 180;
  const nx = Math.sin(approachRad);
  const nz = Math.cos(approachRad);
  const beforeAlong = (bx - ring.x) * nx + (bz - ring.z) * nz;
  const afterAlong =
    (world.plane.x - ring.x) * nx + (world.plane.z - ring.z) * nz;
  // The plane approaches from the negative side of the hoop's plane
  // (behind it) and crosses to the positive side (through it).
  if (beforeAlong < 0 && afterAlong >= 0) {
    // Crossed the hoop's plane: how far from its centre?
    const dx = world.plane.x - ring.x;
    const dy = world.plane.y - ring.y;
    const dz = world.plane.z - ring.z;
    const along = dx * nx + dz * nz;
    const radial = Math.hypot(dx - nx * along, dy, dz - nz * along);
    if (radial < ring.radius) {
      ring.passed = true;
      world.ringsPassed++;
      world.nextRingIndex++;
      const points = ringScore(world.plane, ring);
      world.score += points;
      world.flashRing = 1;
      world.message = '+' + points + '  RING ' + world.ringsPassed + ' OF ' + world.ringsTotal;
      world.messageUntil = performance.now() + 1800;
      sound.ringChime();
      world.nextRingHint =
        world.nextRingIndex < world.ringsTotal
          ? 'RING ' + (world.nextRingIndex + 1) + ' AHEAD — FOLLOW THE GOLD HOOP'
          : 'ALL RINGS DONE — LAND ON RUNWAY 27';
    }
  }
};

world.onTakeoff = function onTakeoff() {
  world.message = 'AIRBORNE — FLY THROUGH THE GOLD RINGS';
  world.messageUntil = performance.now() + 2200;
};

function startFlight() {
  resetAircraft(world.plane);
  world.rings = buildRingCourse();
  world.nextRingIndex = 0;
  world.score = 0;
  world.ringsPassed = 0;
  world.elapsedSec = 0;
  world.nextRingHint = 'FLY THROUGH THE GOLD RING';
  world.fuelLow = false;
  world.screen = 'flying';
  world.startedAt = performance.now();
  sound.start();
}

function endFlight(landed) {
  world.screen = landed ? 'landed' : 'crashed';
  if (landed) {
    // A full course pays a big landing bonus; an early landing pays a
    // small one for bringing the plane home in one piece.
    const allRings = world.nextRingIndex >= world.ringsTotal;
    const timeBonus = allRings ? Math.max(0, 2400 - Math.floor(world.elapsedSec) * 10) : 0;
    world.score += allRings ? 500 + timeBonus : 100;
    sound.fanfare();
  } else {
    sound.thud(true);
  }
}

// Keyboard: W/S throttle, arrows or A/D bank, Up/Down pitch, P pause,
// R restart, Enter/click to start.
const keys = new Set();
window.addEventListener('keydown', (event) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) {
    event.preventDefault();
  }
  keys.add(event.key.toLowerCase());
  sound.start();
  if (event.key === 'Enter' || event.key === ' ') {
    if (world.screen === 'title' || world.screen === 'landed' || world.screen === 'crashed') {
      startFlight();
    }
  }
  if (event.key.toLowerCase() === 'p' && world.screen === 'flying') world.screen = 'paused';
  else if (event.key.toLowerCase() === 'p' && world.screen === 'paused') world.screen = 'flying';
  if (event.key.toLowerCase() === 'r' && world.screen !== 'title') startFlight();
});
window.addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()));
canvas.addEventListener('click', () => {
  sound.start();
  if (world.screen === 'title' || world.screen === 'landed' || world.screen === 'crashed') {
    startFlight();
  }
});

function readInput() {
  const plane = world.plane;
  const left = keys.has('arrowleft') || keys.has('a');
  const right = keys.has('arrowright') || keys.has('d');
  const pitchUp = keys.has('arrowup');
  const pitchDown = keys.has('arrowdown');
  plane.input.bank = (left ? -1 : 0) + (right ? 1 : 0);
  plane.input.pitch = (pitchUp ? 1 : 0) + (pitchDown ? -1 : 0);
  plane.input.throttleUp = keys.has('w');
  plane.input.throttleDown = keys.has('s');
}

function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  canvas.width = Math.max(640, Math.floor(rect.width));
  canvas.height = Math.max(480, Math.floor(rect.height));
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

const camera = makeCamera();
let lastTime = performance.now();

function drawTitle() {
  // The world is already drawn by the frame loop; the title is an overlay.
  drawOverlayPanel(ctx, canvas.width, canvas.height, [
    { text: 'SKYLINE COURIER', bold: true, size: 34, colour: '#ffb62e' },
    { text: 'A valley flight: take off, thread eight golden rings, land on runway 27.', size: 16 },
    { text: 'W / S — throttle      A / D or ← → — bank      ↑ / ↓ — pitch', size: 15 },
    { text: 'P — pause      R — restart      Fuel burns: mind the gauge.', size: 15 },
    { text: 'Press ENTER or click to take off', bold: true, size: 18, colour: '#7fd4ff' },
  ], '#ffb62e');
}

function drawEndScreen(landed) {
  drawOverlayPanel(ctx, canvas.width, canvas.height, landed
    ? [
        { text: 'SORTIE COMPLETE', bold: true, size: 30, colour: '#9fd6a8' },
        { text: 'Rings ' + world.ringsPassed + ' of ' + world.ringsTotal + '  ·  Time ' + formatTime(world.elapsedSec), size: 17 },
        { text: 'FINAL SCORE  ' + world.score, bold: true, size: 22, colour: '#ffb62e' },
        { text: 'Press ENTER or click to fly again', size: 15 },
      ]
    : [
        { text: 'CRASHED', bold: true, size: 30, colour: '#ff6b5e' },
        { text: 'The valley wins this round. Rings cleared: ' + world.ringsPassed + ' of ' + world.ringsTotal + '.', size: 16 },
        { text: 'SCORE  ' + world.score, bold: true, size: 20, colour: '#ffb62e' },
        { text: 'Press ENTER or click to try again', size: 15 },
      ], landed ? '#9fd6a8' : '#ff6b5e');
}

function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  const plane = world.plane;

  if (world.screen === 'flying') {
    if (world.autopilotOn) {
      autopilotStep(plane, world.rings, world.nextRingIndex, world.shotPhase);
    } else {
      readInput();
    }
    const event = world.stepPhysics(dt);
    world.elapsedSec += dt;
    world.fuelLow = plane.fuel < 25;
    if (event === 'takeoff') world.onTakeoff();
    if (event === 'landed') endFlight(true);
    if (event === 'crashed') endFlight(false);
    sound.update(plane.throttle, plane.speed, plane.state === 'air');
  }

  chaseCamera(camera, plane);
  drawWorld(ctx, canvas.width, canvas.height, camera, plane, world.rings, world.nextRingIndex);

  if (world.screen === 'title') {
    drawTitle();
  } else if (world.screen === 'paused') {
    drawHud(ctx, canvas.width, canvas.height, plane, world);
    drawOverlayPanel(ctx, canvas.width, canvas.height, [
      { text: 'PAUSED', bold: true, size: 28, colour: '#7fd4ff' },
      { text: 'Press P to keep flying', size: 16 },
    ], '#7fd4ff');
  } else if (world.screen === 'landed' || world.screen === 'crashed') {
    drawHud(ctx, canvas.width, canvas.height, plane, world);
    drawEndScreen(world.screen === 'landed');
  } else {
    drawHud(ctx, canvas.width, canvas.height, plane, world);
    if (now < world.messageUntil) {
      ctx.fillStyle = '#ffb62e';
      ctx.font = 'bold 24px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(world.message, canvas.width / 2, 150);
    }
  }
  requestAnimationFrame(frame);
}

// Screenshot scenes: fast-forward the real game before the first frame.
const shot = parseShotQuery(window.location.search);
if (shot) {
  world.screen = 'flying';
  world.shotPhase = shot.scene.phase;
  world.shotSwitchAt = shot.scene.switchAt;
  world.startedAt = performance.now();
  fastForwardShot(world, shot.scene.seconds);
  world.elapsedSec = shot.scene.seconds;
  window.__skylineShot = shot.name;
}
window.__skylineReady = true;
requestAnimationFrame(frame);

// Screenshot scenes: ?shot=cover|flight|rings|landing&seed=1 plays the
// real rules forward from a fresh seeded world with the autopilot flying,
// fast-forwarded in fixed steps before the first paint, so each frame is
// exactly what real play looks like at that moment. The same query also
// drives shots.json, which names the files the screenshots are taken as.
import { autopilotStep } from './autopilot.js';

// How long each scene fast-forwards before its frame is taken (seconds).
// Tuned so the cover shows a ring ahead, flight shows mid-course, rings
// shows a hoop close up, and landing shows the runway on final.
export const SHOT_SCENES = {
  cover: { seconds: 22, phase: 'course' },
  flight: { seconds: 52, phase: 'course' },
  rings: { seconds: 74, phase: 'course' },
  // Landing: fly the course for most of the sortie, then switch to the
  // final approach for the last stretch, so the frame catches the plane
  // low over the runway on short final.
  landing: { seconds: 118, phase: 'final', switchAt: 60 },
};

export function parseShotQuery(search) {
  const params = new URLSearchParams(search);
  const shot = params.get('shot');
  if (!shot || !SHOT_SCENES[shot]) return null;
  const seed = Number(params.get('seed') || 1);
  return { name: shot, seed, scene: SHOT_SCENES[shot] };
}

// Fast-forward the world: run the autopilot and the physics in fixed
// 1/60 s steps, checking rings as a real flight would, so the scene's
// score, rings and position are all genuine.
export function fastForwardShot(world, seconds) {
  const steps = Math.round(seconds * 60);
  const dt = 1 / 60;
  const switchAt = world.shotSwitchAt;
  for (let i = 0; i < steps; i++) {
    if (world.plane.state === 'crashed' || world.plane.state === 'landed') break;
    // A landing scene flies the course first, then the final approach.
    const phase =
      switchAt !== undefined && i / 60 < switchAt ? 'course' : world.shotPhase;
    autopilotStep(world.plane, world.rings, world.nextRingIndex, phase);
    const event = world.stepPhysics(dt);
    if (event === 'takeoff') world.onTakeoff();
  }
  // Keep the autopilot flying after the fast-forward so the live frame
  // stays on its line while the screenshot is taken. The toast message
  // is wall-clock based, so clear it: the fast-forward already spent it.
  world.autopilotOn = true;
  world.message = '';
  world.messageUntil = 0;
}

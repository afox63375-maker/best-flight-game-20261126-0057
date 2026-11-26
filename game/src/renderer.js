// The chase-view renderer: a hand-rolled perspective projection that
// draws the valley as projected terrain cells, the runway as a marked
// strip, the rings as glowing hoops and the plane itself as a banked
// vector drawing in the lower centre of the frame.
import { groundHeight, cellColour, shadeColour, CELL, WORLD_HALF } from './terrain.js';
import { RUNWAY } from './course.js';

const VIEW_DISTANCE = 2600; // metres of terrain drawn ahead
const FOV_DEG = 62;

function degToRad(d) {
  return (d * Math.PI) / 180;
}

// A camera: position, where it looks, and how much it rolls with the plane.
export function makeCamera() {
  return { x: 0, y: 0, z: 0, yawDeg: 0, pitchDeg: 0, rollDeg: 0 };
}

// Chase the plane from behind and above, looking a little ahead of it.
export function chaseCamera(camera, plane) {
  const headingRad = degToRad(plane.headingDeg);
  const backX = -Math.sin(headingRad);
  const backZ = -Math.cos(headingRad);
  camera.x = plane.x + backX * 17;
  camera.y = plane.y + 5.2;
  camera.z = plane.z + backZ * 17;
  camera.yawDeg = plane.headingDeg;
  camera.pitchDeg = -plane.pitchDeg * 0.45 - 3;
  camera.rollDeg = plane.rollDeg * 0.35;
}

// Rotate a world point into camera space (forward is +z, up is +y).
function cameraSpace(camera, wx, wy, wz) {
  const dx = wx - camera.x;
  const dy = wy - camera.y;
  const dz = wz - camera.z;
  const yaw = degToRad(camera.yawDeg);
  const cosYaw = Math.cos(yaw);
  const sinYaw = Math.sin(yaw);
  let cx = dx * cosYaw - dz * sinYaw;
  let cz = dx * sinYaw + dz * cosYaw;
  let cy = dy;
  const pitch = degToRad(camera.pitchDeg);
  const cosP = Math.cos(pitch);
  const sinP = Math.sin(pitch);
  const ty = cy * cosP - cz * sinP;
  const tz = cy * sinP + cz * cosP;
  cy = ty;
  cz = tz;
  const roll = degToRad(camera.rollDeg);
  const cosR = Math.cos(roll);
  const sinR = Math.sin(roll);
  const rx = cx * cosR - cy * sinR;
  const ry = cx * sinR + cy * cosR;
  return { x: rx, y: ry, z: cz };
}

// Clip a polygon (camera-space points) against the near plane z >= 2, so
// ground right under the camera still draws instead of vanishing when one
// of its corners sits behind the lens.
function clipNearPlane(points) {
  const zMin = 2;
  let out = points;
  const result = [];
  for (let i = 0; i < out.length; i++) {
    const a = out[i];
    const b = out[(i + 1) % out.length];
    const aIn = a.z >= zMin;
    const bIn = b.z >= zMin;
    if (aIn) result.push(a);
    if (aIn !== bIn) {
      const t = (zMin - a.z) / (b.z - a.z);
      result.push({
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        z: zMin,
      });
    }
  }
  return result;
}

// Project a camera-space point to screen space. Returns null when behind
// the lens. Coordinates are clamped to a generous margin around the
// screen so a near-plane-clipped vertex never drags a polygon edge
// diagonally across the whole frame.
function projectCamera(width, height, p) {
  if (p.z < 2) return null;
  const focal = (height / 2) / Math.tan(degToRad(FOV_DEG) / 2);
  const margin = 3000;
  return {
    x: Math.max(-margin, Math.min(width + margin, width / 2 + (p.x / p.z) * focal)),
    y: Math.max(-margin, Math.min(height + margin, height / 2 - (p.y / p.z) * focal)),
    depth: p.z,
    scale: focal / p.z,
  };
}

// Project a world point to screen space. Returns null when behind the lens.
function project(camera, width, height, wx, wy, wz) {
  return projectCamera(width, height, cameraSpace(camera, wx, wy, wz));
}

// Clip a projected 2D polygon against the screen rectangle (with a
// small margin), so a vertex clamped far off screen never drags a
// polygon edge diagonally across the visible frame.
function clipToScreen(points, width, height) {
  const m = 64;
  const bounds = [
    { axis: 'x', min: -m, max: width + m },
    { axis: 'y', min: -m, max: height + m },
  ];
  let out = points;
  for (const { axis, min, max } of bounds) {
    for (const edge of ['min', 'max']) {
      const limit = edge === 'min' ? min : max;
      const next = [];
      for (let i = 0; i < out.length; i++) {
        const a = out[i];
        const b = out[(i + 1) % out.length];
        const aVal = a[axis];
        const bVal = b[axis];
        const aIn = edge === 'min' ? aVal >= limit : aVal <= limit;
        const bIn = edge === 'min' ? bVal >= limit : bVal <= limit;
        if (aIn) next.push(a);
        if (aIn !== bIn) {
          const t = (limit - aVal) / (bVal - aVal);
          next.push({
            x: a.x + (b.x - a.x) * t,
            y: a.y + (b.y - a.y) * t,
            depth: a.depth + (b.depth - a.depth) * t,
            scale: a.scale + (b.scale - a.scale) * t,
          });
        }
      }
      out = next;
      if (out.length < 3) return null;
    }
  }
  return out;
}

// Project a world-space polygon to screen space, clipped at the near
// plane and then to the screen rectangle. Returns null when the whole
// polygon is behind the lens or off screen.
function projectPolygon(camera, width, height, corners) {
  const camPoints = corners.map(([x, y, z]) => cameraSpace(camera, x, y, z));
  const clipped = clipNearPlane(camPoints);
  if (clipped.length < 3) return null;
  const projected = clipped.map((p) => projectCamera(width, height, p));
  return clipToScreen(projected, width, height);
}

function drawSky(ctx, width, height, plane) {
  const horizon = height * 0.52 - plane.pitchDeg * 6;
  const sky = ctx.createLinearGradient(0, 0, 0, horizon + 120);
  sky.addColorStop(0, '#2e5fa3');
  sky.addColorStop(0.55, '#7fb0dd');
  sky.addColorStop(1, '#f6d9a0');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, horizon + 120);
  // Low sun, warm and hazy.
  const sunX = width * 0.78;
  const sunY = horizon - 70;
  const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 150);
  glow.addColorStop(0, 'rgba(255, 236, 180, 0.95)');
  glow.addColorStop(0.35, 'rgba(255, 210, 130, 0.45)');
  glow.addColorStop(1, 'rgba(255, 210, 130, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - 160, sunY - 160, 320, 320);
  // A few soft clouds, placed by seed so they never drift between runs.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  const clouds = [
    [0.12, 0.14, 150, 26],
    [0.34, 0.09, 190, 30],
    [0.58, 0.17, 120, 22],
    [0.88, 0.11, 170, 28],
  ];
  for (const [fx, fy, w, h] of clouds) {
    ctx.beginPath();
    ctx.ellipse(width * fx, height * fy, w, h, 0, 0, Math.PI * 2);
    ctx.ellipse(width * fx + 40, height * fy + 8, w * 0.6, h * 0.7, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Haze band above the horizon.
  ctx.fillStyle = 'rgba(246, 217, 160, 0.35)';
  ctx.fillRect(0, horizon - 6, width, 40);
}

function drawTerrain(ctx, width, height, camera, plane) {
  const headingRad = degToRad(plane.headingDeg);
  const fwdX = Math.sin(headingRad);
  const fwdZ = Math.cos(headingRad);
  const rightX = Math.cos(headingRad);
  const rightZ = -Math.sin(headingRad);
  // Terrain rows from far to near so near cells paint over far ones.
  const rowCount = Math.ceil(VIEW_DISTANCE / CELL);
  for (let row = rowCount; row >= 0; row--) {
    const ahead = row * CELL;
    const centreX = camera.x + fwdX * ahead;
    const centreZ = camera.z + fwdZ * ahead;
    // Lateral span grows with distance (the view widens as it recedes).
    const halfSpan = 500 + ahead * 0.55;
    const colCount = Math.ceil((halfSpan * 2) / CELL);
    for (let col = -colCount; col <= colCount; col++) {
      const wx = centreX + rightX * col * CELL;
      const wz = centreZ + rightZ * col * CELL;
      if (Math.abs(wx) > WORLD_HALF || Math.abs(wz) > WORLD_HALF) continue;
      const ix = Math.floor(wx / CELL);
      const iz = Math.floor(wz / CELL);
      // Near the camera a 200 m cell projects to a huge, distorted quad
      // whose corners can sit on different hillsides, so close rows are
      // drawn as 4x4 smaller quads that follow the ground properly.
      const sub = ahead < 600 ? 4 : 1;
      const step = CELL / sub;
      const baseColour = cellColour(ix, iz);
      for (let sx = 0; sx < sub; sx++) {
        for (let sz = 0; sz < sub; sz++) {
          drawTerrainQuad(ctx, width, height, camera, ix * CELL + sx * step, iz * CELL + sz * step, step, baseColour);
        }
      }
    }
  }
}

// Draw one terrain quad (a square of ground at the given corner and size).
function drawTerrainQuad(ctx, width, height, camera, x0, z0, size, baseColour) {
  const quad = projectPolygon(camera, width, height, [
    [x0, groundHeight(x0, z0), z0],
    [x0 + size, groundHeight(x0 + size, z0), z0],
    [x0 + size, groundHeight(x0 + size, z0 + size), z0 + size],
    [x0, groundHeight(x0, z0 + size), z0 + size],
  ]);
  if (!quad) return;
  // Skip cells entirely off screen.
  const minX = Math.min(...quad.map((p) => p.x));
  const maxX = Math.max(...quad.map((p) => p.x));
  const minY = Math.min(...quad.map((p) => p.y));
  const maxY = Math.max(...quad.map((p) => p.y));
  if (maxX < -40 || minX > width + 40 || maxY < -40 || minY > height + 40) return;
  // Shade by slope: a cell climbing away from the camera is darker.
  const slope = (groundHeight(x0 + size, z0 + size) - groundHeight(x0, z0)) / size;
  const light = 1 - Math.max(-0.25, Math.min(0.25, slope * 0.9));
  ctx.fillStyle = shadeColour(baseColour, light);
  ctx.beginPath();
  ctx.moveTo(quad[0].x, quad[0].y);
  for (let i = 1; i < quad.length; i++) ctx.lineTo(quad[i].x, quad[i].y);
  ctx.closePath();
  ctx.fill();
}

function drawRunway(ctx, width, height, camera) {
  const half = RUNWAY.halfWidth;
  const pts = projectPolygon(camera, width, height, [
    [RUNWAY.x - half, groundHeight(RUNWAY.x - half, RUNWAY.zStart) + 0.4, RUNWAY.zStart],
    [RUNWAY.x + half, groundHeight(RUNWAY.x + half, RUNWAY.zStart) + 0.4, RUNWAY.zStart],
    [RUNWAY.x + half, groundHeight(RUNWAY.x + half, RUNWAY.zEnd) + 0.4, RUNWAY.zEnd],
    [RUNWAY.x - half, groundHeight(RUNWAY.x - half, RUNWAY.zEnd) + 0.4, RUNWAY.zEnd],
  ]);
  if (!pts) return;
  ctx.fillStyle = '#3a3f46';
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.fill();
  // Centreline dashes and threshold bars, one segment at a time.
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 2;
  for (let z = RUNWAY.zStart + 20; z < RUNWAY.zEnd - 10; z += 40) {
    const a = project(camera, width, height, RUNWAY.x, groundHeight(RUNWAY.x, z) + 0.5, z);
    const b = project(camera, width, height, RUNWAY.x, groundHeight(RUNWAY.x, z + 22) + 0.5, z + 22);
    if (!a || !b) continue;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  // Runway numbers painted near each threshold: "27" at the south end
  // (landing northbound) and "09" at the north end (landing southbound).
  const labelSouth = project(camera, width, height, RUNWAY.x, groundHeight(RUNWAY.x, -220) + 0.6, -220);
  if (labelSouth && labelSouth.depth < 1200) {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = 'bold ' + Math.max(10, Math.round(labelSouth.scale * 14)) + 'px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('27', labelSouth.x, labelSouth.y);
  }
  const labelNorth = project(camera, width, height, RUNWAY.x, groundHeight(RUNWAY.x, 220) + 0.6, 220);
  if (labelNorth && labelNorth.depth < 1200) {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = 'bold ' + Math.max(10, Math.round(labelNorth.scale * 14)) + 'px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('09', labelNorth.x, labelNorth.y);
  }
}

function drawRing(ctx, width, height, camera, ring, isNext) {
  const segments = 24;
  const pts = [];
  // The hoop stands vertical, facing the approach direction.
  const approachRad = degToRad(ring.approachDeg);
  const sideX = Math.cos(approachRad);
  const sideZ = -Math.sin(approachRad);
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    const wx = ring.x + sideX * Math.cos(a) * ring.radius;
    const wy = ring.y + Math.sin(a) * ring.radius;
    const wz = ring.z + sideZ * Math.cos(a) * ring.radius;
    const p = project(camera, width, height, wx, wy, wz);
    if (!p) return; // partly behind the lens: skip the whole hoop this frame
    // A hoop right at the lens projects to extreme coordinates whose
    // edges would slash across the frame: skip it for a frame or two.
    if (p.x < -500 || p.x > width + 500 || p.y < -500 || p.y > height + 500) return;
    pts.push(p);
  }
  const centre = project(camera, width, height, ring.x, ring.y, ring.z);
  if (!centre) return;
  const glowColour = isNext ? '#ffb62e' : '#7fd4ff';
  ctx.save();
  ctx.shadowColor = glowColour;
  ctx.shadowBlur = isNext ? 22 : 10;
  ctx.strokeStyle = glowColour;
  ctx.lineWidth = isNext ? 7 : 4;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
  if (isNext) {
    // A chevron inside the next ring, pointing the way through.
    const r = centre.scale * ring.radius * 0.45;
    ctx.fillStyle = 'rgba(255, 182, 46, 0.9)';
    ctx.beginPath();
    ctx.moveTo(centre.x, centre.y - r);
    ctx.lineTo(centre.x + r * 0.7, centre.y + r * 0.5);
    ctx.lineTo(centre.x - r * 0.7, centre.y + r * 0.5);
    ctx.closePath();
    ctx.fill();
  }
}

function drawAircraft(ctx, width, height, plane) {
  // The plane sits low-centre, drawn as a banked vector prop plane seen
  // from behind and slightly above. Banking rolls the whole drawing.
  const cx = width / 2;
  const cy = height * 0.66;
  ctx.save();
  ctx.translate(cx, cy);
  // Banking right (positive roll) drops the right wing, as seen from behind.
  ctx.rotate(degToRad(plane.rollDeg));
  ctx.scale(1, 1 - Math.abs(plane.rollDeg) * 0.002);
  // Propeller disc, a translucent blur ahead of the nose.
  ctx.fillStyle = 'rgba(200, 210, 225, 0.35)';
  ctx.beginPath();
  ctx.ellipse(0, -58, 7, 34, 0, 0, Math.PI * 2);
  ctx.fill();
  // Fuselage: cream body with a red cheatline and a blue tail band.
  ctx.fillStyle = '#f2ede2';
  ctx.beginPath();
  ctx.moveTo(0, -66);
  ctx.quadraticCurveTo(14, -30, 12, 34);
  ctx.quadraticCurveTo(10, 62, 0, 66);
  ctx.quadraticCurveTo(-10, 62, -12, 34);
  ctx.quadraticCurveTo(-14, -30, 0, -66);
  ctx.fill();
  ctx.fillStyle = '#c0392b';
  ctx.fillRect(-11, -8, 22, 7);
  ctx.fillStyle = '#2e5fa3';
  ctx.fillRect(-9, 44, 18, 6);
  // Canopy, catching the sun.
  ctx.fillStyle = '#9fd0e8';
  ctx.beginPath();
  ctx.ellipse(0, -34, 7, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.beginPath();
  ctx.ellipse(-2, -40, 3, 6, -0.4, 0, Math.PI * 2);
  ctx.fill();
  // Wings, swept slightly back, red tips.
  ctx.fillStyle = '#e8e2d2';
  ctx.beginPath();
  ctx.moveTo(-12, -6);
  ctx.lineTo(-118, 26);
  ctx.lineTo(-112, 40);
  ctx.lineTo(-10, 16);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(12, -6);
  ctx.lineTo(118, 26);
  ctx.lineTo(112, 40);
  ctx.lineTo(10, 16);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#c0392b';
  ctx.beginPath();
  ctx.moveTo(-118, 26);
  ctx.lineTo(-96, 30);
  ctx.lineTo(-93, 38);
  ctx.lineTo(-112, 40);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(118, 26);
  ctx.lineTo(96, 30);
  ctx.lineTo(93, 38);
  ctx.lineTo(112, 40);
  ctx.closePath();
  ctx.fill();
  // Tailplane and fin.
  ctx.fillStyle = '#d8d2c2';
  ctx.beginPath();
  ctx.moveTo(-8, 52);
  ctx.lineTo(-46, 66);
  ctx.lineTo(-42, 72);
  ctx.lineTo(-6, 62);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(8, 52);
  ctx.lineTo(46, 66);
  ctx.lineTo(42, 72);
  ctx.lineTo(6, 62);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#2e5fa3';
  ctx.beginPath();
  ctx.moveTo(0, 44);
  ctx.lineTo(-7, 70);
  ctx.lineTo(7, 70);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// Draw one frame of the world (sky, terrain, runway, rings, aircraft).
export function drawWorld(ctx, width, height, camera, plane, rings, nextRingIndex) {
  drawSky(ctx, width, height, plane);
  drawTerrain(ctx, width, height, camera, plane);
  drawRunway(ctx, width, height, camera);
  // Rings far to near.
  const order = rings
    .map((ring, i) => ({ ring, i }))
    .sort((a, b) => {
      const da = Math.hypot(a.ring.x - plane.x, a.ring.z - plane.z);
      const db = Math.hypot(b.ring.x - plane.x, b.ring.z - plane.z);
      return db - da;
    });
  for (const { ring, i } of order) {
    if (ring.passed) continue;
    drawRing(ctx, width, height, camera, ring, i === nextRingIndex);
  }
  drawAircraft(ctx, width, height, plane);
}

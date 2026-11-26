// The glass-cockpit HUD: altitude, speed and heading on lit dials, a
// compass strip, score, rings remaining, throttle and fuel gauges, and the
// title / pause / game-over overlays. Everything is drawn in canvas so the
// instruments are part of the screenshot, not DOM chrome.
import { FUEL_CAPACITY } from './aircraft.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function dialFace(ctx, cx, cy, radius) {
  const face = ctx.createRadialGradient(cx - 6, cy - 8, 4, cx, cy, radius);
  face.addColorStop(0, '#1c2733');
  face.addColorStop(1, '#0a121b');
  ctx.fillStyle = face;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#5a6b7d';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(120, 200, 255, 0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, radius - 5, 0, Math.PI * 2);
  ctx.stroke();
}

// A round gauge with ticks, a needle and a digital readout underneath.
export function drawRoundGauge(ctx, cx, cy, radius, value, maxValue, unit, label, needleColour) {
  dialFace(ctx, cx, cy, radius);
  ctx.strokeStyle = '#9fb4c6';
  ctx.fillStyle = '#cfe3f2';
  ctx.lineWidth = 1.5;
  ctx.font = '10px sans-serif';
  ctx.textAlign = 'center';
  for (let i = 0; i <= 10; i++) {
    const frac = i / 10;
    const angle = -Math.PI * 0.75 + frac * Math.PI * 1.5;
    const inner = radius - 12;
    const outer = radius - 5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
    ctx.lineTo(cx + Math.cos(angle) * outer, cy + Math.sin(angle) * outer);
    ctx.stroke();
    if (i % 5 === 0) {
      ctx.fillText(String(Math.round((maxValue * frac) / 10) * 10), cx + Math.cos(angle) * (radius - 24), cy + Math.sin(angle) * (radius - 24) + 3);
    }
  }
  const needleAngle = -Math.PI * 0.75 + (value / maxValue) * Math.PI * 1.5;
  ctx.strokeStyle = needleColour;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(needleAngle) * (radius - 14), cy + Math.sin(needleAngle) * (radius - 14));
  ctx.stroke();
  ctx.fillStyle = needleColour;
  ctx.beginPath();
  ctx.arc(cx, cy, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#eaf6ff';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText(String(Math.round(value)) + ' ' + unit, cx, cy + radius * 0.55);
  ctx.fillStyle = '#8fb6d4';
  ctx.font = '10px sans-serif';
  ctx.fillText(label, cx, cy + radius + 16);
}

// The compass strip across the top: ticks every 15 degrees, cardinal
// letters, and the current heading in a lit box.
function drawCompassStrip(ctx, width, headingDeg) {
  const cy = 30;
  const halfSpan = 60; // degrees shown either side of the heading
  ctx.fillStyle = 'rgba(8, 18, 28, 0.55)';
  ctx.fillRect(width / 2 - 210, 8, 420, 44);
  ctx.strokeStyle = 'rgba(160, 200, 235, 0.4)';
  ctx.strokeRect(width / 2 - 210, 8, 420, 44);
  ctx.fillStyle = '#cfe3f2';
  ctx.font = '11px sans-serif';
  ctx.textAlign = 'center';
  for (let d = -halfSpan; d <= halfSpan; d += 15) {
    const deg = Math.round(((headingDeg + d) % 360 + 360) % 360);
    const x = width / 2 + (d / halfSpan) * 200;
    const major = deg % 45 === 0;
    ctx.strokeStyle = major ? '#eaf6ff' : '#7fa3c0';
    ctx.beginPath();
    ctx.moveTo(x, cy - 8);
    ctx.lineTo(x, cy + (major ? 12 : 4));
    ctx.stroke();
    if (major) {
      const label = deg === 0 ? 'N' : deg === 90 ? 'E' : deg === 180 ? 'S' : deg === 270 ? 'W' : String(deg);
      ctx.fillText(label, x, cy + 24);
    }
  }
  // Heading readout in the middle.
  ctx.fillStyle = '#ffb62e';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText(String(Math.round(headingDeg)).padStart(3, '0') + '°', width / 2, cy - 14);
  ctx.strokeStyle = '#ffb62e';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(width / 2, 12);
  ctx.lineTo(width / 2, 20);
  ctx.stroke();
}

// A vertical bar gauge: throttle on the left edge, fuel on the right.
function drawBarGauge(ctx, x, y, w, h, fraction, colour, label, valueText) {
  roundRect(ctx, x, y, w, h, 5);
  ctx.fillStyle = 'rgba(8, 18, 28, 0.6)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(160, 200, 235, 0.5)';
  ctx.lineWidth = 1;
  ctx.stroke();
  const fillH = Math.max(0, (h - 8) * fraction);
  ctx.fillStyle = colour;
  roundRect(ctx, x + 4, y + h - 4 - fillH, w - 8, fillH, 3);
  ctx.fill();
  ctx.fillStyle = '#eaf6ff';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, x + w / 2, y - 6);
  ctx.fillText(valueText, x + w / 2, y + h + 14);
}

function drawAttitudeIndicator(ctx, cx, cy, radius, plane) {
  dialFace(ctx, cx, cy, radius);
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius - 4, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate((-plane.rollDeg * Math.PI) / 180);
  const pitchOffset = Math.max(-radius, Math.min(radius, plane.pitchDeg * 1.6));
  // Sky above the horizon line, ground below it.
  ctx.fillStyle = '#5ea3d6';
  ctx.fillRect(-radius, -radius + pitchOffset - radius, radius * 2, radius * 2);
  ctx.fillStyle = '#8a6a45';
  ctx.fillRect(-radius, pitchOffset, radius * 2, radius * 2);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-radius, pitchOffset);
  ctx.lineTo(radius, pitchOffset);
  ctx.stroke();
  ctx.restore();
  // Fixed wings of the miniature plane.
  ctx.strokeStyle = '#ffb62e';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - radius + 10, cy);
  ctx.lineTo(cx - 8, cy);
  ctx.moveTo(cx + 8, cy);
  ctx.lineTo(cx + radius - 10, cy);
  ctx.stroke();
  ctx.fillStyle = '#8fb6d4';
  ctx.font = '10px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ATTITUDE', cx, cy + radius + 16);
}

// The full HUD over a frame of flight.
export function drawHud(ctx, width, height, plane, game) {
  ctx.textAlign = 'left';
  // Score and rings, top left.
  roundRect(ctx, 12, 10, 210, 74, 8);
  ctx.fillStyle = 'rgba(8, 18, 28, 0.6)';
  ctx.fill();
  ctx.fillStyle = '#ffb62e';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('SCORE ' + game.score, 24, 38);
  ctx.fillStyle = '#cfe3f2';
  ctx.font = '14px sans-serif';
  ctx.fillText('RINGS  ' + game.ringsPassed + ' / ' + game.ringsTotal, 24, 60);
  ctx.fillText('TIME  ' + formatTime(game.elapsedSec), 24, 78);
  // Compass strip, top centre.
  drawCompassStrip(ctx, width, plane.headingDeg);
  // Next-ring hint, top right.
  roundRect(ctx, width - 222, 10, 210, 74, 8);
  ctx.fillStyle = 'rgba(8, 18, 28, 0.6)';
  ctx.fill();
  ctx.fillStyle = '#cfe3f2';
  ctx.font = '14px sans-serif';
  const remaining = game.ringsTotal - game.ringsPassed;
  ctx.fillText(remaining > 0 ? 'NEXT RING  ' + (game.ringsPassed + 1) + ' of ' + game.ringsTotal : 'ALL RINGS DONE', width - 210, 38);
  ctx.fillText(game.nextRingHint, width - 210, 60);
  ctx.fillStyle = game.fuelLow ? '#ff6b5e' : '#9fd6a8';
  ctx.fillText('FUEL  ' + Math.round(plane.fuel) + '%', width - 210, 78);
  // Glass-cockpit dials along the bottom.
  const dialY = height - 78;
  drawRoundGauge(ctx, 92, dialY, 52, plane.speed * 1.944, 200, 'kt', 'AIRSPEED', '#7fd4ff');
  drawRoundGauge(ctx, width - 92, dialY, 52, Math.max(0, plane.y), 600, 'm', 'ALTITUDE', '#ffb62e');
  drawAttitudeIndicator(ctx, width / 2, dialY, 46, plane);
  // Throttle (left) and fuel (right) bars.
  drawBarGauge(ctx, 18, height - 190, 26, 110, plane.throttle, '#7fd4ff', 'THR', Math.round(plane.throttle * 100) + '%');
  drawBarGauge(ctx, width - 44, height - 190, 26, 110, plane.fuel / FUEL_CAPACITY, plane.fuel < 25 ? '#ff6b5e' : '#9fd6a8', 'FUEL', Math.round(plane.fuel) + '%');
  // Warnings.
  if (plane.state === 'air' && plane.speed < 30) {
    ctx.fillStyle = '#ff6b5e';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('⚠ STALL — LOWER THE NOSE, ADD THROTTLE', width / 2, 96);
  }
  if (plane.fuel < 25 && plane.state === 'air') {
    ctx.fillStyle = '#ff6b5e';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('LOW FUEL — LAND ON RUNWAY 27', width / 2, 120);
  }
}

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  return String(m).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
}

// Centred overlay panel used by the title, pause and end screens.
export function drawOverlayPanel(ctx, width, height, lines, accent) {
  ctx.fillStyle = 'rgba(6, 14, 22, 0.62)';
  ctx.fillRect(0, 0, width, height);
  const panelW = Math.min(640, width - 80);
  const panelH = 44 + lines.length * 30;
  const px = (width - panelW) / 2;
  const py = (height - panelH) / 2;
  roundRect(ctx, px, py, panelW, panelH, 12);
  ctx.fillStyle = 'rgba(10, 22, 34, 0.92)';
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = 'center';
  lines.forEach((line, i) => {
    ctx.fillStyle = line.colour || '#eaf6ff';
    ctx.font = line.bold ? 'bold ' + (line.size || 18) + 'px sans-serif' : (line.size || 16) + 'px sans-serif';
    ctx.fillText(line.text, width / 2, py + 40 + i * 30);
  });
}

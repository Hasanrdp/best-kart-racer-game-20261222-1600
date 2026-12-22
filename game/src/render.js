// Rendering: the whole circuit is painted once onto an offscreen canvas
// (grass, bay, curbs, grandstand, trees), then each frame blits the camera
// window and draws the moving parts — karts, item boxes, peels, sparks.

import { ROAD_HALF, SAMPLES, SHORTCUT, WORLD, sampleAt, scatter } from './track.js';

let worldCanvas = null;

function pathThrough(ctx, pts, close = true) {
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x ?? p[0], p.y ?? p[1]) : ctx.lineTo(p.x ?? p[0], p.y ?? p[1])));
  if (close) ctx.closePath();
}

function strokeTrack(ctx, width, style, dash = null, dashOffset = 0) {
  ctx.save();
  ctx.lineWidth = width; ctx.strokeStyle = style;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (dash) { ctx.setLineDash(dash); ctx.lineDashOffset = dashOffset; }
  pathThrough(ctx, SAMPLES);
  ctx.stroke();
  ctx.restore();
}

function paintWorld() {
  const c = document.createElement('canvas');
  c.width = WORLD.width; c.height = WORLD.height;
  const g = c.getContext('2d');

  // Mown grass: alternating bands plus soft patches.
  g.fillStyle = '#3f9e4d'; g.fillRect(0, 0, WORLD.width, WORLD.height);
  g.fillStyle = 'rgba(255,255,255,0.055)';
  for (let x = 0; x < WORLD.width; x += 256) g.fillRect(x, 0, 128, WORLD.height);
  for (const p of scatter(90, 1234, 0)) {
    g.fillStyle = p.hue > 0.5 ? 'rgba(20,90,35,0.16)' : 'rgba(190,240,150,0.13)';
    g.beginPath(); g.ellipse(p.x, p.y, 90 * p.r, 46 * p.r, p.hue * 3, 0, 7); g.fill();
  }

  // The bay in the south-east corner, with a sandy shore.
  const bay = [[1960, 1600], [2140, 1420], [2380, 1400], [2560, 1460], [2560, 1600]];
  pathThrough(g, bay); g.fillStyle = '#e8d29a'; g.fill();
  const water = [[2020, 1600], [2190, 1460], [2400, 1445], [2560, 1500], [2560, 1600]];
  pathThrough(g, water); g.fillStyle = '#1d7fa8'; g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 4;
  for (let i = 0; i < 5; i++) {
    g.beginPath(); g.arc(2260 + i * 62, 1535 - (i % 2) * 26, 26, 0.2, 2.6); g.stroke();
  }

  // Mud shortcut under the road edges so it reads as a dirt cut.
  g.save();
  g.lineJoin = 'round'; g.lineCap = 'round';
  g.lineWidth = 118; g.strokeStyle = '#8a5a33';
  pathThrough(g, SHORTCUT, false); g.stroke();
  g.lineWidth = 92; g.strokeStyle = '#a06a3c';
  pathThrough(g, SHORTCUT, false); g.stroke();
  g.setLineDash([16, 30]); g.lineWidth = 8; g.strokeStyle = 'rgba(70,42,18,0.55)';
  pathThrough(g, SHORTCUT, false); g.stroke();
  g.restore();

  // Run-off apron, red/white curbs, asphalt, edge lines, centre dashes.
  strokeTrack(g, ROAD_HALF * 2 + 64, '#cbb98a');
  strokeTrack(g, ROAD_HALF * 2 + 30, '#d63a2f');
  strokeTrack(g, ROAD_HALF * 2 + 30, '#f6f2e8', [54, 54]);
  strokeTrack(g, ROAD_HALF * 2, '#3c4148');
  strokeTrack(g, ROAD_HALF * 2 - 14, '#454b54');
  // Edge lines: offset strokes drawn as two thin ribbons of samples.
  for (const side of [-1, 1]) {
    g.save();
    g.strokeStyle = 'rgba(246,242,232,0.92)'; g.lineWidth = 6; g.lineJoin = 'round';
    g.beginPath();
    SAMPLES.forEach((s, i) => {
      const x = s.x + s.nx * side * (ROAD_HALF - 10), y = s.y + s.ny * side * (ROAD_HALF - 10);
      i === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
    });
    g.closePath(); g.stroke(); g.restore();
  }
  strokeTrack(g, 6, 'rgba(255,210,63,0.75)', [34, 42]);

  // Start/finish chequerboard across the road at sample 0.
  const s0 = sampleAt(0);
  g.save();
  g.translate(s0.x, s0.y); g.rotate(s0.angle);
  const sq = 26;
  for (let row = 0; row < 2; row++) {
    for (let col = -4; col < 4; col++) {
      g.fillStyle = (row + col) % 2 === 0 ? '#14161a' : '#f6f2e8';
      g.fillRect(row * sq - sq, col * sq, sq, sq);
    }
  }
  g.restore();

  // Grandstand + tents along the start straight.
  paintGrandstand(g, 760, 1420);
  paintTent(g, 1420, 1455, '#e63b2e'); paintTent(g, 1565, 1455, '#2470c9'); paintTent(g, 1710, 1455, '#f59e0b');
  paintTent(g, 1180, 905, '#8b5cf6'); paintTent(g, 1950, 640, '#14b8a6');

  // Tyre stacks on the outside of the fast corners.
  for (const frac of [0.16, 0.24, 0.38, 0.58, 0.76, 0.94]) {
    const s = sampleAt(Math.floor(frac * SAMPLES.length));
    for (let k = -1; k <= 1; k++) {
      const p = sampleAt(Math.floor(frac * SAMPLES.length) + k * 4);
      paintTyres(g, p.x + p.nx * (ROAD_HALF + 44), p.y + p.ny * (ROAD_HALF + 44));
    }
    void s;
  }

  // Trees and flower beds, kept clear of the road.
  for (const t of scatter(150, 777, ROAD_HALF + 66)) paintTree(g, t.x, t.y, t.r, t.hue);
  for (const f of scatter(46, 31337, ROAD_HALF + 40)) {
    const colors = ['#ff5d8f', '#ffd23f', '#ffffff', '#c084fc'];
    for (let i = 0; i < 7; i++) {
      g.fillStyle = colors[(i + Math.floor(f.hue * 4)) % 4];
      g.beginPath();
      g.arc(f.x + Math.cos(i * 2.4) * 16 * f.r, f.y + Math.sin(i * 2.4) * 11 * f.r, 5, 0, 7);
      g.fill();
    }
  }
  return c;
}

function paintGrandstand(g, x, y) {
  g.save(); g.translate(x, y);
  g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(-212, 34, 440, 26);
  g.fillStyle = '#5b6470'; g.fillRect(-220, -6, 440, 58);
  const crowd = ['#e63b2e', '#ffd23f', '#2470c9', '#f6f2e8', '#2ea86a', '#f27bb5'];
  let seed = 42;
  const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i < 44; i++) {
      g.fillStyle = crowd[Math.floor(rnd() * crowd.length)];
      g.beginPath(); g.arc(-208 + i * 9.7, 4 + row * 12, 4.1, 0, 7); g.fill();
    }
  }
  g.fillStyle = '#e63b2e'; g.fillRect(-232, -34, 464, 26);
  g.fillStyle = '#f6f2e8';
  for (let i = 0; i < 8; i++) g.fillRect(-232 + i * 58, -34, 29, 26);
  g.fillStyle = '#17351f'; g.font = 'bold 17px system-ui, sans-serif'; g.textAlign = 'center';
  g.fillText('SUNSET BAY GRAND PRIX', 0, -15);
  g.restore();
}

function paintTent(g, x, y, color) {
  g.save(); g.translate(x, y);
  g.fillStyle = 'rgba(0,0,0,0.2)';
  g.beginPath(); g.ellipse(6, 34, 62, 15, 0, 0, 7); g.fill();
  for (let i = 0; i < 6; i++) {
    g.fillStyle = i % 2 ? '#f6f2e8' : color;
    g.beginPath();
    g.moveTo(0, -46);
    g.lineTo(-58 + i * 19.4, 30); g.lineTo(-58 + (i + 1) * 19.4, 30);
    g.closePath(); g.fill();
  }
  g.fillStyle = '#8a5a33'; g.fillRect(-2, -62, 4, 18);
  g.fillStyle = color;
  g.beginPath(); g.moveTo(2, -62); g.lineTo(30, -54); g.lineTo(2, -46); g.closePath(); g.fill();
  g.restore();
}

function paintTyres(g, x, y) {
  for (let i = 0; i < 3; i++) {
    g.fillStyle = i % 2 ? '#f6f2e8' : '#d63a2f';
    g.beginPath(); g.arc(x, y - i * 7, 17, 0, 7); g.fill();
    g.fillStyle = '#2b2f36';
    g.beginPath(); g.arc(x, y - i * 7, 8, 0, 7); g.fill();
  }
}

function paintTree(g, x, y, r, hue) {
  g.fillStyle = 'rgba(0,0,0,0.18)';
  g.beginPath(); g.ellipse(x + 10 * r, y + 14 * r, 34 * r, 13 * r, 0, 0, 7); g.fill();
  g.fillStyle = '#7a4a24'; g.fillRect(x - 4 * r, y, 8 * r, 20 * r);
  const greens = ['#1e6b34', '#278544', '#35a355', '#57b96a'];
  for (let i = 0; i < 5; i++) {
    g.fillStyle = greens[(i + Math.floor(hue * 4)) % 4];
    const a = i * 1.26 + hue * 3;
    g.beginPath();
    g.arc(x + Math.cos(a) * 17 * r, y - 12 * r + Math.sin(a) * 13 * r, (24 - i * 2) * r, 0, 7);
    g.fill();
  }
  g.fillStyle = 'rgba(255,255,255,0.16)';
  g.beginPath(); g.arc(x - 10 * r, y - 26 * r, 13 * r, 0, 7); g.fill();
}

/** One kart, drawn nose-up in local space then rotated to its heading. */
export function drawKart(g, r, time) {
  g.save();
  g.translate(r.x, r.y);
  g.fillStyle = 'rgba(0,0,0,0.3)';
  g.beginPath(); g.ellipse(4, 8, 30, 38, 0, 0, 7); g.fill();
  g.rotate(r.angle + Math.PI / 2);

  // Boost flames first, under the body.
  if (r.boost > 0) {
    const flick = 26 + Math.sin(time * 46 + r.index * 3) * 9;
    for (const side of [-13, 13]) {
      const grad = g.createLinearGradient(0, 34, 0, 34 + flick + 26);
      grad.addColorStop(0, '#fff3b0'); grad.addColorStop(0.45, '#ff8c1a'); grad.addColorStop(1, 'rgba(230,59,46,0)');
      g.fillStyle = grad;
      g.beginPath();
      g.moveTo(side - 7, 34); g.lineTo(side, 36 + flick + 26); g.lineTo(side + 7, 34);
      g.closePath(); g.fill();
    }
  }

  // Wheels (front pair steers).
  for (const [wx, wy, front] of [[-27, -22, 1], [27, -22, 1], [-28, 24, 0], [28, 24, 0]]) {
    g.save(); g.translate(wx, wy); if (front) g.rotate(r.steerVis);
    g.fillStyle = '#1b1e24';
    g.beginPath(); g.roundRect(-8, -14, 16, 28, 6); g.fill();
    g.fillStyle = '#9aa3ad';
    g.beginPath(); g.arc(0, 0, 5.5, 0, 7); g.fill();
    g.restore();
  }

  // Body: nose cone, side pods, seat, rear wing.
  g.fillStyle = r.body;
  g.beginPath();
  g.moveTo(0, -42); g.quadraticCurveTo(17, -40, 19, -18);
  g.lineTo(24, 18); g.quadraticCurveTo(24, 34, 12, 35);
  g.lineTo(-12, 35); g.quadraticCurveTo(-24, 34, -24, 18);
  g.lineTo(-19, -18); g.quadraticCurveTo(-17, -40, 0, -42);
  g.closePath(); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.28)';
  g.beginPath(); g.ellipse(-7, -14, 6, 22, 0.12, 0, 7); g.fill();
  g.fillStyle = r.trim;
  g.fillRect(-4, -42, 8, 30);                                  // nose stripe
  g.beginPath(); g.roundRect(-31, 27, 62, 11, 5); g.fill();    // rear wing
  g.fillStyle = '#23262c';
  g.beginPath(); g.roundRect(-15, 2, 30, 30, 9); g.fill();     // seat

  // Driver: suit shoulders, arms to the wheel, helmet with a stripe.
  g.fillStyle = r.trim;
  g.beginPath(); g.ellipse(0, 8, 14, 11, 0, 0, 7); g.fill();
  g.strokeStyle = r.trim; g.lineWidth = 7; g.lineCap = 'round';
  g.beginPath(); g.moveTo(-11, 6); g.lineTo(-8, -9); g.moveTo(11, 6); g.lineTo(8, -9); g.stroke();
  g.strokeStyle = '#23262c'; g.lineWidth = 4;
  g.beginPath(); g.arc(0, -9, 9, 0, 7); g.stroke();            // steering wheel
  g.fillStyle = r.helmet;
  g.beginPath(); g.arc(0, 4, 12.5, 0, 7); g.fill();
  g.fillStyle = r.body;
  g.beginPath(); g.arc(0, 4, 12.5, -0.5, 0.5); g.fill();       // visor band (front)
  g.fillRect(-3, -8.5, 6, 25);                                 // helmet stripe
  g.fillStyle = 'rgba(255,255,255,0.55)';
  g.beginPath(); g.arc(-4.5, -1, 3.6, 0, 7); g.fill();

  // Race number on the nose.
  g.fillStyle = '#ffffff';
  g.beginPath(); g.arc(0, -27, 8.5, 0, 7); g.fill();
  g.fillStyle = '#17351f'; g.font = 'bold 12px system-ui, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(String(r.index + 1), 0, -26.5);
  g.restore();

  // Coconut shield bubble + name tag for rivals.
  if (r.shield > 0) {
    g.save();
    g.strokeStyle = 'rgba(120,255,190,0.9)'; g.lineWidth = 3.5;
    g.fillStyle = 'rgba(80,230,160,0.16)';
    g.beginPath(); g.arc(r.x, r.y, 52 + Math.sin(time * 6) * 2.5, 0, 7); g.fill(); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.65)'; g.lineWidth = 2;
    g.beginPath(); g.arc(r.x, r.y, 44, time * 2, time * 2 + 1.7); g.stroke();
    g.restore();
  }
  if (!r.isPlayer) {
    g.save();
    g.font = 'bold 13px system-ui, sans-serif'; g.textAlign = 'center';
    const w = g.measureText(r.name).width + 14;
    g.fillStyle = 'rgba(10,24,16,0.62)';
    g.beginPath(); g.roundRect(r.x - w / 2, r.y - 72, w, 20, 10); g.fill();
    g.fillStyle = '#ffffff'; g.fillText(r.name, r.x, r.y - 58);
    g.restore();
  }
}

function drawItemBox(g, box, time) {
  if (box.taken > 0) return;
  const bob = Math.sin(time * 3.2 + box.spin) * 5;
  g.save(); g.translate(box.x, box.y + bob);
  g.fillStyle = 'rgba(0,0,0,0.25)';
  g.beginPath(); g.ellipse(0, 24 - bob, 22, 7, 0, 0, 7); g.fill();
  g.rotate(Math.sin(box.spin) * 0.24);
  const grad = g.createLinearGradient(-24, -24, 24, 24);
  grad.addColorStop(0, '#7dd3fc'); grad.addColorStop(0.5, '#38bdf8'); grad.addColorStop(1, '#2563eb');
  g.fillStyle = grad;
  g.beginPath(); g.roundRect(-24, -24, 48, 48, 11); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.95)'; g.lineWidth = 3.5;
  g.beginPath(); g.roundRect(-24, -24, 48, 48, 11); g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 2;
  g.beginPath(); g.roundRect(-16, -16, 32, 32, 8); g.stroke();
  g.fillStyle = '#ffffff'; g.font = 'bold 34px system-ui, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('?', 0, 2);
  g.restore();
}

function drawPad(g, pad, time) {
  g.save(); g.translate(pad.x, pad.y); g.rotate(pad.angle);
  const pulse = 0.72 + Math.sin(time * 7) * 0.28;
  g.fillStyle = `rgba(255,140,26,${0.35 * pulse})`;
  g.beginPath(); g.roundRect(-58, -88, 116, 176, 16); g.fill();
  for (let i = 0; i < 3; i++) {
    g.fillStyle = `rgba(255,${190 - i * 30},40,${pulse})`;
    const x = -34 + i * 34;
    g.beginPath();
    g.moveTo(x + 22, 0); g.lineTo(x - 12, -34); g.lineTo(x - 12, -12);
    g.lineTo(x - 22, 0); g.lineTo(x - 12, 12); g.lineTo(x - 12, 34);
    g.closePath(); g.fill();
  }
  g.restore();
}

function drawPeel(g, peel) {
  g.save(); g.translate(peel.x, peel.y);
  g.fillStyle = 'rgba(0,0,0,0.22)';
  g.beginPath(); g.ellipse(2, 6, 20, 8, 0, 0, 7); g.fill();
  g.fillStyle = '#f5a623';
  for (const a of [-0.9, -0.3, 0.35, 0.95]) {
    g.save(); g.rotate(a);
    g.beginPath(); g.ellipse(0, -13, 6.5, 15, 0, 0, 7); g.fill();
    g.restore();
  }
  g.fillStyle = '#ffd23f';
  g.beginPath(); g.arc(0, 0, 8, 0, 7); g.fill();
  g.fillStyle = '#7c4a12'; g.fillRect(-2, -13, 4, 8);
  g.restore();
}

function drawKite(g, kite, time) {
  g.save(); g.translate(kite.x, kite.y); g.rotate(kite.angle);
  g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(-16, 0);
  g.quadraticCurveTo(-34, Math.sin(time * 14) * 9, -52, Math.cos(time * 11) * 12);
  g.stroke();
  g.fillStyle = '#8b5cf6';
  g.beginPath();
  g.moveTo(26, 0); g.lineTo(-6, -19); g.lineTo(-18, 0); g.lineTo(-6, 19);
  g.closePath(); g.fill();
  g.fillStyle = '#ffd23f';
  g.beginPath();
  g.moveTo(26, 0); g.lineTo(-6, -19); g.lineTo(-2, 0);
  g.closePath(); g.fill();
  g.restore();
}

/**
 * Draw one frame. `view` = { cx, cy, scale } in world units; the canvas is
 * sized by main.js. Particles are plain {x,y,vx,vy,life,color,size}.
 */
export function drawWorld(g, state, view, time) {
  if (!worldCanvas) worldCanvas = paintWorld();
  const { width, height } = g.canvas;
  g.fillStyle = '#2c7a3c'; g.fillRect(0, 0, width, height);
  g.save();
  g.translate(width / 2, height / 2);
  g.scale(view.scale, view.scale);
  g.translate(-view.cx, -view.cy);

  const vx = view.cx - width / view.scale / 2 - 40;
  const vy = view.cy - height / view.scale / 2 - 40;
  g.drawImage(worldCanvas, vx, vy, width / view.scale + 80, height / view.scale + 80,
    vx, vy, width / view.scale + 80, height / view.scale + 80);

  for (const pad of state.pads) drawPad(g, pad, time);
  for (const kart of state.racers) {
    for (const mark of kart.skid) {
      g.save(); g.translate(mark.x, mark.y); g.rotate(mark.a);
      g.fillStyle = `rgba(20,20,24,${Math.min(0.4, mark.life * 0.12)})`;
      g.fillRect(-24, -27, 12, 7); g.fillRect(12, -27, 12, 7);
      g.restore();
    }
  }
  for (const peel of state.hazards.peels) drawPeel(g, peel);
  for (const box of state.boxes) drawItemBox(g, box, time);
  for (const kite of state.hazards.kites) drawKite(g, kite, time);

  const byY = [...state.racers].sort((a, b) => a.y - b.y);
  for (const kart of byY) drawKart(g, kart, time);

  for (const p of state.particles) {
    g.globalAlpha = Math.max(0, Math.min(1, p.life * 2));
    g.fillStyle = p.color;
    g.beginPath(); g.arc(p.x, p.y, p.size, 0, 7); g.fill();
  }
  g.globalAlpha = 1;
  g.restore();

  // Warm sunset vignette over the whole frame.
  const grad = g.createRadialGradient(width / 2, height / 2, height * 0.42, width / 2, height / 2, height * 0.95);
  grad.addColorStop(0, 'rgba(255,170,60,0)');
  grad.addColorStop(1, 'rgba(90,30,60,0.30)');
  g.fillStyle = grad; g.fillRect(0, 0, width, height);
}

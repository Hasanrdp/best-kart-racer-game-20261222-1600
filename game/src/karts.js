// Racers: arcade kart physics (drift, boost, spin), the starting grid,
// lap/progress bookkeeping and the AI drivers who follow the racing line.

import { LAP_SAMPLES, ROAD_HALF, TOTAL_LAPS, nearestSample, sampleAt, surfaceAt } from './track.js';

export const RACER_DEFS = [
  { name: 'YOU',   body: '#e63b2e', trim: '#ffd23f', helmet: '#fff3e0' },
  { name: 'BIMO',  body: '#2470c9', trim: '#bfe3ff', helmet: '#2470c9' },
  { name: 'SARI',  body: '#f27bb5', trim: '#ffffff', helmet: '#7a1f4d' },
  { name: 'DEWA',  body: '#2ea86a', trim: '#ffe9a8', helmet: '#14532d' },
  { name: 'RINA',  body: '#8b5cf6', trim: '#ffd23f', helmet: '#3b1d7a' },
  { name: 'AGUS',  body: '#f59e0b', trim: '#7c2d12', helmet: '#fff7ed' },
  { name: 'LALA',  body: '#14b8a6', trim: '#ffffff', helmet: '#134e4a' },
  { name: 'JOKO',  body: '#475569', trim: '#facc15', helmet: '#0f172a' },
];

const TOP_SPEED = 430;        // world units / second on asphalt
const BOOST_SPEED = 610;
const ACCEL = 340;
const TURN = 2.55;            // rad / second at full lock

export function makeRacers(playerBody) {
  return RACER_DEFS.map((def, i) => ({
    ...def,
    body: i === 0 && playerBody ? playerBody : def.body,
    index: i, isPlayer: i === 0,
    x: 0, y: 0, angle: 0, vx: 0, vy: 0, speed: 0,
    steerVis: 0, drift: 0, driftCharge: 0, boost: 0, spin: 0, shield: 0,
    item: null, itemRoll: 0, finished: false, finishTime: 0,
    sample: 0, progress: 0, lap: 1, place: i + 1, surface: 'road',
    skill: i === 0 ? 1 : 0.90 + ((i * 37) % 10) / 100,   // 0.90..0.99, fixed per rival
    lineOffset: ((i * 53) % 90) - 45,                     // each rival's preferred line
    wobble: i * 1.7, stuck: 0, skid: [],
  }));
}

/** Two-column grid behind the start line (sample 0), pole on the left. */
export function placeOnGrid(racers) {
  racers.forEach((r, i) => {
    const row = Math.floor(i / 2), col = i % 2;
    const back = 64 + row * 98;
    const s = sampleAt(-Math.round(back / 7));
    const side = col === 0 ? -46 : 46;
    r.x = s.x + s.nx * side; r.y = s.y + s.ny * side;
    r.angle = s.angle; r.vx = r.vy = r.speed = 0;
    r.sample = ((LAP_SAMPLES - Math.round(back / 7)) % LAP_SAMPLES);
    r.progress = -back / 7; r.lap = 1; r.finished = false;
    r.item = null; r.boost = r.spin = r.shield = r.drift = r.driftCharge = 0;
    r.skid = [];
  });
}

function wrapDelta(d) {
  if (d > LAP_SAMPLES / 2) return d - LAP_SAMPLES;
  if (d < -LAP_SAMPLES / 2) return d + LAP_SAMPLES;
  return d;
}

/**
 * Advance one kart. `input` = { throttle:-1..1, steer:-1..1, drift:bool }.
 * Velocity is kept in world space and grip pulls it toward the nose, which
 * is what makes a held drift slide wide and then snap straight on release.
 */
export function stepKart(r, input, dt, raceTime) {
  const near = nearestSample(r.x, r.y, r.sample);
  r.progress += wrapDelta(near.index - r.sample);
  r.sample = near.index;
  r.lap = Math.max(1, Math.floor(r.progress / LAP_SAMPLES) + 1);
  r.surface = surfaceAt(r.x, r.y, near.dist);

  if (r.spin > 0) {
    r.spin -= dt;
    r.angle += dt * 11;
    r.vx *= Math.pow(0.12, dt); r.vy *= Math.pow(0.12, dt);
  } else {
    const forward = Math.cos(r.angle) * r.vx + Math.sin(r.angle) * r.vy;
    const wantDrift = input.drift && Math.abs(input.steer) > 0.2 && forward > 190;
    if (wantDrift) {
      r.drift = input.steer;
      r.driftCharge = Math.min(1.6, r.driftCharge + dt);
    } else if (r.drift !== 0) {
      // Releasing a charged drift pays out as boost: blue, then orange.
      if (r.driftCharge > 0.45) r.boost = Math.max(r.boost, r.driftCharge > 1.05 ? 1.5 : 0.8);
      r.drift = 0; r.driftCharge = 0;
    }

    const speedFrac = Math.min(1, Math.abs(forward) / TOP_SPEED);
    const turnRate = TURN * (0.45 + 0.55 * speedFrac) * (r.drift ? 1.45 : 1);
    r.angle += input.steer * turnRate * dt * (forward < -10 ? -1 : 1);
    r.steerVis += ((input.steer * 0.5) - r.steerVis) * Math.min(1, dt * 12);

    let cap = TOP_SPEED * (r.isPlayer ? 1 : r.skill);
    if (r.surface === 'grass') cap = Math.min(cap, 165);
    if (r.surface === 'mud') cap = Math.min(cap, r.boost > 0 ? 520 : 205);
    if (r.boost > 0) { r.boost -= dt; cap = BOOST_SPEED; }

    const power = input.throttle > 0 ? ACCEL : input.throttle < 0 ? -ACCEL * 0.75 : 0;
    r.vx += Math.cos(r.angle) * power * dt;
    r.vy += Math.sin(r.angle) * power * dt;

    // Grip: bleed sideways velocity; drifting keeps more of the slide.
    const fx = Math.cos(r.angle), fy = Math.sin(r.angle);
    const fwd = fx * r.vx + fy * r.vy;
    const side = -fy * r.vx + fx * r.vy;
    const grip = r.drift ? 2.1 : 9.5;
    const keptSide = side * Math.exp(-grip * dt);
    let keptFwd = fwd;
    if (keptFwd > cap) keptFwd += (cap - keptFwd) * Math.min(1, dt * 2.4);
    if (input.throttle === 0) keptFwd *= Math.exp(-0.55 * dt);
    if (keptFwd < -150) keptFwd = -150;
    r.vx = fx * keptFwd - fy * keptSide;
    r.vy = fy * keptFwd + fx * keptSide;
  }

  r.x += r.vx * dt; r.y += r.vy * dt;
  r.speed = Math.hypot(r.vx, r.vy);
  if (r.shield > 0) r.shield -= dt;

  // Skid marks while sliding, capped so a long race stays cheap.
  const sliding = r.drift !== 0 || (r.spin > 0 && r.speed > 60);
  if (sliding && r.speed > 120) {
    r.skid.push({ x: r.x, y: r.y, a: r.angle, life: 5 });
    if (r.skid.length > 140) r.skid.shift();
  }
  for (const mark of r.skid) mark.life -= dt;
  r.skid = r.skid.filter(m => m.life > 0);

  if (!r.finished && r.lap > TOTAL_LAPS) { r.finished = true; r.finishTime = raceTime; }
}

/** Soft kart-on-kart contact: push apart, trade a little speed, no spin. */
export function collideKarts(racers) {
  for (let i = 0; i < racers.length; i++) {
    for (let j = i + 1; j < racers.length; j++) {
      const a = racers[i], b = racers[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > 52 * 52 || d2 === 0) continue;
      const d = Math.sqrt(d2), push = (52 - d) / 2;
      const ux = dx / d, uy = dy / d;
      a.x -= ux * push; a.y -= uy * push;
      b.x += ux * push; b.y += uy * push;
      const rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
      if (rel < 0) {
        a.vx += ux * rel * 0.45; a.vy += uy * rel * 0.45;
        b.vx -= ux * rel * 0.45; b.vy -= uy * rel * 0.45;
      }
    }
  }
}

/**
 * AI input: aim at a point up the racing line, brake for curvature ahead,
 * drift the long bends. A gentle rubber band keeps the pack honest without
 * teleporting anyone: leaders ease off a touch, stragglers find pace.
 */
export function aiInput(r, playerProgress, time) {
  const look = Math.round(14 + r.speed / 22);
  const target = sampleAt(r.sample + look);
  const wander = Math.sin(time * 0.35 + r.wobble) * 26;
  const tx = target.x + target.nx * (r.lineOffset * 0.55 + wander);
  const ty = target.y + target.ny * (r.lineOffset * 0.55 + wander);
  let want = Math.atan2(ty - r.y, tx - r.x) - r.angle;
  while (want > Math.PI) want -= Math.PI * 2;
  while (want < -Math.PI) want += Math.PI * 2;

  const ahead = sampleAt(r.sample + 34);
  const bend = Math.abs(((ahead.angle - sampleAt(r.sample).angle + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
  const gap = (playerProgress - r.progress) / LAP_SAMPLES;   // laps behind the player
  const band = Math.max(-0.035, Math.min(0.05, gap * 0.22));
  const pace = r.skill + band;
  const cornerSpeed = 430 * pace * (bend > 0.85 ? 0.52 : bend > 0.45 ? 0.72 : 1);

  return {
    throttle: r.speed > cornerSpeed + 26 ? -0.35 : 1,
    steer: Math.max(-1, Math.min(1, want * 2.4)),
    drift: bend > 0.55 && r.speed > 250 && Math.abs(want) > 0.28,
  };
}

/** Places by race progress; finishers keep their finish order. */
export function rankRacers(racers) {
  const sorted = [...racers].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  sorted.forEach((r, i) => { r.place = i + 1; });
  return sorted;
}

export { ROAD_HALF };

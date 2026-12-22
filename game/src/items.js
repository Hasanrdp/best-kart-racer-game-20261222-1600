// Pickup items: glowing boxes on the racing line hand out one of four
// original tools. The draw is weighted by race position, so the back of
// the pack gets comeback items and the leader mostly gets defence.

import { BOOST_PADS, ITEM_ROWS, LAP_SAMPLES, sampleAt } from './track.js';

export const ITEMS = {
  sambal:  { label: 'SAMBAL BOOST', glyph: '▲', color: '#e63b2e', blurb: 'a fiery burst of speed' },
  coconut: { label: 'COCONUT SHIELD', glyph: '●', color: '#2ea86a', blurb: 'blocks one hit' },
  mango:   { label: 'MANGO PEEL', glyph: '◆', color: '#f59e0b', blurb: 'drop it behind you' },
  kite:    { label: 'HOMING KITE', glyph: '➤', color: '#8b5cf6', blurb: 'chases the kart ahead' },
};

const BOX_OFFSETS = [-58, 0, 58];

export function makeItemBoxes() {
  const boxes = [];
  for (const frac of ITEM_ROWS) {
    const s = sampleAt(Math.floor(frac * LAP_SAMPLES));
    for (const side of BOX_OFFSETS) {
      boxes.push({ x: s.x + s.nx * side, y: s.y + s.ny * side, taken: 0, spin: Math.random() * 6 });
    }
  }
  return boxes;
}

export function makeBoostPads() {
  return BOOST_PADS.map(frac => {
    const s = sampleAt(Math.floor(frac * LAP_SAMPLES));
    return { x: s.x, y: s.y, angle: s.angle };
  });
}

/** Weighted draw: place 1 leans defensive, place 8 leans comeback. */
export function drawItem(place, rnd = Math.random) {
  const back = (place - 1) / 7;                       // 0 leader .. 1 last
  const weights = [
    ['sambal', 2.2 + back * 3.4],
    ['coconut', 3.2 - back * 1.6],
    ['mango', 2.6 - back * 0.8],
    ['kite', 0.5 + back * 3.2],
  ];
  let roll = rnd() * weights.reduce((sum, [, w]) => sum + w, 0);
  for (const [key, w] of weights) { roll -= w; if (roll <= 0) return key; }
  return 'sambal';
}

/** World state for things items leave behind: peels and the homing kite. */
export function makeHazards() {
  return { peels: [], kites: [] };
}

function hitKart(kart, events, kind) {
  if (kart.shield > 0) {
    kart.shield = 0;
    events.push({ type: 'shield-block', kart });
    return;
  }
  if (kart.spin <= 0) {
    kart.spin = 1.15;                                  // exactly one spin
    kart.boost = 0; kart.drift = 0; kart.driftCharge = 0;
    events.push({ type: kind, kart });
  }
}

/** Fire the kart's held item. Returns an event for sound/HUD feedback. */
export function useItem(kart, racers, hazards) {
  const key = kart.item;
  if (!key) return null;
  kart.item = null;
  if (key === 'sambal') kart.boost = Math.max(kart.boost, 1.7);
  if (key === 'coconut') kart.shield = 14;
  if (key === 'mango') {
    hazards.peels.push({
      x: kart.x - Math.cos(kart.angle) * 44,
      y: kart.y - Math.sin(kart.angle) * 44,
      owner: kart.index, arm: 0.9, life: 26,
    });
  }
  if (key === 'kite') {
    const ahead = racers
      .filter(r => r.index !== kart.index && !r.finished && r.progress > kart.progress)
      .sort((a, b) => a.progress - b.progress)[0];
    hazards.kites.push({
      x: kart.x, y: kart.y, angle: kart.angle, speed: 300,
      target: ahead ? ahead.index : -1, owner: kart.index, life: 7,
    });
  }
  return { type: 'use', key, kart };
}

/** Boxes, pads, peels and kites, one fixed step. Events feed audio + HUD. */
export function stepItems(state, dt) {
  const events = [];
  const { racers, boxes, pads, hazards } = state;

  for (const box of boxes) {
    box.spin += dt * 2.4;
    if (box.taken > 0) { box.taken -= dt; continue; }
    for (const kart of racers) {
      if (kart.item || kart.itemRoll > 0 || kart.finished) continue;
      if (Math.hypot(kart.x - box.x, kart.y - box.y) < 42) {
        box.taken = 6;
        kart.itemRoll = 0.75;                          // slot-machine beat before it lands
        kart.pendingItem = drawItem(kart.place);
        events.push({ type: 'pickup', kart });
        break;
      }
    }
  }

  for (const kart of racers) {
    if (kart.itemRoll > 0) {
      kart.itemRoll -= dt;
      if (kart.itemRoll <= 0) { kart.item = kart.pendingItem; kart.pendingItem = null; }
    }
    for (const pad of pads) {
      if (Math.abs(kart.x - pad.x) < 66 && Math.abs(kart.y - pad.y) < 66 &&
          Math.hypot(kart.x - pad.x, kart.y - pad.y) < 74 && kart.boost < 0.55) {
        kart.boost = 0.85;
        events.push({ type: 'pad', kart });
      }
    }
  }

  hazards.peels = hazards.peels.filter(peel => {
    peel.life -= dt; peel.arm -= dt;
    if (peel.life <= 0) return false;
    for (const kart of racers) {
      if (peel.arm > 0 && kart.index === peel.owner) continue;
      if (Math.hypot(kart.x - peel.x, kart.y - peel.y) < 34) {
        hitKart(kart, events, 'peel-hit');
        return false;
      }
    }
    return true;
  });

  hazards.kites = hazards.kites.filter(kite => {
    kite.life -= dt;
    if (kite.life <= 0) return false;
    const target = racers[kite.target];
    if (target) {
      const want = Math.atan2(target.y - kite.y, target.x - kite.x);
      let turn = want - kite.angle;
      while (turn > Math.PI) turn -= Math.PI * 2;
      while (turn < -Math.PI) turn += Math.PI * 2;
      kite.angle += Math.max(-3.4 * dt, Math.min(3.4 * dt, turn));
      kite.speed = Math.min(640, kite.speed + 420 * dt);
    }
    kite.x += Math.cos(kite.angle) * kite.speed * dt;
    kite.y += Math.sin(kite.angle) * kite.speed * dt;
    for (const kart of racers) {
      if (kart.index === kite.owner) continue;
      if (Math.hypot(kart.x - kite.x, kart.y - kite.y) < 40) {
        hitKart(kart, events, 'kite-hit');
        return false;
      }
    }
    return true;
  });

  return events;
}

// Heads-up display and screens: position, lap, item slot, live standings,
// minimap, countdown, the title menu (with kart colours to click) and the
// finish podium. Drawn in screen space over the world.

import { ITEMS } from './items.js';
import { SAMPLES, TOTAL_LAPS, WORLD } from './track.js';

export const KART_COLORS = ['#e63b2e', '#2470c9', '#f27bb5', '#2ea86a', '#8b5cf6', '#f59e0b'];

function panel(g, x, y, w, h, r = 16) {
  g.fillStyle = 'rgba(12,28,20,0.72)';
  g.beginPath(); g.roundRect(x, y, w, h, r); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.22)'; g.lineWidth = 1.5;
  g.beginPath(); g.roundRect(x, y, w, h, r); g.stroke();
}

function text(g, str, x, y, size, color = '#ffffff', align = 'left', weight = 800) {
  g.fillStyle = color;
  g.font = `${weight} ${size}px system-ui, sans-serif`;
  g.textAlign = align; g.textBaseline = 'middle';
  g.fillText(str, x, y);
}

export function formatTime(sec) {
  const m = Math.floor(sec / 60), s = sec - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}

const PLACE_WORD = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];

export function drawHud(g, state, time) {
  const { width, height } = g.canvas;
  const player = state.racers[0];

  // Position + lap, top left.
  panel(g, 18, 16, 196, 104);
  text(g, PLACE_WORD[player.place - 1], 38, 56, 52, player.place === 1 ? '#ffd23f' : '#ffffff');
  text(g, `of ${state.racers.length}`, 132, 66, 19, 'rgba(255,255,255,0.75)', 'left', 600);
  text(g, `LAP ${Math.min(player.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, 38, 100, 21, '#7dd3fc');

  // Race clock + best lap, top centre.
  panel(g, width / 2 - 104, 16, 208, 58);
  text(g, formatTime(state.raceTime), width / 2, 38, 27, '#ffffff', 'center');
  text(g, state.bestLap ? `BEST LAP ${formatTime(state.bestLap)}` : 'SUNSET BAY CIRCUIT',
    width / 2, 61, 12.5, 'rgba(255,255,255,0.72)', 'center', 700);

  drawStandings(g, state);
  drawMinimap(g, state);
  drawItemSlot(g, player, time, height);

  // Speed, bottom right.
  const kmh = Math.round(player.speed * 0.36);
  panel(g, width - 176, height - 108, 158, 90);
  text(g, String(kmh), width - 132, height - 72, 44, player.boost > 0 ? '#ffb020' : '#ffffff', 'center');
  text(g, 'km/h', width - 58, height - 58, 16, 'rgba(255,255,255,0.75)', 'center', 600);
  if (player.driftCharge > 0.12) {
    const w = 128 * Math.min(1, player.driftCharge / 1.05);
    g.fillStyle = 'rgba(255,255,255,0.18)';
    g.beginPath(); g.roundRect(width - 162, height - 38, 128, 9, 5); g.fill();
    g.fillStyle = player.driftCharge > 1.05 ? '#ff8c1a' : '#38bdf8';
    g.beginPath(); g.roundRect(width - 162, height - 38, w, 9, 5); g.fill();
  }

  // Centre announcements: lap calls, item names, wrong-way nudge.
  if (state.banner && time < state.banner.until) {
    const left = state.banner.until - time;
    g.save();
    g.globalAlpha = Math.min(1, left * 2.4);
    text(g, state.banner.text, width / 2, height * 0.24, 46, state.banner.color || '#ffd23f', 'center');
    if (state.banner.sub) text(g, state.banner.sub, width / 2, height * 0.24 + 42, 20, '#ffffff', 'center', 650);
    g.restore();
  }
  if (state.wrongWay) {
    text(g, 'WRONG WAY!', width / 2, height * 0.62, 34, '#ff5d5d', 'center');
  }
}

function drawStandings(g, state) {
  const x = g.canvas.width - 196, y = 16;
  panel(g, x, y, 178, 34 + state.standings.length * 27);
  text(g, 'STANDINGS', x + 16, y + 20, 13, 'rgba(255,255,255,0.7)', 'left', 700);
  state.standings.forEach((r, i) => {
    const ry = y + 46 + i * 27;
    if (r.isPlayer) {
      g.fillStyle = 'rgba(255,210,63,0.22)';
      g.beginPath(); g.roundRect(x + 7, ry - 12, 164, 24, 8); g.fill();
    }
    g.fillStyle = r.body;
    g.beginPath(); g.arc(x + 24, ry, 8, 0, 7); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 1.6;
    g.beginPath(); g.arc(x + 24, ry, 8, 0, 7); g.stroke();
    text(g, `${i + 1}. ${r.name}`, x + 40, ry, 16, r.isPlayer ? '#ffd23f' : '#ffffff', 'left', r.isPlayer ? 850 : 650);
    if (r.finished) text(g, 'FIN', x + 164, ry, 12, '#7dd3fc', 'right', 800);
  });
}

function drawMinimap(g, state) {
  const w = 212, h = 134, x = 18, y = g.canvas.height - h - 18;
  panel(g, x, y, w, h);
  const sx = v => x + 14 + (v / WORLD.width) * (w - 28);
  const sy = v => y + 12 + (v / WORLD.height) * (h - 24);
  g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 7; g.lineJoin = 'round';
  g.beginPath();
  SAMPLES.forEach((s, i) => (i === 0 ? g.moveTo(sx(s.x), sy(s.y)) : g.lineTo(sx(s.x), sy(s.y))));
  g.closePath(); g.stroke();
  g.strokeStyle = '#3c4148'; g.lineWidth = 4;
  g.beginPath();
  SAMPLES.forEach((s, i) => (i === 0 ? g.moveTo(sx(s.x), sy(s.y)) : g.lineTo(sx(s.x), sy(s.y))));
  g.closePath(); g.stroke();
  for (const r of state.racers) {
    g.fillStyle = r.body;
    g.beginPath(); g.arc(sx(r.x), sy(r.y), r.isPlayer ? 6.5 : 4.5, 0, 7); g.fill();
    g.strokeStyle = '#ffffff'; g.lineWidth = r.isPlayer ? 2.4 : 1.4;
    g.beginPath(); g.arc(sx(r.x), sy(r.y), r.isPlayer ? 6.5 : 4.5, 0, 7); g.stroke();
  }
}

function drawItemSlot(g, player, time, height) {
  const x = 248, y = height - 118, size = 100;
  panel(g, x, y, size, size, 20);
  text(g, 'ITEM', x + size / 2, y + 16, 12, 'rgba(255,255,255,0.7)', 'center', 700);
  const keys = Object.keys(ITEMS);
  if (player.itemRoll > 0) {
    const flick = ITEMS[keys[Math.floor(time * 14) % keys.length]];
    text(g, flick.glyph, x + size / 2, y + 56, 42, flick.color, 'center');
  } else if (player.item) {
    const item = ITEMS[player.item];
    const pulse = 1 + Math.sin(time * 6) * 0.07;
    g.save();
    g.translate(x + size / 2, y + 54); g.scale(pulse, pulse);
    text(g, item.glyph, 0, 0, 44, item.color, 'center');
    g.restore();
    text(g, item.label, x + size / 2, y + 88, 11.5, '#ffffff', 'center', 800);
  } else {
    text(g, '?', x + size / 2, y + 56, 40, 'rgba(255,255,255,0.35)', 'center');
  }
  text(g, 'SPACE', x + size / 2, y + size + 13, 11, 'rgba(255,255,255,0.65)', 'center', 700);
}

export function drawCountdown(g, count) {
  const { width, height } = g.canvas;
  const label = count > 0 ? String(Math.ceil(count)) : 'GO!';
  g.save();
  g.fillStyle = 'rgba(10,24,16,0.34)';
  g.fillRect(0, 0, width, height);
  text(g, label, width / 2, height / 2 - 40, count > 0 ? 150 : 170, count > 0 ? '#ffffff' : '#57e389', 'center', 900);
  text(g, 'Hold W to launch — drift the bends with SHIFT, fire items with SPACE',
    width / 2, height / 2 + 72, 20, 'rgba(255,255,255,0.92)', 'center', 650);
  g.restore();
}

/** Title screen. Returns the clickable swatch/start rects for mouse input. */
export function drawMenu(g, state, time) {
  const { width, height } = g.canvas;
  g.fillStyle = 'rgba(9,26,18,0.55)';
  g.fillRect(0, 0, width, height);
  const cx = width / 2;
  text(g, 'SAMBAL', cx, height * 0.20, 92, '#ffd23f', 'center', 900);
  text(g, 'SPEEDWAY', cx, height * 0.20 + 82, 92, '#ffffff', 'center', 900);
  text(g, 'Eight karts. Five laps of Sunset Bay. One very spicy shortcut.',
    cx, height * 0.20 + 140, 21, 'rgba(255,255,255,0.92)', 'center', 600);

  // Kart colour picker.
  text(g, 'PICK YOUR KART', cx, height * 0.60, 15, 'rgba(255,255,255,0.75)', 'center', 750);
  const rects = [];
  KART_COLORS.forEach((color, i) => {
    const x = cx - 165 + i * 66, y = height * 0.60 + 34;
    g.fillStyle = color;
    g.beginPath(); g.roundRect(x - 26, y - 20, 52, 40, 12); g.fill();
    if (state.playerColor === color) {
      g.strokeStyle = '#ffffff'; g.lineWidth = 4;
      g.beginPath(); g.roundRect(x - 30, y - 24, 60, 48, 14); g.stroke();
    }
    rects.push({ kind: 'color', color, x: x - 30, y: y - 24, w: 60, h: 48 });
  });

  const bw = 340, bh = 68, bx = cx - bw / 2, by = height * 0.74;
  const pulse = 1 + Math.sin(time * 4) * 0.015;
  g.save(); g.translate(cx, by + bh / 2); g.scale(pulse, pulse); g.translate(-cx, -(by + bh / 2));
  g.fillStyle = '#e63b2e';
  g.beginPath(); g.roundRect(bx, by, bw, bh, 18); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 3;
  g.beginPath(); g.roundRect(bx, by, bw, bh, 18); g.stroke();
  text(g, 'START RACE', cx, by + bh / 2 + 1, 30, '#ffffff', 'center', 900);
  g.restore();
  rects.push({ kind: 'start', x: bx, y: by, w: bw, h: bh });

  text(g, 'WASD / arrows drive · SHIFT drift (release for boost) · SPACE or click item · P pause · M mute',
    cx, height - 42, 16.5, 'rgba(255,255,255,0.85)', 'center', 600);
  text(g, 'Grab ? boxes for sambal boosts, coconut shields, mango peels and homing kites.',
    cx, height - 68, 16.5, 'rgba(255,255,255,0.85)', 'center', 600);
  return rects;
}

export function drawResults(g, state) {
  const { width, height } = g.canvas;
  const cx = width / 2;
  g.fillStyle = 'rgba(9,26,18,0.58)';
  g.fillRect(0, 0, width, height);
  const player = state.racers[0];
  text(g, player.place === 1 ? 'YOU WIN!' : `FINISHED ${PLACE_WORD[player.place - 1].toUpperCase()}`,
    cx, height * 0.16, 72, player.place === 1 ? '#ffd23f' : '#ffffff', 'center', 900);
  text(g, `Your time ${formatTime(player.finishTime || state.raceTime)}` +
    (state.bestLap ? ` · best lap ${formatTime(state.bestLap)}` : ''),
    cx, height * 0.16 + 56, 21, 'rgba(255,255,255,0.92)', 'center', 650);

  const pw = 460, px = cx - pw / 2, py = height * 0.30;
  panel(g, px, py, pw, 44 + state.standings.length * 40, 20);
  state.standings.forEach((r, i) => {
    const ry = py + 40 + i * 40;
    if (r.isPlayer) {
      g.fillStyle = 'rgba(255,210,63,0.22)';
      g.beginPath(); g.roundRect(px + 10, ry - 17, pw - 20, 34, 10); g.fill();
    }
    text(g, PLACE_WORD[i], px + 34, ry, 21, i === 0 ? '#ffd23f' : '#ffffff', 'left', 850);
    g.fillStyle = r.body;
    g.beginPath(); g.arc(px + 108, ry, 11, 0, 7); g.fill();
    g.strokeStyle = '#ffffff'; g.lineWidth = 2;
    g.beginPath(); g.arc(px + 108, ry, 11, 0, 7); g.stroke();
    text(g, r.name, px + 132, ry, 21, r.isPlayer ? '#ffd23f' : '#ffffff', 'left', 750);
    text(g, r.finished ? formatTime(r.finishTime) : `lap ${Math.min(r.lap, TOTAL_LAPS)}`,
      px + pw - 30, ry, 18, 'rgba(255,255,255,0.8)', 'right', 650);
  });

  const bw = 320, bh = 62, bx = cx - bw / 2, by = py + 60 + state.standings.length * 40;
  g.fillStyle = '#e63b2e';
  g.beginPath(); g.roundRect(bx, by, bw, bh, 16); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 3;
  g.beginPath(); g.roundRect(bx, by, bw, bh, 16); g.stroke();
  text(g, 'RACE AGAIN', cx, by + bh / 2 + 1, 26, '#ffffff', 'center', 900);
  return [{ kind: 'start', x: bx, y: by, w: bw, h: bh }];
}

export function drawPaused(g) {
  const { width, height } = g.canvas;
  g.fillStyle = 'rgba(9,26,18,0.55)';
  g.fillRect(0, 0, width, height);
  text(g, 'PAUSED', width / 2, height / 2 - 24, 64, '#ffffff', 'center', 900);
  text(g, 'P or ESC to resume · R to restart', width / 2, height / 2 + 36, 20,
    'rgba(255,255,255,0.9)', 'center', 600);
}

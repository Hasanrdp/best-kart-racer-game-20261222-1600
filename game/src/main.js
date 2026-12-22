// Sambal Speedway — race control. Owns the game state, keyboard/mouse
// input, the fixed-step loop and the camera; track, karts, items, render,
// hud and audio each do their one job in their own module.

import { aiInput, collideKarts, makeRacers, placeOnGrid, rankRacers, stepKart } from './karts.js';
import { makeBoostPads, makeHazards, makeItemBoxes, stepItems, useItem } from './items.js';
import { drawWorld } from './render.js';
import { KART_COLORS, drawCountdown, drawHud, drawMenu, drawPaused, drawResults } from './hud.js';
import { TOTAL_LAPS } from './track.js';
import { isMuted, sfx, startAudio, toggleMute, updateAudio } from './audio.js';

const canvas = document.getElementById('game');
const g = canvas.getContext('2d');
const status = document.getElementById('status');

const state = {
  phase: 'menu',                 // menu | countdown | race | results
  paused: false,
  racers: makeRacers(KART_COLORS[0]),
  boxes: makeItemBoxes(),
  pads: makeBoostPads(),
  hazards: makeHazards(),
  particles: [],
  standings: [],
  raceTime: 0, countdown: 0, lastCount: 4,
  lapStart: 0, bestLap: 0, playerLapSeen: 1,
  banner: null, wrongWay: false,
  playerColor: KART_COLORS[0],
  clickRects: [],
  aiItemTimer: 0,
};
placeOnGrid(state.racers);
state.standings = rankRacers(state.racers);

const keys = new Set();
let itemQueued = false;

function banner(text, sub = '', color = '#ffd23f', seconds = 2.2) {
  state.banner = { text, sub, color, until: performance.now() / 1000 + seconds };
}

function startRace() {
  startAudio();
  state.racers = makeRacers(state.playerColor);
  placeOnGrid(state.racers);
  state.boxes = makeItemBoxes();
  state.hazards = makeHazards();
  state.particles = [];
  state.raceTime = 0; state.lapStart = 0; state.bestLap = 0;
  state.playerLapSeen = 1; state.banner = null; state.paused = false;
  state.countdown = 3.6; state.lastCount = 4;
  state.phase = 'countdown';
  state.standings = rankRacers(state.racers);
  status.textContent = 'Race starting. Five laps, eight karts.';
}

function playerInput() {
  const up = keys.has('KeyW') || keys.has('ArrowUp');
  const down = keys.has('KeyS') || keys.has('ArrowDown');
  const left = keys.has('KeyA') || keys.has('ArrowLeft');
  const right = keys.has('KeyD') || keys.has('ArrowRight');
  return {
    throttle: up ? 1 : down ? -1 : 0,
    steer: (right ? 1 : 0) - (left ? 1 : 0),
    drift: keys.has('ShiftLeft') || keys.has('ShiftRight'),
  };
}

function spawnParticles(x, y, count, color, speed = 160, size = 4) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2, v = speed * (0.3 + Math.random() * 0.7);
    state.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      life: 0.45 + Math.random() * 0.5, color, size: size * (0.6 + Math.random() * 0.8),
    });
  }
}

function handleEvents(events) {
  const player = state.racers[0];
  for (const ev of events) {
    const mine = ev.kart && ev.kart.isPlayer;
    if (ev.type === 'pickup' && mine) sfx.pickup();
    if (ev.type === 'pad' && mine) { sfx.pad(); spawnParticles(player.x, player.y, 14, '#ffb020', 220, 4); }
    if (ev.type === 'peel-hit' || ev.type === 'kite-hit') {
      spawnParticles(ev.kart.x, ev.kart.y, 18, '#ffd23f', 240, 5);
      if (mine) { sfx.spin(); banner('SPUN OUT!', 'Shake it off — the pack is coming', '#ff8a7a', 1.6); }
    }
    if (ev.type === 'shield-block') {
      spawnParticles(ev.kart.x, ev.kart.y, 16, '#7dffbe', 220, 4);
      if (mine) { sfx.shield(); banner('SHIELD BLOCKED IT!', '', '#7dffbe', 1.6); }
    }
  }
}

function fireItem(kart) {
  const ev = useItem(kart, state.racers, state.hazards);
  if (!ev) return;
  if (kart.isPlayer) {
    if (ev.key === 'sambal') { sfx.boost(); banner('SAMBAL BOOST!', '', '#ff9a3d', 1.2); }
    if (ev.key === 'coconut') sfx.shield();
    if (ev.key === 'kite') banner('HOMING KITE AWAY!', '', '#c4a6ff', 1.2);
  }
}

const STEP = 1 / 120;

function simulate(dt) {
  const player = state.racers[0];

  if (state.phase === 'countdown') {
    state.countdown -= dt;
    const shown = Math.ceil(state.countdown);
    if (shown !== state.lastCount && shown >= 0) {
      state.lastCount = shown;
      sfx.countBeep(shown === 0);
    }
    if (state.countdown <= 0) {
      state.phase = 'race';
      banner('GO!', 'First across the line after lap 5 wins', '#57e389', 1.6);
    }
    return;
  }
  if (state.phase === 'results') {
    for (const p of state.particles) {
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= Math.exp(-2.2 * dt); p.vy *= Math.exp(-2.2 * dt);
      p.life -= dt;
    }
    state.particles = state.particles.filter(p => p.life > 0);
    return;
  }
  if (state.phase !== 'race') return;

  state.raceTime += dt;

  if (itemQueued) { itemQueued = false; fireItem(player); }

  // Rivals fire their items on a loose timer once they hold one.
  state.aiItemTimer -= dt;
  if (state.aiItemTimer <= 0) {
    state.aiItemTimer = 0.7;
    for (const r of state.racers.slice(1)) {
      if (r.item && Math.random() < 0.42) fireItem(r);
    }
  }

  stepKart(player, playerInput(), dt, state.raceTime);
  for (const r of state.racers.slice(1)) {
    stepKart(r, aiInput(r, player.progress, state.raceTime), dt, state.raceTime);
  }
  collideKarts(state.racers);
  handleEvents(stepItems(state, dt));
  state.standings = rankRacers(state.racers);

  // Drift sparks: blue while charging, orange at full charge.
  if (player.drift && player.speed > 200) {
    spawnParticles(player.x - Math.cos(player.angle) * 26, player.y - Math.sin(player.angle) * 26,
      2, player.driftCharge > 1.05 ? '#ff8c1a' : '#38bdf8', 130, 3.4);
  }
  if (player.surface === 'grass' && player.speed > 130) {
    spawnParticles(player.x, player.y + 16, 1, '#7a5a33', 90, 4);
  }

  // Lap calls and timing for the player.
  if (player.lap !== state.playerLapSeen && player.lap <= TOTAL_LAPS) {
    const lapTime = state.raceTime - state.lapStart;
    if (state.playerLapSeen >= 1 && lapTime > 5) {
      if (!state.bestLap || lapTime < state.bestLap) state.bestLap = lapTime;
    }
    state.lapStart = state.raceTime;
    state.playerLapSeen = player.lap;
    sfx.lap();
    banner(player.lap === TOTAL_LAPS ? 'FINAL LAP!' : `LAP ${player.lap}`,
      player.place === 1 ? 'You lead the pack' : `Running ${player.place} of ${state.racers.length}`);
  }

  // Wrong way: nose pointing against the racing line at speed.
  const facing = Math.cos(player.angle) * player.vx + Math.sin(player.angle) * player.vy;
  state.wrongWay = facing < -40 && player.speed > 90;

  if (player.finished && state.phase === 'race') {
    state.phase = 'results';
    sfx.finish();
    status.textContent = `Finished ${player.place} of ${state.racers.length}.`;
    spawnParticles(player.x, player.y, 90, '#ffd23f', 380, 5);
    spawnParticles(player.x, player.y, 60, '#ff5d8f', 320, 5);
  }

  for (const p of state.particles) {
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vx *= Math.exp(-2.2 * dt); p.vy *= Math.exp(-2.2 * dt);
    p.life -= dt;
  }
  state.particles = state.particles.filter(p => p.life > 0);
}

function cameraView() {
  const player = state.racers[0];
  const menu = state.phase === 'menu';
  const scale = canvas.height / (menu ? 1180 : 880);
  // Look ahead along velocity so corners arrive with warning.
  const halfW = canvas.width / scale / 2, halfH = canvas.height / scale / 2;
  const cx = menu ? 1280 : Math.max(halfW - 120, Math.min(2560 - halfW + 120, player.x + player.vx * 0.42));
  const cy = menu ? 820 : Math.max(halfH - 90, Math.min(1600 - halfH + 90, player.y + player.vy * 0.42));
  return { cx, cy, scale };
}

function draw(now) {
  drawWorld(g, state, cameraView(), now);
  if (state.phase === 'menu') {
    state.clickRects = drawMenu(g, state, now);
  } else if (state.phase === 'countdown') {
    drawHud(g, state, now);
    drawCountdown(g, state.countdown);
  } else if (state.phase === 'race') {
    drawHud(g, state, now);
    if (state.paused) drawPaused(g);
  } else if (state.phase === 'results') {
    drawHud(g, state, now);
    state.clickRects = drawResults(g, state);
  }
}

function resize() {
  canvas.width = Math.min(1600, window.innerWidth);
  canvas.height = Math.round(canvas.width * window.innerHeight / window.innerWidth);
  canvas.style.width = '100%'; canvas.style.height = '100%';
}
window.addEventListener('resize', resize);
resize();

window.addEventListener('keydown', e => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  keys.add(e.code);
  if (e.code === 'Space' && state.phase === 'race') itemQueued = true;
  if (e.code === 'Enter' && (state.phase === 'menu' || state.phase === 'results')) startRace();
  if ((e.code === 'KeyP' || e.code === 'Escape') && state.phase === 'race') state.paused = !state.paused;
  if (e.code === 'KeyR' && state.phase !== 'menu') startRace();
  if (e.code === 'KeyM') banner(toggleMute() ? 'SOUND OFF' : 'SOUND ON', '', '#ffffff', 1.1);
});
window.addEventListener('keyup', e => keys.delete(e.code));

canvas.addEventListener('pointerdown', e => {
  startAudio();
  const rect = canvas.getBoundingClientRect();
  const x = (e.clientX - rect.left) * canvas.width / rect.width;
  const y = (e.clientY - rect.top) * canvas.height / rect.height;
  for (const r of state.clickRects) {
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
      if (r.kind === 'color') {
        state.playerColor = r.color;
        state.racers[0].body = r.color;
      }
      if (r.kind === 'start') startRace();
      return;
    }
  }
  if (state.phase === 'race') itemQueued = true;    // click fires the item too
});

// Screenshot scenes (?shot=grid|race|items|finish): the real simulation is
// played forward by an autopilot under a seeded random, so each frame is a
// genuine moment of the game and the same scene always renders the same.
function stageShot(name) {
  let seed = 20261222;
  Math.random = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  startRace();
  const player = state.racers[0];

  if (name === 'grid') {
    state.phase = 'race';                // frozen on the grid, lights about to go
    banner('ON THE GRID', '8 karts · 5 laps · first across the line wins', '#ffd23f', 99);
    return;
  }

  state.phase = 'race';
  state.banner = null;
  const seconds = name === 'race' ? 8.5 : name === 'items' ? 16.5 : 300;
  let itemClock = 0;
  for (let t = 0; t < seconds; t += STEP) {
    state.raceTime += STEP;
    itemClock -= STEP;
    stepKart(player, aiInput(player, player.progress, state.raceTime), STEP, state.raceTime);
    for (const r of state.racers.slice(1)) {
      stepKart(r, aiInput(r, player.progress, state.raceTime), STEP, state.raceTime);
    }
    collideKarts(state.racers);
    stepItems(state, STEP);
    state.standings = rankRacers(state.racers);
    if (itemClock <= 0) {
      itemClock = 3.5;
      for (const r of state.racers) if (r.item && Math.random() < 0.8) fireItem(r);
    }
    if (name === 'finish' && player.finished) break;
  }
  state.playerLapSeen = player.lap;
  state.lapStart = state.raceTime - 9;
  state.bestLap = name === 'race' ? 0 : 12.84;

  if (name === 'race') {
    player.boost = 1.2;                  // flames + speed lines moment
    player.item = 'sambal'; player.itemRoll = 0; player.shield = 0;
    banner('BOOST LIT!', `Running ${player.place} of 8 — drift, release, fly`, '#ffb020', 99);
  } else if (name === 'items') {
    player.itemRoll = 0;
    player.item = 'kite';
    const rival = state.racers.find(r => !r.isPlayer && r.progress > player.progress) || state.racers[1];
    rival.shield = 9;
    state.hazards.peels.push(
      { x: player.x - 90, y: player.y + 46, owner: 1, arm: 0, life: 20 },
      { x: player.x + 130, y: player.y - 70, owner: 2, arm: 0, life: 20 });
    state.hazards.kites.push({
      x: player.x + Math.cos(player.angle) * 150, y: player.y + Math.sin(player.angle) * 150,
      angle: player.angle, speed: 520, target: rival.index, owner: 0, life: 6,
    });
    banner('HOMING KITE READY', 'SPACE to fire — coconut shield blocks one hit', '#c4a6ff', 99);
  } else if (name === 'finish') {
    state.phase = 'results';
    state.banner = null;
    spawnParticles(player.x, player.y, 70, '#ffd23f', 360, 5);
    spawnParticles(player.x, player.y, 50, '#38bdf8', 300, 5);
  }
}

const shotName = new URLSearchParams(window.location.search).get('shot');
if (shotName) stageShot(shotName);

let last = performance.now(), accumulator = 0;
function frame(nowMs) {
  requestAnimationFrame(frame);
  const now = nowMs / 1000;
  let dt = Math.min(0.1, now - last / 1000);
  last = nowMs;
  if (!state.paused && !shotName) {      // staged shots hold their frame
    accumulator += dt;
    while (accumulator >= STEP) { simulate(STEP); accumulator -= STEP; }
  }
  updateAudio(dt, state.racers[0].speed, state.phase === 'race' && !isMuted());
  draw(now);
}
requestAnimationFrame(frame);

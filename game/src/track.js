// Sunset Bay Circuit: one closed spline, sampled once. Every other system
// (AI steering, lap counting, off-road slowdown, the minimap) reads these
// samples, so the racing line the player sees is the line the game measures.

export const WORLD = { width: 2560, height: 1600 };
export const ROAD_HALF = 104;          // half the asphalt width, world units
export const TOTAL_LAPS = 5;

// Control points run counter-clockwise from the start straight (bottom).
const CONTROL = [
  [900, 1280], [1400, 1280], [1850, 1210], [2130, 1000], [2210, 700],
  [2060, 430], [1700, 300], [1380, 430], [1120, 610], [860, 430],
  [560, 300], [330, 470], [300, 830], [420, 1130], [560, 1265],
];

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function buildSamples(perSegment = 44) {
  const pts = [];
  const n = CONTROL.length;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n], p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n], p3 = CONTROL[(i + 2) % n];
    for (let j = 0; j < perSegment; j++) pts.push(catmull(p0, p1, p2, p3, j / perSegment));
  }
  return pts.map(([x, y], i) => {
    const [nx, ny] = pts[(i + 1) % pts.length];
    const [px, py] = pts[(i - 1 + pts.length) % pts.length];
    let tx = nx - px, ty = ny - py;
    const len = Math.hypot(tx, ty) || 1;
    tx /= len; ty /= len;
    return { x, y, tx, ty, nx: -ty, ny: tx, angle: Math.atan2(ty, tx) };
  });
}

export const SAMPLES = buildSamples();
export const LAP_SAMPLES = SAMPLES.length;

// The mud shortcut: a dirt chord across the infield hairpin on the left.
// It rejoins ahead of where it leaves, but mud caps your speed unless a
// boost carries you through — a gamble, not a free win.
export const SHORTCUT = [[392, 1010], [560, 800], [730, 590], [878, 452]];

export function sampleAt(index) {
  return SAMPLES[((index % LAP_SAMPLES) + LAP_SAMPLES) % LAP_SAMPLES];
}

/** Nearest sample to (x, y), searching a window around `hint` so progress
 *  can never teleport across the infield to a nearer-looking straight. */
export function nearestSample(x, y, hint, window = 90) {
  let best = hint, bestDist = Infinity;
  for (let d = -window; d <= window; d++) {
    const i = (((hint + d) % LAP_SAMPLES) + LAP_SAMPLES) % LAP_SAMPLES;
    const s = SAMPLES[i];
    const dist = (s.x - x) ** 2 + (s.y - y) ** 2;
    if (dist < bestDist) { bestDist = dist; best = i; }
  }
  return { index: best, dist: Math.sqrt(bestDist) };
}

function distToSegment(x, y, [ax, ay], [bx, by]) {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - (ax + dx * t), y - (ay + dy * t));
}

/** Surface under a point: 'road' | 'mud' | 'grass'. Drives grip and top speed. */
export function surfaceAt(x, y, roadDist) {
  if (roadDist <= ROAD_HALF) return 'road';
  for (let i = 0; i < SHORTCUT.length - 1; i++) {
    if (distToSegment(x, y, SHORTCUT[i], SHORTCUT[i + 1]) < 62) return 'mud';
  }
  return 'grass';
}

// Item-box rows sit at these lap fractions; boost pads on the two straights.
export const ITEM_ROWS = [0.10, 0.30, 0.52, 0.72, 0.84];
export const BOOST_PADS = [0.035, 0.46, 0.82];

/** Deterministic decor scatter (seeded, so screenshots are reproducible). */
export function scatter(count, seed, minRoadDist) {
  let s = seed >>> 0;
  const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
  const out = [];
  let guard = count * 40;
  while (out.length < count && guard-- > 0) {
    const x = 60 + rnd() * (WORLD.width - 120);
    const y = 60 + rnd() * (WORLD.height - 120);
    let clear = true;
    for (let i = 0; i < LAP_SAMPLES; i += 6) {
      const p = SAMPLES[i];
      if ((p.x - x) ** 2 + (p.y - y) ** 2 < minRoadDist ** 2) { clear = false; break; }
    }
    if (clear) out.push({ x, y, r: 0.7 + rnd() * 0.7, hue: rnd() });
  }
  return out;
}

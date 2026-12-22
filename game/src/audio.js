// All sound is synthesised with WebAudio: an engine hum that follows the
// player's speed, countdown beeps, pickup chimes and a little marimba-ish
// loop. No audio files, so the game stays a handful of static files.

let ctx = null, engineOsc = null, engineGain = null, muted = false, musicTimer = 0, noteStep = 0;

export function startAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  engineOsc = ctx.createOscillator();
  engineOsc.type = 'sawtooth';
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass'; filter.frequency.value = 620;
  engineGain = ctx.createGain(); engineGain.gain.value = 0;
  engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
  engineOsc.start();
}

export function toggleMute() { muted = !muted; return muted; }
export function isMuted() { return muted; }

function tone(freq, dur, type = 'sine', vol = 0.16, slideTo = null, delay = 0) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator(), gain = ctx.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t); osc.stop(t + dur + 0.02);
}

export const sfx = {
  countBeep: final => tone(final ? 880 : 440, final ? 0.42 : 0.16, 'square', 0.12),
  pickup: () => { tone(880, 0.1, 'triangle', 0.14); tone(1318, 0.16, 'triangle', 0.14, null, 0.08); },
  boost: () => tone(240, 0.45, 'sawtooth', 0.1, 980),
  spin: () => tone(720, 0.5, 'square', 0.1, 160),
  shield: () => tone(520, 0.3, 'sine', 0.14, 780),
  pad: () => tone(392, 0.28, 'triangle', 0.13, 784),
  lap: () => { tone(659, 0.14, 'triangle', 0.15); tone(988, 0.22, 'triangle', 0.15, null, 0.12); },
  finish: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.34, 'triangle', 0.16, null, i * 0.16)),
};

// A pentatonic loop in C, one plucked note per beat, quiet under the engine.
const MELODY = [523, 587, 659, 784, 659, 587, 523, 587, 440, 523, 587, 659, 784, 880, 784, 659];

export function updateAudio(dt, playerSpeed, racing) {
  if (!ctx) return;
  const target = muted || !racing ? 0 : 0.028 + Math.min(0.05, playerSpeed / 9000);
  engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
  engineOsc.frequency.setTargetAtTime(58 + playerSpeed * 0.34, ctx.currentTime, 0.06);
  if (racing && !muted) {
    musicTimer -= dt;
    if (musicTimer <= 0) {
      musicTimer = 0.27;
      tone(MELODY[noteStep % MELODY.length], 0.24, 'triangle', 0.045);
      if (noteStep % 4 === 0) tone(131, 0.5, 'sine', 0.06);
      noteStep++;
    }
  }
}

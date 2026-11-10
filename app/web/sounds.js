// Move sounds, made on the fly with Web Audio (no sound files):
// a soft wooden tap for a move, a firmer knock for a capture, a little chime for check.
let ctx = null;
export const sound = { on: true };

function audio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

/** A short filtered noise burst plus a low thump: sounds like a piece on wood. */
function tap(t, { gain = 0.22, freq = 1700, thump = 170, length = 0.05 } = {}) {
  const a = ctx, n = Math.floor(a.sampleRate * length);
  const buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
  const src = a.createBufferSource(); src.buffer = buf;
  const bp = a.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = freq; bp.Q.value = 1.2;
  const g = a.createGain(); g.gain.value = gain;
  src.connect(bp).connect(g).connect(a.destination);
  src.start(t);
  const o = a.createOscillator(), og = a.createGain();
  o.frequency.setValueAtTime(thump, t); o.frequency.exponentialRampToValueAtTime(thump * 0.6, t + 0.08);
  og.gain.setValueAtTime(gain * 0.9, t); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
  o.connect(og).connect(a.destination);
  o.start(t); o.stop(t + 0.1);
}

function chime(t) {
  for (const [f, dt] of [[660, 0], [880, 0.07]]) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'triangle'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t + dt);
    g.gain.exponentialRampToValueAtTime(0.09, t + dt + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dt + 0.18);
    o.connect(g).connect(ctx.destination);
    o.start(t + dt); o.stop(t + dt + 0.2);
  }
}

/** kind: 'move' | 'capture' | 'check' | 'castle' */
export function play(kind) {
  if (!sound.on || !audio()) return;
  const t = ctx.currentTime + 0.005;
  if (kind === 'capture') { tap(t, { gain: 0.3, freq: 1300, thump: 140, length: 0.07 }); tap(t + 0.035, { gain: 0.16, freq: 2100, thump: 200 }); }
  else if (kind === 'castle') { tap(t); tap(t + 0.11, { gain: 0.16 }); }
  else tap(t);
  if (kind === 'check') chime(t + 0.04);
}

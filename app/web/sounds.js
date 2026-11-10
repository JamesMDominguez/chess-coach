// Move sounds, made on the fly with Web Audio (no sound files).
//
// A piece landing on a board is a short knock: a tiny burst of noise where it
// touches, plus a few ringing frequencies of the wood that die away quickly
// ("modal" synthesis). Each style below is a different set of those
// frequencies and how fast they fade. Every hit is nudged a little in pitch and
// loudness so repeated moves don't sound machine-made.
let ctx = null, out = null, cosine = null;
export const sound = { on: true, style: 'wood' };

export const STYLES = {
  wood: { name: 'Wood', modes: [[520, 0.085, 1], [1240, 0.05, 0.5], [2650, 0.022, 0.25]], click: 0.25, tone: 6500, gain: 0.5 },
  soft: { name: 'Soft', modes: [[300, 0.1, 1], [760, 0.055, 0.45], [1520, 0.03, 0.2]], click: 0.08, tone: 2600, gain: 0.6 },
  click: { name: 'Click', modes: [[950, 0.04, 1], [2150, 0.026, 0.6], [4300, 0.015, 0.3]], click: 0.4, tone: 9000, gain: 0.42 },
};

function audio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    // One volume for everything. (No compressor: it softened the first hit of
    // every sound more than the rest; the levels below never get near clipping.)
    out = ctx.createGain();
    out.gain.value = 0.5;
    // Cosine waves start at their peak, so every knock hits at once (and equally loud).
    cosine = ctx.createPeriodicWave(new Float32Array([0, 1]), new Float32Array([0, 0]), { disableNormalization: true });
    out.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

const wobble = (x, by) => x * (1 + (Math.random() * 2 - 1) * by);

/** One knock of a piece on the board. pitch scales every frequency; level its loudness. */
function knock(t, st, { pitch = 1, level = 1 } = {}) {
  pitch = wobble(pitch, 0.03);
  level = wobble(level, 0.1) * st.gain;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass'; lp.frequency.value = st.tone; lp.Q.value = 0.5;
  lp.connect(out);
  // The wood ringing: a few sine waves that start at once and fade at different speeds.
  for (const [f, decay, g] of st.modes) {
    const o = ctx.createOscillator(), env = ctx.createGain();
    o.setPeriodicWave(cosine);
    o.frequency.setValueAtTime(f * pitch, t);
    o.frequency.exponentialRampToValueAtTime(f * pitch * 0.97, t + decay * 3);   // a slight drop, like a real knock
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(g * level, t + 0.0015);
    env.gain.setTargetAtTime(0, t + 0.0015, decay / 3);
    o.connect(env).connect(lp);
    o.start(t); o.stop(t + decay * 2.5);
  }
  // The contact: 3 ms of bright noise.
  if (st.click) {
    const n = Math.floor(ctx.sampleRate * 0.003);
    const buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const src = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = buf; hp.type = 'highpass'; hp.frequency.value = 2500; g.gain.value = st.click * level;
    src.connect(hp).connect(g).connect(lp);
    src.start(t);
  }
}

/** kind: 'move' | 'capture' | 'check' | 'castle' */
export function play(kind, style = sound.style) {
  if (!sound.on || !audio()) return;
  const st = STYLES[style] || STYLES.wood, t = ctx.currentTime + 0.01;
  if (kind === 'capture') {
    // The capturing piece clacks against the other, then lands.
    knock(t, st, { pitch: 1.45, level: 0.55 });
    knock(t + 0.03, st, { pitch: 0.92, level: 0.85 });
  } else if (kind === 'castle') {
    knock(t, st);                                    // the king…
    knock(t + 0.12, st, { pitch: 0.88, level: 0.8 }); // …then the rook
  } else if (kind === 'check') {
    knock(t, st, { level: 1.05 });
    knock(t + 0.09, st, { pitch: 1.6, level: 0.45 }); // a quick higher tap says "check"
  } else {
    knock(t, st);
  }
}

/** Settings' preview: a move, a capture, castling and a check. */
export function preview(style) {
  const was = sound.on;
  sound.on = true;
  ['move', 'capture', 'castle', 'check'].forEach((k, i) => setTimeout(() => play(k, style), i * 550));
  setTimeout(() => { sound.on = was; }, 4 * 550);
}

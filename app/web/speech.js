// Read-aloud: the coach's explanations, spoken aloud.
// The best voices are Kokoro's (an AI voice running on this Mac, free and
// offline: the server's /api/speak, set up by tools/install_kokoro.sh); they're
// played a sentence at a time, the next one made while one plays. Otherwise the
// Mac's own voices: in the Mac app the Swift wrapper speaks (AVSpeechSynthesizer;
// Premium/Enhanced sound best); in a browser, the browser's speech.
// Every explanation card gets a speaker button (added as cards appear), and
// with Auto-read on, new explanations are spoken as they come up. A card says
// its own short line (data-say) rather than reading out what's on screen.
import { state, api } from './app.js';
import { ic } from './icons.js';

const mac = () => { try { return !!window.webkit.messageHandlers.speak; } catch (e) { return false; } };
let speakingBtn = null;
let kokoro = null;   // {installed, voices} from the server, once asked
const kokoroInfo = async () => kokoro || (kokoro = await api('voice').catch(() => ({ installed: false, voices: [] })));
kokoroInfo();
let playId = 0, audio = null;   // the Kokoro sentence playing, and which "say" it belongs to

/** Chess shorthand into words, so "Nxd4+" is read as "knight takes d4, check". */
const PIECE = { K: 'king', Q: 'queen', R: 'rook', B: 'bishop', N: 'knight' };
export function speakable(text) {
  return String(text || '')
    .replace(/\s+/g, ' ')
    .replace(/\bO-O-O\b/g, 'castles queenside').replace(/\bO-O\b/g, 'castles')
    .replace(/\b\d+\.(\.\.)?\s*/g, '')                        // move numbers
    .replace(/(^|[\s(])(\.\.\.|…)(?=[A-Za-z])/g, '$1')        // "...Bb7"
    .replace(/\b([KQRBN])([a-h]?[1-8]?)(x?)([a-h][1-8])(=[QRBN])?([+#]?)/g,
      (m, p, from, x, to, promo, chk) => `${PIECE[p]} ${x ? 'takes' : 'to'} ${to}${chk === '#' ? ', checkmate' : chk ? ', check' : ''}`)
    .replace(/\b([a-h])x([a-h][1-8])(=[QRBN])?([+#]?)/g, (m, f, to, promo, chk) => `pawn takes ${to}${chk ? ', check' : ''}`)
    .replace(/\b([a-h][18])=([QRBN])([+#]?)/g, (m, to, p, chk) => `pawn to ${to}, becomes a ${PIECE[p]}${chk === '#' ? ', checkmate' : chk ? ', check' : ''}`)
    .replace(/\bwith (pawn|knight|bishop|rook|queen|king) (takes|to) [a-h][1-8]/g, 'with the $1')   // "takes it with exd4"
    .replace(/→|↳/g, '').replace(/\s*·\s*/g, ', ').replace(/\s+([,.])/g, '$1').trim();
}

/** The words of a card, without its buttons and key hints. */
export function textOf(el) {
  const c = el.cloneNode(true);
  c.querySelectorAll('button, kbd, .say-btn, .no-say, .learn-key, svg, .reasons:not(.open) > .extra, .origin, .rating-change').forEach(x => x.remove());
  // An answer card's idea already names the pattern, and its heading is just a label.
  if (c.querySelector('.idea')) c.querySelectorAll('.title .concept-chip, .title .diff-chip, .idea-h').forEach(x => x.remove());
  // Labels and headings get a pause after them, so they don't run into the next words.
  c.querySelectorAll('.concept-chip, .diff-chip, .tag, .learn-move, .title > span').forEach(x => x.append('. '));
  c.querySelectorAll('.title').forEach(t => t.childNodes.forEach(n => { if (n.nodeType === 3 && n.textContent.trim()) n.textContent = n.textContent.trim() + '. '; }));
  return c.innerText || c.textContent || '';
}

export function say(text, btn = null) {
  stop();
  const words = speakable(text);
  if (!words.trim()) return;
  const s = state.settings || {}, rate = +s.speech_rate || 1, v = s.speech_voice || '';
  if (btn) { speakingBtn = btn; btn.classList.add('on'); }
  // Kokoro when it's chosen, or when it's set up and no Mac voice was chosen.
  if (v.startsWith('kokoro:') || (!v && kokoro && kokoro.installed)) { sayKokoro(words, v || 'kokoro:af_heart', rate); return; }
  sayMac(words, v, rate);
}

function sayMac(words, chosen, rate) {
  const id = chosen.startsWith('kokoro:') ? '' : chosen;   // a Kokoro choice falls back to the best Mac voice
  if (mac()) { window.webkit.messageHandlers.speak.postMessage({ text: words, voice: id, rate }); return; }
  if (!window.speechSynthesis) return;
  const u = new SpeechSynthesisUtterance(words);
  const match = speechSynthesis.getVoices().find(x => x.voiceURI === id || x.name === id);
  if (match) u.voice = match;
  u.rate = rate;
  u.onend = u.onerror = spoke;
  speechSynthesis.speak(u);
}

/** Sentences (short ones joined), so the first can play while the next is made. */
function sentences(words) {
  const out = [];
  for (const p of words.match(/[^.!?]+[.!?]+["’)]*\s*|[^.!?]+$/g) || [words]) {
    if (out.length && out[out.length - 1].length < 40) out[out.length - 1] += p; else out.push(p);
  }
  return out.map(x => x.trim()).filter(Boolean);
}

/**
 * Kokoro audio for a sentence, made once and kept (the last 60), so a line that
 * was prepared ahead (prefetch) or heard before plays straight away.
 */
const clips = new Map();
function clip(t, voice, rate) {
  const key = `${voice}|${rate}|${t}`;
  if (clips.has(key)) return clips.get(key);
  const p = fetch('/api/speak', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: t, voice, speed: rate }) })
    .then(r => { if (!r.ok || !(r.headers.get('Content-Type') || '').startsWith('audio')) throw new Error('no audio'); return r.blob(); });
  p.catch(() => clips.delete(key));   // a failure isn't kept: try again next time
  clips.set(key, p);
  while (clips.size > 60) clips.delete(clips.keys().next().value);
  return p;
}
/** The Kokoro voice in use, or null when speaking with the Mac's voices. */
function kokoroVoice() {
  const v = (state.settings || {}).speech_voice || '';
  return v.startsWith('kokoro:') ? v : !v && kokoro && kokoro.installed ? 'kokoro:af_heart' : null;
}

/** Get a line ready before it's needed (the next opening move, a puzzle's reaction), so it plays at once. */
export function prefetch(text) {
  const s = state.settings || {}, voice = kokoroVoice();
  if (!voice || !s.speech_auto || !text) return;
  for (const t of sentences(speakable(text))) clip(t, voice, +s.speech_rate || 1);
}

async function sayKokoro(words, voice, rate) {
  const id = ++playId, parts = sentences(words);
  const make = t => clip(t, voice, rate);
  let next = make(parts[0]);
  for (let i = 0; i < parts.length; i++) {
    let blob;
    try { blob = await next; } catch (e) {   // the AI voice failed: say the rest with the Mac's
      if (id === playId) sayMac(parts.slice(i).join(' '), '', rate);
      return;
    }
    if (id !== playId) return;
    if (i + 1 < parts.length) next = make(parts[i + 1]);
    const url = URL.createObjectURL(blob);
    audio = new Audio(url);
    // A clip that won't start (the browser refused it) isn't "said": the Mac's voice says the rest.
    const started = await new Promise(res => { audio.onended = () => res(true); audio.onerror = () => res(false); audio.play().catch(() => res(false)); });
    URL.revokeObjectURL(url);
    if (id !== playId) return;
    if (!started) { sayMac(parts.slice(i).join(' '), '', rate); return; }
  }
  spoke();
}

export function stop() {
  playId++;
  if (audio) { audio.pause(); audio = null; }
  if (mac()) { try { window.webkit.messageHandlers.stopSpeaking.postMessage(1); } catch (e) { /* fine */ } }
  else if (window.speechSynthesis) speechSynthesis.cancel();
  spoke();
}

function spoke() {
  if (speakingBtn) speakingBtn.classList.remove('on');
  speakingBtn = null;
  if (waiter) waiter();
}

/**
 * Say a line of a narration and resolve when it's over (or was cut off). With the
 * voice off it just waits about as long as reading it takes, so a walk-through
 * still plays at a pace you can follow.
 */
let waiter = null, waitStart = 0;
export function narrate(text) {
  const words = speakable(text), read = 1200 + words.length * 45;
  if (!(state.settings || {}).speech_auto || !words) return new Promise(r => setTimeout(r, read));
  say(text);
  // A line can't be spoken faster than this (about 30 characters a second, sped up),
  // so an early "finished" from a voice can't make a walk-through race ahead.
  const floor = words.length * 33 / (+(state.settings || {}).speech_rate || 1);
  return new Promise(res => {
    const start = performance.now();
    const done = () => {
      clearTimeout(t);
      if (waiter === done) waiter = null;
      setTimeout(res, Math.max(0, floor - (performance.now() - start)));
    };
    const t = setTimeout(done, read * 3 + 5000);   // never hang on a voice that doesn't report back
    waiter = done;
    waitStart = start;
  });
}

/**
 * What to say for a card: its own spoken line (data-say: a quick coach's line,
 * not the card read out) when it has one, otherwise its words.
 */
const lineOf = el => (el.dataset && el.dataset.say) || textOf(el);

/** With Auto-read on: say this card's line now (a new explanation just appeared). */
export function autoSay(el) {
  if (!el || !(state.settings || {}).speech_auto) return;
  say(lineOf(el), el.querySelector('.say-btn'));
}

/** The voices to choose from: [{id, name, quality}], best first (Kokoro's, when set up). */
export async function voices() {
  const k = await kokoroInfo();
  const ai = k.installed ? k.voices.map(v => ({ id: v.id, name: `${v.name} · ${v.accent}, ${v.about}`, lang: '', quality: 'ai' })) : [];
  return [...ai, ...await macVoices()];
}
function macVoices() {
  if (mac()) return new Promise(res => {
    window.cc = window.cc || {};
    window.cc.voices = list => res(list);
    window.webkit.messageHandlers.voices.postMessage(1);
    setTimeout(() => res([]), 1500);
  });
  const grab = () => (window.speechSynthesis ? speechSynthesis.getVoices() : []).filter(v => /^en/.test(v.lang))
    .map(v => ({ id: v.voiceURI, name: v.name, lang: v.lang, quality: /premium|enhanced/i.test(v.name) ? 'enhanced' : 'standard' }));
  return new Promise(res => {
    const l = grab();
    if (l.length || !window.speechSynthesis) return res(l);
    speechSynthesis.onvoiceschanged = () => res(grab());
    setTimeout(() => res(grab()), 1000);
  });
}

// The Mac app calls this when speaking ends.
window.cc = window.cc || {};
// (A line cut off just before this one reports late: that isn't this one ending.)
window.cc.spoke = () => { if (!(waiter && performance.now() - waitStart < 300)) spoke(); };

// A speaker button on every explanation: puzzle and game coach cards, opening notes.
const SPOTS = '.coachcard > .title, .learn-note > .learn-move';
function addButtons(root) {
  root.querySelectorAll(SPOTS).forEach(t => {
    if (t.querySelector(':scope > .say-btn')) return;
    const b = document.createElement('button');
    b.className = 'say-btn icon-btn';
    b.title = 'Read aloud';
    b.setAttribute('aria-label', 'Read aloud');
    b.innerHTML = ic('speaker');
    t.appendChild(b);
  });
}
export function watch(root) {
  addButtons(root);
  new MutationObserver(() => addButtons(root)).observe(root, { childList: true, subtree: true });
  root.addEventListener('click', e => {
    const b = e.target.closest('.say-btn');
    if (!b) return;
    e.preventDefault();
    e.stopPropagation();
    if (b.classList.contains('on')) { stop(); return; }
    say(lineOf(b.closest('.coachcard, .learn-note, .card')), b);
  }, true);
  // Leaving a page stops talking.
  addEventListener('hashchange', stop);
}

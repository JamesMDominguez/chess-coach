// Read-aloud: the coach's explanations, spoken with the Mac's own voices.
// In the Mac app the Swift wrapper speaks (AVSpeechSynthesizer: free, offline;
// Premium/Enhanced voices sound best); in a browser, the browser's speech.
// Every explanation card gets a speaker button (added as cards appear), and
// with Auto-read on, new explanations are read as they come up.
import { state } from './app.js';
import { ic } from './icons.js';

const mac = () => { try { return !!window.webkit.messageHandlers.speak; } catch (e) { return false; } };
let speakingBtn = null;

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
    .replace(/→|↳/g, '').replace(/\s*·\s*/g, ', ').replace(/\s+([,.])/g, '$1').trim();
}

/** The words of a card, without its buttons and key hints. */
export function textOf(el) {
  const c = el.cloneNode(true);
  c.querySelectorAll('button, kbd, .say-btn, .no-say, .learn-key, svg').forEach(x => x.remove());
  // Labels and headings get a pause after them, so they don't run into the next words.
  c.querySelectorAll('.concept-chip, .diff-chip, .tag, .learn-move, .title > span').forEach(x => x.append('. '));
  return c.innerText || c.textContent || '';
}

export function say(text, btn = null) {
  stop();
  const words = speakable(text);
  if (!words.trim()) return;
  const s = state.settings || {}, rate = +s.speech_rate || 1;
  if (btn) { speakingBtn = btn; btn.classList.add('on'); }
  if (mac()) { window.webkit.messageHandlers.speak.postMessage({ text: words, voice: s.speech_voice || '', rate }); return; }
  if (!window.speechSynthesis) return;
  const u = new SpeechSynthesisUtterance(words);
  const v = speechSynthesis.getVoices().find(x => x.voiceURI === s.speech_voice || x.name === s.speech_voice);
  if (v) u.voice = v;
  u.rate = rate;
  u.onend = u.onerror = spoke;
  speechSynthesis.speak(u);
}

export function stop() {
  if (mac()) { try { window.webkit.messageHandlers.stopSpeaking.postMessage(1); } catch (e) { /* fine */ } }
  else if (window.speechSynthesis) speechSynthesis.cancel();
  spoke();
}

function spoke() { if (speakingBtn) speakingBtn.classList.remove('on'); speakingBtn = null; }

/** With Auto-read on: read this card now (a new explanation just appeared). */
export function autoSay(el) {
  if (!el || !(state.settings || {}).speech_auto) return;
  say(textOf(el), el.querySelector('.say-btn'));
}

/** The voices to choose from: [{id, name, quality}], best first. */
export function voices() {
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
window.cc.spoke = spoke;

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
    say(textOf(b.closest('.coachcard, .learn-note, .card')), b);
  }, true);
  // Leaving a page stops talking.
  addEventListener('hashchange', stop);
}

// The app shell: pages, settings, theme and small shared helpers.
import * as home from './home.js';
import * as play from './play.js';
import * as puzzles from './puzzles.js';
import * as openings from './openings.js';
import * as settingsPage from './settings.js';
import { watch as watchDropdowns } from './dropdown.js';
import { sound, STYLES as SOUND_STYLES, play as playSound } from './sounds.js';
import { warmLabels } from './coach.js';
import { Board } from './board.js';
import { watch as watchSpeech, stop as stopSpeech } from './speech.js';
import { ic } from './icons.js';

const VIEWS = { home, play, puzzles, openings, settings: settingsPage };

export async function api(path, body) {
  const r = await fetch('/api/' + path, body === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const data = await r.json();
  if (!r.ok || data.error) throw new Error(data.error || r.statusText);
  return data;
}

export const state = { settings: null };

export async function loadSettings() {
  state.settings = await api('settings');
  applyLook();
  return state.settings;
}

export async function saveSettings(patch) {
  state.settings = await api('settings', patch);
  applyLook();
  return state.settings;
}

// Appearance: Light → Dark → Match Mac, the same button as Photo Studio's.
const THEMES = {
  light: ['Light', '<svg class="i" viewBox="0 0 24 24"><circle class="duo" cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>'],
  dark: ['Dark', '<svg class="i" viewBox="0 0 24 24"><path class="duo" d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/><path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/></svg>'],
  auto: ['Match Mac', '<svg class="i" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/></svg>'],
};

// ezInputs' Light or Dark (eztheme-ezinputs.css) to go with data-theme; under
// Match Mac it follows the Mac, live.
const darkMac = matchMedia('(prefers-color-scheme: dark)');
function setEzTheme() {
  const t = document.documentElement.dataset.theme;
  document.documentElement.dataset.eztheme = t === 'dark' || (t === 'auto' && darkMac.matches) ? 'dark' : 'light';
}
darkMac.addEventListener('change', setEzTheme);

function applyLook() {
  const s = state.settings, root = document.documentElement;
  const theme = THEMES[s.theme] ? s.theme : 'light';
  root.dataset.theme = theme;          // the stylesheet handles 'auto' with the Mac's setting
  setEzTheme();
  root.dataset.board = s.board || 'wood';
  // 'off' or a style name (older settings saved true/false).
  sound.on = s.sound !== false && s.sound !== 'off';
  sound.style = SOUND_STYLES[s.sound] ? s.sound : 'wood';
  try { localStorage.setItem('theme', theme); } catch (e) { /* ignore */ }
  // The voice button: Auto-read on or off in one click (Settings › Read aloud has the rest).
  const vb = document.getElementById('voice-btn');
  vb.innerHTML = ic(s.speech_auto ? 'speaker' : 'speaker-off');
  vb.title = s.speech_auto ? 'Voice on: the coach talks you through things (click to mute)' : 'Voice off (click to turn the coach’s voice on)';
  vb.classList.toggle('off', !s.speech_auto);
  vb.onclick = () => { if (s.speech_auto) stopSpeech(); saveSettings({ speech_auto: !s.speech_auto }); };
  const order = Object.keys(THEMES), next = order[(order.indexOf(theme) + 1) % order.length];
  const btn = document.getElementById('theme-btn');
  btn.innerHTML = THEMES[theme][1];
  btn.title = `Appearance: ${THEMES[theme][0]} (click for ${THEMES[next][0]})`;
  btn.onclick = () => saveSettings({ theme: next });
  // The Mac app keeps its title bar and start screen in step.
  try { window.webkit.messageHandlers.theme.postMessage(theme); } catch (e) { /* in a browser */ }
}
document.getElementById('refresh').onclick = () => location.reload();

// Hovering a square name in an explanation lights it up on the current board.
for (const [type, on] of [['mouseover', true], ['mouseout', false]]) {
  document.addEventListener(type, e => {
    const t = e.target.closest && e.target.closest('.sq-link');
    if (t && Board.active && document.contains(Board.active.el)) Board.active.peek(t.dataset.sq, on);
  });
}

// The left rail (the kit's NavRail, react/AppRail.jsx) draws from this:
// the open item, where Learn goes (the last of Puzzles / Openings), and the
// due count on Learn. Change it with setRail, which tells the rail to redraw.
export const rail = { view: 'home', learn: '#' + (() => { try { return localStorage.getItem('learnTab') || 'puzzles'; } catch (e) { return 'puzzles'; } })(), due: '' };
function setRail(patch) {
  Object.assign(rail, patch);
  dispatchEvent(new Event('cc:rail'));
}

let toastTimer;
/** A snackbar at the bottom; with an action it stays until used or closed. */
export function toast(msg, ms = 2600, action = null) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  if (action) {
    const b = document.createElement('button');
    b.className = 'snack-action';
    b.textContent = action.label;
    b.onclick = () => { t.hidden = true; action.run(); };
    t.appendChild(b);
  }
  t.hidden = false;
  clearTimeout(toastTimer);
  if (!action || ms) toastTimer = setTimeout(() => { t.hidden = true; }, ms);   // ms 0 with an action: stays until used
}

/**
 * Text with square names ("e4", "c4") made hoverable: hovering one lights it up
 * on the board. Use instead of esc() for explanations.
 */
export const sqText = s => esc(s).replace(/\b([a-h][1-8])\b/g, '<span class="sq-link" data-sq="$1">$1</span>');

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function when(t) {
  if (!t) return '';
  const d = new Date(t * 1000), now = new Date();
  const days = Math.round((new Date(now.toDateString()) - new Date(d.toDateString())) / 864e5);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return d.toLocaleDateString(undefined, { weekday: 'long' });
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function inTime(t) {
  const s = t - Date.now() / 1000;
  if (s <= 0) return 'now';
  if (s < 3600) return `in ${Math.ceil(s / 60)} min`;
  if (s < 86400) return `in ${Math.round(s / 3600)} h`;
  return `in ${Math.round(s / 86400)} days`;
}

export async function refreshBadge() {
  try {
    const h = await api('home');
    // The Learn icon's count: a hint there's something due, not a wall of work.
    setRail({ due: h.puzzles_due > 99 ? '99+' : String(h.puzzles_due || '') });
    if (h.xp) updateGoal(h.xp);
  } catch (e) { /* ignore */ }
}

/** The top bar's daily-goal ring and streak. */
export function updateGoal(x) {
  const g = document.getElementById('goal');
  g.hidden = false;
  const pct = Math.min(100, Math.round(100 * x.today / x.goal));
  g.querySelector('.fill').setAttribute('stroke-dasharray', `${pct} 100`);
  g.classList.toggle('done', x.done_today);
  document.getElementById('goal-streak').textContent = x.streak;
  g.title = `${x.today} / ${x.goal} XP today · ${x.streak}-day streak${x.freezes ? ` · ${x.freezes} streak freeze${x.freezes > 1 ? 's' : ''}` : ''}`;
  if (x.new_badges && x.new_badges.length) announceBadges(x.new_badges);
}

/**
 * Badges just earned (from any answer's XP state): one snackbar each, after
 * whatever the page is already saying, then they're marked as announced.
 */
const badgeQueue = [], announced = new Set();
let badgeTimer = null;
export function announceBadges(list) {
  const fresh = list.filter(b => !announced.has(b.id));
  if (!fresh.length) return;
  fresh.forEach(b => { announced.add(b.id); badgeQueue.push(b); });
  api('badges/seen', { ids: fresh.map(b => b.id) }).catch(() => {});
  if (!badgeTimer) badgeTimer = setTimeout(nextBadge, 1500);   // after a level-up or goal message
}
function nextBadge(waited = 0) {
  const b = badgeQueue.shift();
  if (!b) { badgeTimer = null; return; }
  if (!document.getElementById('toast').hidden && waited < 8) {   // something else is showing: wait for it
    badgeQueue.unshift(b);
    badgeTimer = setTimeout(() => nextBadge(waited + 1), 700);
    return;
  }
  toast(`Badge earned: ${b.name}. ${b.desc}.`, 4200, { label: 'See badges', run: () => { location.hash = '#home/badges'; } });
  try { playSound('check'); } catch (e) { /* no sound */ }
  badgeTimer = setTimeout(nextBadge, 4400);
}

/**
 * After something that earns XP (r = {xp, goal_reached, state}): a "+10 XP" pop
 * by the goal ring, and a celebration when it completes today's goal.
 */
export function showXp(r) {
  if (!r || !r.state) return;
  updateGoal(r.state);
  if (!r.xp) return;
  const g = document.getElementById('goal'), box = g.getBoundingClientRect();
  const pop = document.createElement('div');
  pop.className = 'xp-pop';
  pop.textContent = `+${r.xp} XP`;
  pop.style.left = box.left + box.width / 2 + 'px';
  pop.style.top = box.bottom + 4 + 'px';
  document.body.appendChild(pop);
  setTimeout(() => pop.remove(), 1400);
  g.classList.remove('bump'); void g.offsetWidth; g.classList.add('bump');
  if (r.goal_reached) celebrate(r.state);
}

function celebrate(x) {
  toast(`Daily goal reached — ${x.streak}-day streak!`, 4000);
  try { playSound('check'); } catch (e) { /* no sound */ }
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const g = document.getElementById('goal').getBoundingClientRect();
  const colors = ['#e9b44c', '#d23a2c', '#3a9a5b', '#2f7fc0', '#fdfaf5'];
  for (let i = 0; i < 28; i++) {
    const c = document.createElement('i');
    c.className = 'confetti';
    const a = Math.random() * Math.PI - Math.PI, d = 60 + Math.random() * 120;
    c.style.left = g.left + g.width / 2 + 'px';
    c.style.top = g.top + g.height / 2 + 'px';
    c.style.background = colors[i % colors.length];
    c.style.setProperty('--dx', `${Math.cos(a) * d * -1}px`);
    c.style.setProperty('--dy', `${Math.abs(Math.sin(a)) * d + 40}px`);
    c.style.setProperty('--r', `${Math.random() * 540 - 270}deg`);
    document.body.appendChild(c);
    setTimeout(() => c.remove(), 1300);
  }
}

/**
 * The top bar's three page slots, like Photo Studio's and ezinputs': where you
 * are (left), this page's tools (middle), actions (right). Pages fill them with
 * HTML and bind their buttons with document.getElementById('tb-…').
 */
export function topbar({ left = '', mid = '', right = '' } = {}) {
  for (const [id, html] of [['tb-left', left], ['tb-mid', mid], ['tb-right', right]]) {
    const slot = document.getElementById(id);
    if (slot.innerHTML !== html) slot.innerHTML = html;
    slot.hidden = !html;
  }
}

/** A title pill: optional back link, an icon tile, the title and a quieter line. */
export function titlePill({ back = null, icon = '', title = '', sub = '' }) {
  return `<div class="title-pill">
    ${back ? `<a class="icon-btn" href="${back}" title="Back" aria-label="Back"><svg class="i" viewBox="0 0 24 24"><path d="m15 5-7 7 7 7"/></svg></a>` : ''}
    ${icon ? `<span class="tb-tile">${icon}</span>` : ''}
    <span class="tb-title">${title}${sub ? `<span class="tb-sub">${sub}</span>` : ''}</span>
  </div>`;
}

let current = null, lastHash = location.hash || '#home';

/**
 * How a page change should move: deeper into the same tab (forward), back out
 * of it (back), or to another tab (switch). "#puzzles/solve" is deeper than "#puzzles".
 */
function navKind(from, to) {
  const a = from.slice(1).split('/'), b = to.slice(1).split('/');
  if ((a[0] || 'home') !== (b[0] || 'home')) return 'switch';
  return b.length > a.length ? 'forward' : b.length < a.length ? 'back' : 'switch';
}

/**
 * Learn: Puzzles and Openings share one rail item, with a switch between them
 * in the top bar's middle on their main pages. The rail item opens whichever
 * you used last.
 */
const LEARN = ['puzzles', 'openings'];
export function learnSwitch(active) {
  return `<nav class="learn-switch" aria-label="Learn">${[['puzzles', 'puzzle', 'Puzzles'], ['openings', 'book', 'Openings']].map(([k, icon, label]) =>
    `<a href="#${k}" class="${k === active ? 'on' : ''}" ${k === active ? 'aria-current="page"' : ''}>${ic(icon)}${label}</a>`).join('')}</nav>`;
}

async function route() {
  if (location.hash === '#lessons') { location.replace('#puzzles/lessons'); return; }   // Lessons lives in Puzzles now
  if (location.hash === '#learn') { let last = 'puzzles'; try { last = localStorage.getItem('learnTab') || last; } catch (e) { /* none */ } location.replace('#' + last); return; }
  const hash = location.hash || '#home';
  const name = (hash.slice(1).split('/')[0]) || 'home';
  if (LEARN.includes(name)) {
    try { localStorage.setItem('learnTab', name); } catch (e) { /* fine */ }
    setRail({ learn: '#' + name });
  }
  const railName = LEARN.includes(name) ? 'learn' : name;
  const view = VIEWS[name] || home;
  const el = document.getElementById('view');
  const swap = async () => {
    setRail({ view: railName });
    if (current && current.leave) current.leave();
    current = view;
    topbar();
    el.scrollTop = 0;
    document.title = `${TITLES[name] || 'Today'} · Chess Coach`;   // the Mac app shows this in its title bar
    await view.show(el, hash.slice(1).split('/').slice(1));
  };
  // The old page stays on screen while the new one gets its data, then one
  // smooth transition (no blank sheet in between). Without View Transitions,
  // or with Reduce motion on, the page just changes.
  const kind = navKind(lastHash, hash);
  lastHash = hash;
  const root = document.documentElement;
  // (Only while the window is visible: a hidden page holds a transition until it's shown.)
  if (document.startViewTransition && document.visibilityState === 'visible' && !matchMedia('(prefers-reduced-motion: reduce)').matches && current) {
    root.dataset.nav = kind;
    root.classList.add('vt');
    const t = document.startViewTransition(swap);
    try { await t.finished; } catch (e) { /* a newer page change took over */ }
  } else {
    el.innerHTML = '';
    await swap();
  }
  refreshBadge();
}
const TITLES = { home: 'Today', play: 'Play', puzzles: 'Learn · Puzzles', lessons: 'Lessons', openings: 'Learn · Openings', settings: 'Settings' };

// Commands from the Mac app's menus (Game and Go), via window.cc.command(name).
const GO = { today: '#home', play: '#play', learn: '#learn', puzzles: '#puzzles', lessons: '#puzzles/lessons', openings: '#openings', settings: '#settings' };
window.cc = Object.assign(window.cc || {}, {   // (speech.js adds its own hooks)
  command(name) {
    if (GO[name]) { location.hash = GO[name]; return; }
    if (name === 'takeback' && document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName)) {
      document.execCommand('undo');   // ⌘Z in a text box still undoes typing
      return;
    }
    if (current === play) { play.command && play.command(name); return; }
    if (name === 'new') { location.hash = '#play'; setTimeout(() => play.command && play.command('new'), 400); }
  },
});

// After desktop/build.sh rebuilds the Mac app, it asks the page to offer a restart.
window.appRebuilt = () => toast('Chess Coach has an update.', 0, {
  label: 'Restart', run: () => { try { window.webkit.messageHandlers.restart.postMessage(1); } catch (e) { /* in a browser */ } },
});

window.addEventListener('hashchange', route);
watchDropdowns(document.getElementById('view'));   // custom dropdowns for every <select>
import('./dist/react.js').then(m => m.mountRail(document.getElementById('rail')));
watchSpeech(document.getElementById('view'));      // a Read aloud button on every explanation
loadSettings().then(route).then(() => {
  // In the background: work out puzzle labels now, so Puzzles and Today open instantly.
  api('mistakes').then(r => warmLabels(r.mistakes)).catch(() => {});
}).catch(e => {
  document.getElementById('view').innerHTML = `<div class="empty">Couldn't reach Chess Coach's engine: ${esc(e.message)}</div>`;
});

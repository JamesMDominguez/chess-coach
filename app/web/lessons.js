// The skill path on the Puzzles home page: one idea at a time, 5 levels each
// (levels come from right-first-time solves), drawn as a snake like a game's level map.
import { esc } from './app.js';
import { CONCEPTS, conceptKey } from './coach.js';
import { ic } from './icons.js';

export const PATH = ['hanging', 'save', 'threat', 'fork', 'pin', 'mate', 'win', 'plan'];
export const LEVELS = [1, 3, 6, 10, 15];

/**
 * Every step's state: {key, total, own, right, level, next, due, locked, current}.
 * lib: {solved: {step: n}, available: {pool: n}} from /api/library/progress — library
 * (Lichess) puzzles count toward levels and give every step puzzles to practise.
 */
export function pathState(mk, lib = { solved: {}, available: {} }) {
  const now = Date.now() / 1000;
  const by = {};
  for (const p of mk) (by[conceptKey(p)] = by[conceptKey(p)] || []).push(p);
  let blocked = false, current = null;
  const steps = PATH.map(key => {
    const mine = by[key] || [];
    const pool = key === 'save' || key === 'threat' ? 'defend' : key;
    const libLeft = (lib.available || {})[pool] || 0;
    const right = mine.reduce((a, p) => a + (p.solved || 0), 0) + ((lib.solved || {})[key] || 0);
    const level = LEVELS.filter(t => right >= t).length;
    const st = { key, total: mine.length + libLeft, own: mine.length, right, level, next: level < 5 ? LEVELS[level] - right : 0,
      due: mine.filter(p => p.due <= now).length, locked: blocked && level === 0 };
    if (!st.locked && !current && st.total && level < 5) { current = key; st.current = true; }
    if (st.total && level === 0 && !st.locked) blocked = true;   // the next steps wait for this one
    return st;
  });
  return steps;
}

/**
 * The path for the Puzzles home page: a snake of rows, one per idea (see snake below).
 * Every coin of an open idea starts its practice; a locked one says why.
 */
const HEX = '50,8 88,30 88,74 50,96 12,74 12,30';
const STAR = 'M0-1L.29-.4.95-.31.48.15.59.81 0 .5-.59.81-.48.15-.95-.31-.29-.4Z';
/** A medallion: a rounded hexagon with a rim, a darker edge below for depth, and the icon. */
function medal(kind, icon, badge = '') {
  return `<span class="medal m-${kind}"><svg viewBox="0 0 100 108" aria-hidden="true">
      <polygon class="m-depth" points="${HEX}" transform="translate(0 7)"/>
      <polygon class="m-rim" points="${HEX}"/>
      <polygon class="m-face" points="${HEX}" transform="translate(50 52) scale(.78) translate(-50 -52)"/>
      <polygon class="m-shine" points="${HEX}" transform="translate(50 52) scale(.66) translate(-50 -52)"/>
    </svg><span class="medal-icon">${icon}</span>${badge}</span>`;
}

/**
 * The snake: one row per idea, alternating direction (like a game's level map).
 * Each row is the idea's medallion and then its 5 level coins; the road
 * U-turns at the end of each row into the next. A reward ends the road.
 */
const RH = 128, TOPY = 70, EDGE = 64;
function snake(width, rows) {
  const span = width - 2 * EDGE - 70, step = span / 5;
  const pts = [];
  for (let r = 0; r < rows; r++) {
    const y = TOPY + r * RH;
    for (let k = 0; k < 6; k++) {
      const x = EDGE + 35 + k * step;
      pts.push([Math.round(r % 2 ? width - x : x), y]);
    }
  }
  pts.push([Math.round(rows % 2 ? width - EDGE - 35 : EDGE + 35), TOPY + rows * RH]);   // the reward
  return pts;
}
/** The road through the points: straight along a row, a half-circle U-turn between rows. */
function snakeRoad(pts, width, doneTo) {
  const R = RH / 2;
  let done = '', todo = '';
  for (let i = 0; i < pts.length - 1; i++) {
    const [x1, y1] = pts[i], [x2, y2] = pts[i + 1];
    let d;
    if (y1 === y2) d = `M${x1} ${y1}H${x2}`;
    else {   // the U-turn, out past the row's end
      const right = x1 > width / 2, e = right ? width - EDGE + 6 : EDGE - 6;
      d = `M${x1} ${y1}H${e}A${R} ${R} 0 0 ${right ? 1 : 0} ${e} ${y2}H${x2}`;
    }
    if (i < doneTo) done += d; else todo += d;
  }
  return `<path class="todo" d="${todo}"/><path class="done" d="${done}"/>`;
}

export function pathHTML(mk, lib, opts = {}) {
  const steps = pathState(mk, lib), W = Math.min(opts.width || 760, 900), n = steps.length;
  const pts = snake(W, n), h = pts[pts.length - 1][1] + 80;
  // How far the amber part of the road goes: through every level done, to the next one.
  let doneTo = 0;
  steps.forEach((st, i) => { if (!st.locked && (st.level > 0 || st.current)) doneTo = i * 6 + Math.min(st.level, 5) + 1; });
  const all = steps.every(s => s.level >= 5);

  const items = steps.map((st, i) => {
    const c = CONCEPTS[st.key], open = !st.locked && st.total > 0;
    const why = st.locked ? `Locked: reach level 1 in ${CONCEPTS[PATH[i - 1]].name} first` : 'No puzzles here yet: they come from your games';
    const go = open ? `href="#puzzles/path/${st.key}"` : `href="#puzzles" data-why="${esc(why)}"`;
    const [mx, my] = pts[i * 6];
    const kind = st.level >= 5 ? 'green' : st.level > 0 || st.current ? 'amber' : 'silver';
    const r = rt(lib, st.key);
    const head = `<a class="snake-idea ${st.locked ? 'locked' : ''}" ${go} style="left:${mx}px;top:${my}px"
        title="${esc(c.name)} — ${esc(st.locked ? why : st.level >= 5 ? 'Mastered' : `Level ${st.level} of 5`)}">
        ${medal(kind, c.icon, st.level >= 5 ? `<span class="node-badge good">${ic('check')}</span>` : st.locked ? `<span class="node-badge">${ic('lock')}</span>` : '')}
        <span class="snake-name">${esc(c.name)}</span>
        ${r.tries && !st.locked ? `<span class="snake-sub">rating ${r.rating}</span>` : ''}
      </a>`;
    const coins = [1, 2, 3, 4, 5].map(k => {
      const [x, y] = pts[i * 6 + k];
      const done = st.level >= k, here = open && st.level === k - 1;
      const left = LEVELS[k - 1] - st.right;
      const hint = !open ? why : done ? `Level ${k} done. Practise again` : here ? `Level ${k}: ${left} more right answer${left > 1 ? 's' : ''}` : `Level ${k}`;
      const kind2 = done ? 'gold' : here ? 'amber' : 'silver';   // the next level of any open idea is amber; the one you're on has the play button
      return `<a class="coin ${done ? 'done' : here ? 'here' : 'ahead'} ${open ? '' : 'locked'}" ${go} style="left:${x}px;top:${y}px" title="${esc(c.name)} — ${esc(hint)}">
        ${here && st.current ? `<span class="coin-bubble">${st.level ? 'Continue' : 'Start'}</span>` : ''}
        ${medal(kind2, done ? ic('check') : here && st.current ? ic('play') : `<b>${k}</b>`)}
      </a>`;
    }).join('');
    return head + coins;
  }).join('');
  const [rx, ry] = pts[pts.length - 1];
  const reward = `<a class="snake-idea reward" href="#home/badges" style="left:${rx}px;top:${ry}px"
      title="${all ? 'Path complete: you earned the Whole path badge' : 'Master all 8 ideas to earn the Whole path badge'}">
      ${medal(all ? 'gold' : 'bronze', ic('crown'))}<span class="snake-name">Path master</span></a>`;

  return `<div class="path snake" style="width:${W}px;height:${h}px">
    <svg class="path-road" viewBox="0 0 ${W} ${h}" width="${W}" height="${h}" aria-hidden="true">${snakeRoad(pts, W, doneTo)}</svg>
    ${items}${reward}
  </div>`;
}

/** Above the path: how far along the whole path you are (levels out of 40). */
export function pathProgressHTML(mk, lib) {
  const steps = pathState(mk, lib);
  const levels = steps.reduce((a, s) => a + Math.min(5, s.level), 0), max = steps.length * 5;
  const mastered = steps.filter(s => s.level >= 5).length;
  return `<div class="card path-progress">
    <span class="tb-tile">${ic('coach')}</span>
    <div class="grow"><b>Path progress</b> <span class="muted small">· ${mastered} of ${steps.length} steps mastered</span>
      <div class="bar"><i style="width:${Math.round(100 * levels / max)}%"></i></div></div>
    <span class="level-pill"><svg viewBox="-1.2 -1.2 2.4 2.4"><path d="${STAR}"/></svg>${levels} / ${max}</span>
  </div>`;
}

/** Your puzzle rating for a step (from library puzzles), or the starting 700. */
const rt = (lib, key) => ((lib && lib.ratings) || {})[key] || { rating: 700, tries: 0, week_ago: 700 };

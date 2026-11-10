// Lessons (on the Puzzles home page): the ideas behind your puzzles. Each concept has a short explanation,
// an example on a small board, your own puzzles of that kind and how well you
// know them, and a button to practise just those.
import { Chess, sqIndex } from './chess.js';
import { miniBoard } from './board.js';
import { esc } from './app.js';
import { CONCEPTS, conceptKey } from './coach.js';
import { ic } from './icons.js';

/** The lesson cards for the Puzzles home page, from your saved mistakes. */
export function lessonCards(mk) {
  const now = Date.now() / 1000;
  const by = {};
  for (const p of mk) {
    const k = conceptKey(p);
    (by[k] = by[k] || []).push(p);
  }
  // Concepts with the most of your puzzles first: that's where your games go wrong.
  // ("Find a good plan" is the catch-all for no-tactic positions, so it always goes last.)
  const keys = Object.keys(CONCEPTS).sort((a, b) => (a === 'plan') - (b === 'plan') || (by[b] || []).length - (by[a] || []).length);
  return `<div class="lessons">${keys.map(k => card(k, by[k] || [], now)).join('')}</div>`;
}

function card(key, mine, now, buttons = true) {
  const c = CONCEPTS[key];
  const ex = new Chess(c.example.fen);
  const arrow = { from: sqIndex(c.example.move.slice(0, 2)), to: sqIndex(c.example.move.slice(2, 4)) };
  const total = mine.length;
  const mastered = mine.filter(p => p.box >= 4).length;
  const tried = mine.filter(p => p.attempts > 0);
  const right = tried.reduce((a, p) => a + (p.solved || 0), 0), attempts = tried.reduce((a, p) => a + (p.attempts || 0), 0);
  const due = mine.filter(p => p.due <= now).length;
  const pct = total ? Math.round(100 * mastered / total) : 0;
  const level = !total ? 'No puzzles yet' : pct >= 70 ? 'Strong' : pct >= 30 ? 'Getting there' : attempts ? 'Learning' : 'New';
  return `<section class="card lesson">
    <div class="lesson-head">
      <span class="tb-tile lesson-icon">${c.icon}</span>
      <div class="grow"><h2>${esc(c.name)}</h2>
        <div class="muted small">${total ? `${total} puzzle${total > 1 ? 's' : ''} from your games${due ? ` · ${due} due` : ''}` : 'None from your games yet'}</div></div>
      <div class="mastery" title="${mastered} of ${total} mastered (right on spaced reviews 2+ weeks apart)">
        <span class="small"><b>${level}</b>${total ? ` · ${pct}%` : ''}</span>
        <div class="bar"><i style="width:${pct}%"></i></div>
      </div>
    </div>
    <div class="lesson-body">
      <figure>${miniBoard(ex, ex.turn, arrow)}<figcaption>${esc(c.example.caption)}</figcaption></figure>
      <div>
        <p class="lesson-text">${esc(c.lesson)}</p>
        ${attempts ? `<p class="muted small">You’ve solved ${right} of ${attempts} tries${mastered ? ` · ${mastered} mastered` : ''}.</p>` : ''}
        <div class="row" style="margin-top:12px" ${buttons ? '' : 'hidden'}>
          ${total ? `<a class="btn primary" href="#puzzles/concept/${key}">${ic('target')}Practise ${total > 1 ? `all ${total}` : 'it'}</a>
            <a class="btn" href="#puzzles/all/${key}">${ic('puzzle')}See them</a>` : `<a class="btn" href="#play">${ic('pawn')}Play a game</a>`}
        </div>
      </div>
    </div>
  </section>`;
}

// ---------------------------------------------------------------- the skill path
//
// The concepts in learning order, each with 5 levels. A level is reached by
// solving puzzles of that kind right first time (on the spaced schedule):
// 1, 3, 6, 10 and 15 right answers. A step unlocks when the one before it
// reaches level 1 — or has no puzzles yet, so an empty step never blocks you.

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
 * The path for the Puzzles home page: a dashed road that zig-zags edge to edge,
 * with a medallion per step sitting on it (silver ahead, amber in progress,
 * green mastered), stars for levels above each, and a reward at the end.
 */
const ROW = 178, TOP = 120, XL = 130, XR = 310, EL = 36, ER = 404, RAD = 30, W = 440;
const nodeX = i => (i % 2 ? XL : XR), nodeY = i => TOP + i * ROW;

/** The road from step i to step i+1: out to the edge, down, and back in. */
function roadSeg(i) {
  const x1 = nodeX(i), y1 = nodeY(i), x2 = nodeX(i + 1), y2 = nodeY(i + 1);
  const e = i % 2 ? ER : EL, s = i % 2 ? -1 : 1;   // which edge, and which way the corner turns
  return `M${x1} ${y1}H${e + s * RAD}Q${e} ${y1} ${e} ${y1 + RAD}V${y2 - RAD}Q${e} ${y2} ${e + s * RAD} ${y2}H${x2}`;
}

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
/** Five stars on an arc above a medallion: one per level earned. */
function starArc(level) {
  return `<svg class="star-arc" viewBox="0 0 130 46" aria-hidden="true">${[-52, -26, 0, 26, 52].map((a, i) => {
    const r = a * Math.PI / 180, x = 65 + 64 * Math.sin(r), y = 78 - 64 * Math.cos(r), sz = a ? 8 : 9.5;
    return `<path class="${i < level ? 'on' : ''}" d="${STAR}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${sz})"/>`;
  }).join('')}</svg>`;
}

export function pathHTML(mk, lib) {
  const steps = pathState(mk, lib);
  const n = steps.length;                     // steps 0..n-1, then the reward at n
  const reached = st => !st.locked && (st.level > 0 || st.current);
  let done = '', todo = '';
  for (let i = 0; i < n; i++) {
    const on = i < n - 1 ? steps[i].level >= 1 && reached(steps[i + 1]) : steps.every(s => s.level >= 5);
    if (on) done += roadSeg(i); else todo += roadSeg(i);
  }
  const firstLocked = steps.findIndex(s => s.locked);
  // A lock on the road where it closes off: the edge it runs down before the first locked step.
  const lockAt = firstLocked > 0 ? [(firstLocked - 1) % 2 ? ER : EL, (nodeY(firstLocked - 1) + nodeY(firstLocked)) / 2] : null;
  const h = nodeY(n) + 100;
  const sparkles = [[60, 40], [400, 300], [30, 620], [420, 860], [70, 1180], [410, 1420], [40, 1660]].filter(([, y]) => y < h - 60);

  const stepsHTML = steps.map((st, i) => {
    const c = CONCEPTS[st.key];
    const state = st.locked ? 'locked' : st.level >= 5 ? 'done' : st.current ? 'current' : st.level > 0 ? 'open' : st.total ? 'ready' : 'empty';
    const kind = state === 'done' ? 'green' : state === 'current' || state === 'open' ? 'amber' : 'silver';
    const hint = st.locked ? `Locked: reach level 1 in ${CONCEPTS[PATH[i - 1]].name} first`
      : !st.total ? 'No puzzles yet' : st.level >= 5 ? 'Mastered'
      : `Level ${st.level} of 5 · ${st.next} more right answer${st.next > 1 ? 's' : ''} to level ${st.level + 1}`;
    const r = rt(lib, st.key);
    const badge = st.locked ? `<span class="node-badge">${ic('lock')}</span>` : st.level >= 5 ? `<span class="node-badge good">${ic('check')}</span>` : '';
    const sub = st.locked ? 'Locked' : !st.total ? 'No puzzles yet' : r.tries ? `rating ${r.rating}` : '';
    // A step opens its puzzles straight away; a locked or empty one says why when clicked.
    const go = !st.locked && st.total ? `href="#puzzles/path/${st.key}"` : `href="#puzzles" data-why="${esc(hint)}"`;
    return `<a class="path-step ${state}" ${go} style="left:${nodeX(i)}px;top:${nodeY(i)}px" title="${esc(c.name)} — ${esc(hint)}">
      <span class="step-tag">${st.current ? (st.level ? 'Continue' : 'Start here') : 'Step ' + (i + 1)}</span>
      ${starArc(st.locked ? 0 : st.level)}
      ${medal(kind, c.icon, badge)}
      <span class="path-name">${esc(c.name)}</span>
      ${sub ? `<span class="path-sub">${esc(sub)}</span>` : ''}
    </a>`;
  }).join('');
  const all = steps.every(s => s.level >= 5);
  const reward = `<a class="path-step reward ${all ? 'done' : 'ahead'}" href="#home/badges" style="left:${nodeX(n)}px;top:${nodeY(n)}px"
      title="${all ? 'Path complete: you earned the Whole path badge' : 'Master all 8 steps to earn the Whole path badge'}">
      <span class="step-tag">Reward</span>
      ${medal(all ? 'gold' : 'bronze', ic('crown'))}
      <span class="path-name">Path master</span>
      <span class="path-sub">${all ? 'earned!' : 'master every step'}</span>
    </a>`;

  return `<div class="path" style="height:${h}px">
    <svg class="path-road" viewBox="0 0 ${W} ${h}" width="${W}" height="${h}" aria-hidden="true">
      ${sparkles.map(([x, y], i) => `<path class="sparkle" d="M0-1Q.1-.1 1 0Q.1.1 0 1Q-.1.1-1 0Q-.1-.1 0-1Z" transform="translate(${x} ${y}) scale(${i % 2 ? 7 : 10})"/>`).join('')}
      <path class="todo" d="${todo}"/><path class="done" d="${done}"/>
    </svg>
    ${lockAt ? `<span class="road-lock" style="left:${lockAt[0]}px;top:${lockAt[1]}px" title="The path opens as you level up">${ic('lock')}</span>` : ''}
    ${stepsHTML}${reward}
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

const pips = (level, cls = '') => `<span class="pips ${cls}">${[1, 2, 3, 4, 5].map(n => `<i class="${n <= level ? 'on' : ''}"></i>`).join('')}</span>`;

/** Beside the path: the step you're on, what it's about, how close the next level is, and Practise. */
export function pathCardHTML(mk, lib) {
  const steps = pathState(mk, lib), st = steps.find(s => s.current);
  if (!st) {
    const all = steps.every(s => s.level >= 5);
    return `<div class="card path-card"><h2>${all ? 'Path complete!' : 'Nothing to practise yet'}</h2>
      <p class="muted">${all ? 'Every step mastered. Keep your puzzles from games ticking over to stay sharp.' : 'Play a game or import yours: your mistakes become the puzzles for each step.'}</p>
      <a class="btn primary" href="${all ? '#puzzles/solve' : '#play'}">${ic(all ? 'puzzle' : 'pawn')}${all ? 'Solve your puzzles' : 'Play a game'}</a></div>`;
  }
  const c = CONCEPTS[st.key], idx = PATH.indexOf(st.key), r = rt(lib, st.key);
  const from = LEVELS[st.level - 1] || 0, to = LEVELS[st.level];
  const pct = Math.round(100 * (st.right - from) / (to - from));
  const idea = c.lesson.split(/(?<=[.!?])\s/)[0];
  return `<div class="card path-card">
    <div class="path-card-head"><span class="tb-tile lesson-icon">${c.icon}</span>
      <div class="grow"><span class="muted small">Step ${idx + 1} of ${PATH.length} · you’re here</span><h2>${esc(c.name)}</h2></div></div>
    <p>${esc(idea)}</p>
    <div class="path-card-level">
      <div class="row" style="justify-content:space-between"><b>Level ${st.level} of 5</b>${pips(st.level, 'big')}</div>
      <div class="bar"><i style="width:${pct}%"></i></div>
      <p class="small muted">${st.next} more right answer${st.next > 1 ? 's' : ''} to reach level ${st.level + 1}.${st.due ? ` ${st.due} of your own puzzles here ${st.due > 1 ? 'are' : 'is'} due.` : ''}</p>
    </div>
    ${r.tries ? `<p class="small"><span class="muted">Your puzzle rating here:</span> <b>${r.rating}</b>${r.rating !== r.week_ago ? ` <span class="${r.rating > r.week_ago ? 'up' : 'down'}">${r.rating > r.week_ago ? '▲' : '▼'} ${Math.abs(r.rating - r.week_ago)} this week</span>` : ''}</p>` : ''}
    <div class="row">
      <a class="btn primary" href="#puzzles/path/${st.key}">${ic('target')}${st.level ? 'Practise · level ' + (st.level + 1) : 'Start level 1'}</a>
      ${st.own ? `<a class="btn" href="#puzzles/all/${st.key}">${ic('puzzle')}Your ${st.own} from games</a>` : ''}
    </div>
  </div>`;
}

/** Your puzzle rating for a step (from library puzzles), or the starting 700. */
const rt = (lib, key) => ((lib && lib.ratings) || {})[key] || { rating: 700, tries: 0, week_ago: 700 };

/** A step's rating: the number, how it moved this week, and what it means. */
function ratingHTML(r) {
  const d = r.rating - r.week_ago;
  return `<div class="step-rating">
    <div><div class="stat">${r.tries ? r.rating : '—'}</div><div class="muted small">your puzzle rating</div></div>
    <p class="small muted">${r.tries >= 5
      ? `${d > 0 ? `<b class="up">▲ ${d}</b> this week. ` : d < 0 ? `<b class="down">▼ ${-d}</b> this week. ` : ''}From ${r.tries} Lichess puzzles. New puzzles are picked a little above it, so it climbs as you get better.`
      : r.tries ? `From ${r.tries} puzzle${r.tries > 1 ? 's' : ''} so far: it settles after about 5. New puzzles are picked a little above it.`
      : 'Solve a few Lichess puzzles here to get a rating (everyone starts at 700). Each puzzle is rated by how many Lichess players solve it.'}</p>
  </div>`;
}

/** One step's page: the lesson, your level and what the next one needs, and Practise. */
export function stepHTML(key, mk, lib) {
  const steps = pathState(mk, lib), st = steps.find(s => s.key === key);
  const c = CONCEPTS[key], now = Date.now() / 1000;
  const mine = mk.filter(p => conceptKey(p) === key);
  const idx = PATH.indexOf(key), prev = idx > 0 ? CONCEPTS[PATH[idx - 1]] : null;
  const progress = st.level >= 5 ? 'Mastered — every level done.'
    : st.total ? `${st.next} more right answer${st.next > 1 ? 's' : ''} to reach level ${st.level + 1}.`
    : 'No puzzles of this kind from your games yet. They appear as you play and import games.';
  return `<div class="step-page">
    <div class="step-head card">
      <span class="tb-tile lesson-icon">${c.icon}</span>
      <div class="grow"><h1 style="font-size:var(--md-sys-typescale-headline-large)">${esc(c.name)}</h1>
        <p class="muted">Step ${idx + 1} of ${PATH.length} · ${st.locked ? `unlocks after level 1 in ${esc(prev.name)}` : `level ${st.level} of 5`}</p></div>
      <div class="step-stars">${[1, 2, 3, 4, 5].map(n => `<span class="${n <= st.level ? 'on' : ''}" title="Level ${n}: ${LEVELS[n - 1]} right answers">★</span>`).join('')}</div>
    </div>
    ${card(key, mine, now, false)}
    <div class="card step-progress">
      <div class="bar"><i style="width:${st.level >= 5 ? 100 : Math.round(100 * (st.right - (LEVELS[st.level - 1] || 0)) / (LEVELS[st.level] - (LEVELS[st.level - 1] || 0)))}%"></i></div>
      <p>${esc(progress)}</p>
      ${st.locked ? '' : ratingHTML(rt(lib, key))}
      <div class="row">
        ${st.total && !st.locked ? `<a class="btn primary" href="#puzzles/path/${key}">${ic('target')}${st.level ? 'Practise · level ' + Math.min(5, st.level + 1) : 'Start level 1'}</a>` : ''}
        ${st.own ? `<a class="btn" href="#puzzles/all/${key}">${ic('puzzle')}Your ${st.own} from games</a>` : st.total ? '' : `<a class="btn" href="#play">${ic('pawn')}Play a game</a>`}
      </div>
    </div>
  </div>`;
}

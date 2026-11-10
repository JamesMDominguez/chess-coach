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
 * The path for the Puzzles home page, in sections like units: each idea gets a
 * banner, then 5 small stops along a winding road (one per level), then its
 * medallion, which shines once the idea is mastered. A reward ends the path.
 * Every stop of an open idea starts its practice; a locked one says why.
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

const GAP = 96, PAD = 64, SWING = 92;   // between stops, above the first, how far the road swings
/** One idea's stops: where each sits (5 levels, then the medallion), swinging left or right. */
function stopPoints(width, side) {
  return [0, 1, 2, 3, 4, 5].map(k => [Math.round(width / 2 + side * SWING * Math.sin(k * Math.PI / 5)), PAD + k * GAP]);
}
/** The road through those points: smooth curves, the part you've done in amber. */
function road(pts, doneTo) {
  const seg = i => { const [x1, y1] = pts[i], [x2, y2] = pts[i + 1], m = (y2 - y1) / 2; return `M${x1} ${y1}C${x1} ${y1 + m} ${x2} ${y2 - m} ${x2} ${y2}`; };
  let done = '', todo = '';
  for (let i = 0; i < pts.length - 1; i++) (i < doneTo ? (done += seg(i)) : (todo += seg(i)));
  return `<path class="todo" d="${todo}"/><path class="done" d="${done}"/>`;
}

export function pathHTML(mk, lib, opts = {}) {
  const steps = pathState(mk, lib), W = opts.width || 440;
  const sections = steps.map((st, i) => {
    const c = CONCEPTS[st.key], r = rt(lib, st.key), side = i % 2 ? -1 : 1;
    const pts = stopPoints(W, side), h = pts[5][1] + 92;
    const open = !st.locked && st.total > 0;
    const state = st.locked ? 'locked' : st.level >= 5 ? 'done' : open ? 'open' : 'empty';
    const why = st.locked ? `Locked: reach level 1 in ${CONCEPTS[PATH[i - 1]].name} first` : 'No puzzles here yet: they come from your games';
    const go = open ? `href="#puzzles/path/${st.key}"` : `href="#puzzles" data-why="${esc(why)}"`;
    const idea = c.lesson.split(/(?<=[.!?])\s/)[0];
    const stops = [1, 2, 3, 4, 5].map((k, j) => {
      const done = st.level >= k, here = open && st.level === k - 1;
      const from = LEVELS[k - 2] || 0, pct = here ? Math.round(100 * (st.right - from) / (LEVELS[k - 1] - from)) : 0;
      const hint = !open ? why : done ? `Level ${k}: done. Practise again` : here ? `Level ${k}: ${LEVELS[k - 1] - st.right} more right answer${LEVELS[k - 1] - st.right > 1 ? 's' : ''} to go`
        : `Level ${k}: ${LEVELS[k - 1]} right answers in all`;
      const cls = done ? 'done' : here ? 'here' : 'ahead';
      return `<a class="stop ${cls} ${st.current && here ? 'current' : ''}" ${go} style="left:${pts[j][0]}px;top:${pts[j][1]}px" title="${esc(hint)}" aria-label="${esc(c.name)} level ${k}">
        ${st.current && here ? `<span class="stop-bubble ${pts[j][0] < W / 2 ? 'to-left' : ''}">${st.level ? 'Continue' : 'Start'}</span>` : ''}
        ${here ? `<svg class="stop-ring" viewBox="0 0 36 36"><circle class="track" cx="18" cy="18" r="16"/>${pct ? `<circle class="fill" cx="18" cy="18" r="16" pathLength="100" stroke-dasharray="${pct} 100"/>` : ''}</svg>` : ''}
        <span class="stop-btn">${done ? ic('check') : here ? ic('play') : !open ? ic('lock') : `<b>${k}</b>`}</span>
      </a>`;
    }).join('');
    const kind = st.level >= 5 ? 'green' : st.level > 0 ? 'amber' : 'silver';
    const finish = `<a class="stop-medal ${state}" href="${st.own ? `#puzzles/all/${st.key}` : '#puzzles'}" ${st.own ? '' : `data-why="${esc(st.level >= 5 ? 'Mastered!' : `Reach level 5 to master ${c.name}`)}"`}
        style="left:${pts[5][0]}px;top:${pts[5][1]}px" title="${esc(st.level >= 5 ? `${c.name}: mastered` : `Master ${c.name}: reach level 5`)}${st.own ? ' · see your puzzles' : ''}">
        ${medal(kind, c.icon, st.level >= 5 ? `<span class="node-badge good">${ic('check')}</span>` : '')}</a>`;
    return `<section class="unit ${state} ${st.current ? 'current' : ''}">
      <div class="unit-banner">
        <span class="unit-icon">${c.icon}</span>
        <div class="grow"><span class="unit-step">Step ${i + 1}${st.locked ? ' · locked' : st.level >= 5 ? ' · mastered' : ''}</span>
          <h3>${esc(c.name)}</h3><p>${esc(st.locked ? why + '.' : idea)}</p></div>
        <div class="unit-side">
          ${open || st.level ? `<span class="unit-level">${st.level >= 5 ? 'Mastered' : st.level ? `Level ${st.level} of 5` : 'Not started'}</span>` : ''}
          ${r.tries ? `<span class="unit-rating">rating ${r.rating}</span>` : ''}
          ${st.own ? `<a class="unit-link" href="#puzzles/all/${st.key}">${st.own} from your games${st.due ? ` · ${st.due} due` : ''}</a>` : ''}
        </div>
      </div>
      <div class="unit-road" style="height:${h}px">
        <svg class="path-road" viewBox="0 0 ${W} ${h}" width="${W}" height="${h}" aria-hidden="true">${road(pts, open ? Math.min(st.level, 5) : 0)}</svg>
        ${stops}${finish}
      </div>
    </section>`;
  }).join('');
  const all = steps.every(s => s.level >= 5);
  return `<div class="path units" style="width:${W}px">${sections}
    <section class="unit reward-unit"><a class="stop-medal reward ${all ? 'done' : ''}" href="#home/badges"
        title="${all ? 'Path complete: you earned the Whole path badge' : 'Master all 8 steps to earn the Whole path badge'}">
      ${medal(all ? 'gold' : 'bronze', ic('crown'))}<b>Path master</b><span class="muted small">${all ? 'earned!' : 'master every step'}</span></a></section>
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

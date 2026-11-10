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

/** The path for the Puzzles home page: a winding trail of steps (done part solid, the rest dotted). */
const ROW = 158, TOP = 54, MID = 200, XS = [0, 70, 100, 70, 0, -70, -100, -70];
const pips = (level, cls = '') => `<span class="pips ${cls}">${[1, 2, 3, 4, 5].map(n => `<i class="${n <= level ? 'on' : ''}"></i>`).join('')}</span>`;

export function pathHTML(mk, lib) {
  const steps = pathState(mk, lib);
  const pt = i => [MID + XS[i % XS.length], TOP + i * ROW + 43];
  const reached = st => !st.locked && (st.level > 0 || st.current);
  let done = '', todo = '';
  for (let i = 0; i < steps.length - 1; i++) {
    const [x1, y1] = pt(i), [x2, y2] = pt(i + 1);
    const seg = `M${x1} ${y1}C${x1} ${y1 + ROW / 2} ${x2} ${y2 - ROW / 2} ${x2} ${y2}`;
    if (steps[i].level >= 1 && reached(steps[i + 1])) done += seg; else todo += seg;
  }
  const h = TOP + (steps.length - 1) * ROW + 130;
  return `<div class="path" style="height:${h}px">
    <svg class="path-trail" viewBox="0 0 ${MID * 2} ${h}" width="${MID * 2}" height="${h}" aria-hidden="true">
      <path class="todo" d="${todo}"/><path class="done" d="${done}"/></svg>
    ${steps.map((st, i) => {
      const c = CONCEPTS[st.key], [x, y] = pt(i);
      const state = st.locked ? 'locked' : st.level >= 5 ? 'done' : st.current ? 'current' : st.total ? 'open' : 'empty';
      const pct = st.level >= 5 ? 100 : Math.round(100 * st.level / 5);
      const hint = st.locked ? `Locked: reach level 1 in ${CONCEPTS[PATH[i - 1]].name} first`
        : !st.total ? 'No puzzles yet' : st.level >= 5 ? 'Mastered'
        : `Level ${st.level} of 5 · ${st.next} more right answer${st.next > 1 ? 's' : ''} to level ${st.level + 1}`;
      const r = rt(lib, st.key);
      return `<a class="path-step ${state}" href="#puzzles/lesson/${st.key}" style="left:${x}px;top:${y - 43}px" title="${esc(c.name)} — ${esc(hint)}">
        ${st.current ? `<span class="path-bubble">${st.level ? 'Continue' : 'Start here'}</span>` : ''}
        <span class="path-node">
          <svg viewBox="0 0 36 36"><circle class="track" cx="18" cy="18" r="16"/>${pct ? `<circle class="fill" cx="18" cy="18" r="16" pathLength="100" stroke-dasharray="${pct} 100"/>` : ''}</svg>
          <span class="path-icon">${c.icon}</span>
          ${st.locked ? `<span class="node-badge">${ic('lock')}</span>` : st.level >= 5 ? `<span class="node-badge">${ic('check')}</span>` : ''}
        </span>
        <span class="path-name">${esc(c.name)}</span>
        ${st.locked ? '<span class="path-level">Locked</span>' : st.total ? pips(st.level) : '<span class="path-level">No puzzles yet</span>'}
        ${!st.locked && r.tries ? `<span class="path-rating" title="Your puzzle rating for this step">${r.rating}</span>` : ''}
      </a>`;
    }).join('')}
  </div>`;
}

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
      <a class="btn" href="#puzzles/lesson/${st.key}">${ic('book')}About this step</a>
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

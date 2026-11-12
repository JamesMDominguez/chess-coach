// The skill path on the Puzzles home page: one idea at a time, 5 levels each
// (levels come from right-first-time solves), drawn as a snake like a game's level map.
// Two parts: tactics (forcing moves) and strategy (quiet positions and endgames,
// see strategy.js). Each part opens at its first step.
import { esc } from './app.js';
import { CONCEPTS, conceptKey } from './coach.js';
import { ic } from './icons.js';
import { medal, snakeHTML, STAR } from './snake.js';
import { STRATEGY_STEPS } from './strategy.js';

export const TACTICS_STEPS = ['hanging', 'save', 'threat', 'fork', 'pin', 'mate', 'win'];
export const PARTS = [{ name: 'Tactics', sub: 'Spot the forcing move: free pieces, forks, pins, mates.', icon: 'bolt', steps: TACTICS_STEPS },
  { name: 'Strategy', sub: 'No tactic on the board? Make a plan. Then win the endgame.', icon: 'c-plan', steps: STRATEGY_STEPS }];
export const PATH = [...TACTICS_STEPS, ...STRATEGY_STEPS];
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
    if (key === STRATEGY_STEPS[0]) { blocked = false; current = null; }   // the strategy part opens on its own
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
 * The path for the Puzzles home page: a snake of rows (snake.js), one per idea:
 * its medallion, then 5 level coins. Every coin of an open idea starts its
 * practice; a locked one says why.
 */
export function pathHTML(mk, lib, opts = {}) {
  const all = pathState(mk, lib);
  return PARTS.map((part, n) => {
    const steps = all.filter(s => part.steps.includes(s.key));
    // The part's banner, like a unit header in a game: as wide as the road below it.
    const levels = steps.reduce((a, s) => a + Math.min(5, s.level), 0), max = steps.length * 5;
    const mastered = steps.filter(s => s.level >= 5).length;
    const w = Math.min(opts.width || 760, 900) - 60;
    return `<div class="path-part"><div class="part-banner" style="max-width:${w}px">
        <span class="title-tile">${ic(part.icon)}</span>
        <div class="grow"><p class="part-kicker">Part ${n + 1} · ${mastered} of ${steps.length} mastered</p>
          <h3>${esc(part.name)}</h3><p class="muted small">${esc(part.sub)}</p></div>
        <span class="level-pill" title="${levels} of ${max} levels in this part"><svg viewBox="-1.2 -1.2 2.4 2.4"><path d="${STAR}"/></svg>${levels} / ${max}</span>
      </div>
      ${partHTML(steps, lib, opts, n === PARTS.length - 1 ? all : null)}</div>`;
  }).join('');
}

/** One part of the path as a snake; the last part ends with the Path master reward. */
function partHTML(steps, lib, opts, everything) {
  // How far the amber part of the road goes: through every level done, to the next one.
  let doneTo = 0;
  steps.forEach((st, i) => { if (!st.locked && (st.level > 0 || st.current)) doneTo = i * 6 + Math.min(st.level, 5) + 1; });
  const all = everything && everything.every(s => s.level >= 5);
  const rows = steps.map((st, i) => {
    const c = CONCEPTS[st.key], open = !st.locked && st.total > 0;
    const why = st.locked ? `Locked: reach level 1 in ${CONCEPTS[steps[i - 1].key].name} first` : 'No puzzles here yet: they come from your games';
    const go = open ? { href: `#puzzles/path/${st.key}` } : { href: '#puzzles', why };
    const kind = st.level >= 5 ? 'green' : st.level > 0 || st.current ? 'amber' : 'silver';
    const r = rt(lib, st.key);
    const head = { ...go, cls: st.locked ? 'locked' : '', title: `${c.name} — ${st.locked ? why : st.level >= 5 ? 'Mastered' : `Level ${st.level} of 5`}`,
      html: `${medal(kind, c.icon, st.level >= 5 ? `<span class="node-badge good">${ic('check')}</span>` : st.locked ? `<span class="node-badge">${ic('lock')}</span>` : '')}
        <span class="snake-name">${esc(c.name)}</span>
        ${r.tries && !st.locked ? `<span class="snake-sub">rating ${r.rating}</span>` : ''}` };
    const coins = [1, 2, 3, 4, 5].map(k => {
      const done = st.level >= k, here = open && st.level === k - 1;
      const left = LEVELS[k - 1] - st.right;
      const hint = !open ? why : done ? `Level ${k} done. Practise again` : here ? `Level ${k}: ${left} more right answer${left > 1 ? 's' : ''}` : `Level ${k}`;
      const kind2 = done ? 'gold' : here ? 'amber' : 'silver';   // the next level of any open idea is amber; the one you're on has the play button
      return { ...go, cls: `${done ? 'done' : here ? 'here' : 'ahead'} ${open ? '' : 'locked'}`, title: `${c.name} — ${hint}`,
        html: `${here && st.current ? `<span class="coin-bubble">${st.level ? 'Continue' : 'Start'}</span>` : ''}
          ${medal(kind2, done ? ic('check') : here && st.current ? ic('play') : `<b>${k}</b>`)}` };
    });
    return { head, coins };
  });
  const reward = everything && { href: '#home/badges', title: all ? 'Path complete: you earned the Whole path badge' : `Master all ${everything.length} steps to earn the Whole path badge`,
    html: `${medal(all ? 'gold' : 'bronze', ic('crown'))}<span class="snake-name">Path master</span>` };
  return snakeHTML({ width: opts.width, rows, reward, done: i => i < doneTo });
}

/** Above the path: how far along the whole path you are (5 levels per step). */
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

/**
 * The banner at the top of the Puzzles page: the step you're on (its medallion,
 * level and how close the next one is) with Continue, and your due puzzles.
 * due: how many of your own puzzles are due.
 */
export function pathBannerHTML(mk, lib, due = 0) {
  const steps = pathState(mk, lib), st = steps.find(s => s.current);
  const dueLink = due ? `<a class="see-all" href="#puzzles/solve">${due} due · Solve ${Math.min(10, due)} ${ic('chev', true)}</a>` : '';
  if (!st) {
    return `<div class="card attention path-banner"><div class="attention-head">
      ${medal('gold', ic('crown'))}
      <div class="grow"><h2>Path complete</h2><p>Every step mastered. Keep sharp with your own puzzles.</p></div>
      ${dueLink}</div></div>`;
  }
  const c = CONCEPTS[st.key], r = rt(lib, st.key);
  const part = STRATEGY_STEPS.includes(st.key) ? 'Strategy' : 'Tactics';
  const how = st.level >= 5 ? 'Mastered' : `${st.next} more right answer${st.next > 1 ? 's' : ''} to level ${st.level + 1}`;
  return `<div class="card attention path-banner"><div class="attention-head">
      ${medal(st.level ? 'amber' : 'silver', c.icon)}
      <div class="grow">
        <p class="path-banner-kicker">${part} · level ${st.level} of 5</p>
        <h2>Next up: ${esc(c.name)}</h2>
        <p>${how}${r.tries ? ` · rating ${r.rating}` : ''}</p>
      </div>
      <div class="path-banner-go">
        <a class="btn primary" href="#puzzles/path/${st.key}">${ic('play')}${st.level || st.right ? 'Continue' : 'Start'}</a>
        ${dueLink}
      </div>
    </div></div>`;
}

/** The path's heading, with how far along you are on the same line (levels earned, steps mastered). */
export function pathHeadHTML(mk, lib) {
  const steps = pathState(mk, lib);
  const levels = steps.reduce((a, s) => a + Math.min(5, s.level), 0), max = steps.length * 5;
  const mastered = steps.filter(s => s.level >= 5).length;
  return `<div class="path-head">
    <h2 title="Learn one idea at a time. Each step has 5 levels: earn them by solving its puzzles right first time. The next step opens at level 1.">Your path</h2>
    <div class="bar" title="${levels} of ${max} levels"><i style="width:${Math.round(100 * levels / max)}%"></i></div>
    <span class="level-pill"><svg viewBox="-1.2 -1.2 2.4 2.4"><path d="${STAR}"/></svg>${levels} / ${max}</span>
    <span class="muted small">${mastered} of ${steps.length} mastered</span>
  </div>`;
}

/** Your puzzle rating for a step (from library puzzles), or the starting 700. */
const rt = (lib, key) => ((lib && lib.ratings) || {})[key] || { rating: 700, tries: 0, week_ago: 700 };

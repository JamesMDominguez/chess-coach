// Puzzles made from your own mistakes, brought back on a spaced schedule.
import { Chess, sqIndex, NAME } from './chess.js';
import { Board } from './board.js';
import { api, state, saveSettings, esc, sqText, toast, inTime, refreshBadge, topbar, titlePill, showXp, learnSwitch } from './app.js';
import { pick, explain, lineText, playLine, hintText, THEMES, themeOf, themeCounts, puzzleJudgment, puzzleConcept, lastMoveNote, hintLadder, CONCEPTS, conceptKey as ownKey, themeKey, whyNot, walk, puzzleVisuals, libraryConcept, defendKind } from './coach.js';
import { ic } from './icons.js';
import { autoSay, prefetch, say, narrate } from './speech.js';
import { pathHTML, pathHeadHTML, pathBannerHTML, pathState, PATH } from './lessons.js';
import { ALL_LINES } from './openings-data.js';
import { STRATEGY, STRATEGY_SAY, strategyConcept, strategyVisuals, strategyAfter } from './strategy.js';
import { LESSONS } from './strategy-lessons.js';
import { rowCard } from './home.js';
import * as checks from './checks.js';
import { TACTICS_STEPS } from './lessons.js';
import { runLesson, seenLesson } from './lesson.js';

/** A quiet-move step (no one right answer): find a good plan, or one of the strategy ideas. */
const quiet = k => k === 'plan' || !!STRATEGY[k];

let el, board, data, queue = [], cur = null, phase = 'solve', tries = 0, epoch = 0;
let wrong = null;      // your last wrong try: {fen (after it), uci, why, replyPv, lineFen?}
let hintLevel = 0;      // 0 none, 1 a question, 2 the concept's hint, 3 which piece
let line = null;       // playing out a forcing line: {chess, at (index in best_pv), done, need}
let session = null;   // this sitting: {total, finished: Set of ids, right, streak, best}
let ratings = {};     // your puzzle rating per path step: {step: {rating, tries, week_ago}} (library puzzles)
let play = null;       // playing out an endgame: {chess, history (positions before your moves), moves, best (your best move now), limit, failed, hinted, busy}
let practice = null;   // practising one kind: {name, short, tip, back, icon, match(p)} (#puzzles/theme/… or #puzzles/concept/…)

export async function show(root, args = []) {
  el = root;
  epoch++;
  if (args[0] === 'all') { location.replace('#puzzles'); return; }   // the old catalog: the path has it all now
  if (!args[0] || args[0] === 'lessons') { practice = null; cur = null; return hub(); }              // the Puzzles home page (#puzzles)
  if (args[0] === 'lesson') { location.replace('#puzzles'); return; }   // the old step page: the path has it all now
  checks.leave();
  if (args[0] === 'check') { window.removeEventListener('keydown', keys); cur = null; return checks.show(root); }   // Is it safe? (checks.js)
  practice = args[0] === 'theme' && THEMES[args[1]]
    ? { ...THEMES[args[1]], back: '#puzzles', icon: ic('target'), match: p => themeKey(p) === args[1] }
    : args[0] === 'path' && CONCEPTS[args[1]]   // a step of the path: up to 5 puzzles that count toward its levels
    ? { name: CONCEPTS[args[1]].name, short: CONCEPTS[args[1]].name, tip: CONCEPTS[args[1]].lesson, path: args[1], back: '#puzzles', icon: ic('coach'), match: p => conceptKey(p) === args[1] }
    : args[0] === 'daily'            // Daily practice: due puzzles + your weakest concept, then a summary
    ? { name: 'Daily practice', short: 'Daily practice', tip: '', daily: true, back: '#home', icon: ic('target'), match: () => true }
    : args[0] === 'after' && THEMES[args[1]]   // after a game: its lesson, practised (play.js sets which positions were this game's)
    ? { ...THEMES[args[1]], name: 'This game’s lesson', short: 'Game lesson', after: args[1], back: '#play', icon: ic('target'), match: p => themeKey(p) === args[1] }
    : args[0] === 'mixed'            // Mixed: puzzles from every open step, nothing says which
    ? { name: 'Mixed puzzles', short: 'Mixed', tip: '', mixed: true, back: '#puzzles', icon: ic('shuffle'), match: () => true }
    : args[0] === 'concept' && CONCEPTS[args[1]]
    ? { name: CONCEPTS[args[1]].name, short: CONCEPTS[args[1]].name, tip: CONCEPTS[args[1]].lesson, back: '#puzzles', icon: ic('coach'), match: p => conceptKey(p) === args[1] }
    : null;
  const T = practice;
  window.removeEventListener('keydown', keys);
  window.addEventListener('keydown', keys);
  el.innerHTML = `<div class="page">
    <div class="head" hidden><div class="grow"><h1>${T ? esc(T.name) : 'Puzzles'}</h1>
      <p class="muted">${T ? esc(T.tip) + ' These puzzles are all mistakes of this kind; practising them doesn’t change when they’re due.'
        : 'Every mistake you make becomes a puzzle. Solve it right and it comes back later (1, 3, 7, 14 days…); miss it and it comes back tomorrow.'}</p></div></div>
    <div id="body"></div></div>`;
  pageTopbar();
  api('library/progress').then(r => { ratings = r.ratings || {}; if (cur && cur.lib && phase === 'solve' && !tries) renderSide(); }).catch(() => {});
  // A step with a lesson (strategy-lessons.js) shows it first, the first time (or when asked for).
  const key = T && T.path;
  if (key && LESSONS[key] && (!seenLesson(key) || lessonAsked)) {
    const id = epoch;
    lessonAsked = false;
    cur = null;
    await runLesson(el.querySelector('#body'), { key, name: CONCEPTS[key].name, icon: T.icon, lesson: LESSONS[key], back: T.back });
    if (id !== epoch) return;
    pageTopbar();
  }
  await load();
}
let lessonAsked = false;   // the Lesson button: show the step's lesson again, then a fresh sitting

export function leave() { epoch++; window.removeEventListener('keydown', keys); checks.leave(); }

/**
 * Keyboard: Space tries again after a wrong move (or goes to the next puzzle once
 * solved — Enter too), H gives a hint, S shows what happens after a wrong try.
 */
function keys(e) {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.target.closest && e.target.closest('input, select, textarea, .menu')) return;
  if (!cur || !el.querySelector('#side')) return;
  const k = e.key.toLowerCase();
  const click = id => { const b = el.querySelector('#' + id); if (b && !b.disabled) { e.preventDefault(); b.click(); return true; } return false; };
  if (k === ' ' || k === 'enter') {
    if (wrong) { e.preventDefault(); tryAgain(); return; }
    if (phase === 'solved' || phase === 'shown') click('next');
  } else if (k === 'h' && (phase === 'solve' || phase === 'line' || phase === 'play')) { e.preventDefault(); giveHint(); }
  else if (k === 's' && wrong) click('show-what');
}

/** Once: find the opponent's last move for older puzzles by replaying your saved coach games. */
async function fillPrevMoves() {
  const r = await api('puzzles/prev-missing');
  if (!r.puzzles.length || !r.games.length) return;
  const want = new Map(r.puzzles.map(p => [p.fen.split(' ').slice(0, 4).join(' '), p.id]));
  const items = [];
  for (const g of r.games) {
    const c = new Chess(g.start_fen || undefined);
    for (const u of g.moves) {
      const key = c.fen().split(' ').slice(0, 4).join(' ');
      const id = want.get(key);
      if (id && c.history.length) { items.push({ id, prev_uci: c.uci(c.history[c.history.length - 1].move) }); want.delete(key); }
      if (!c.move(u)) break;
    }
  }
  if (items.length) await api('puzzles/prev', { items });
}

async function load() {
  try { await fillPrevMoves(); } catch (e) { /* not essential */ }
  if (practice && practice.daily) {
    // Up to 6 due puzzles (tactics first), then 2 from the concept you meet most that isn't mastered.
    const [p, all] = await Promise.all([api('puzzles'), api('mistakes')]);
    const due = p.due.slice().sort((a, b) => quiet(conceptKey(a)) - quiet(conceptKey(b))).slice(0, 6);
    const dueIds = new Set(due.map(x => x.id));
    const counts = {};
    for (const x of all.mistakes) if (!quiet(conceptKey(x)) && x.box < 4) counts[conceptKey(x)] = (counts[conceptKey(x)] || 0) + 1;
    const weakest = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
    const extra = weakest ? all.mistakes.filter(x => conceptKey(x) === weakest[0] && !dueIds.has(x.id) && x.box < 4).slice(0, due.length ? 2 : 8) : [];
    extra.forEach(x => { x.extra = true; });
    data = { due: [...due, ...extra], total: due.length + extra.length, boxes: {}, mastered: 0, weakest: weakest && weakest[0], next_due: p.next_due };
  } else if (practice && practice.after) {
    // This game's mistakes of that kind first (as they were sent, costliest first), then others of the same kind you haven't mastered: 6 in all.
    let fens = [];
    try { const a = JSON.parse(sessionStorage.getItem('cc-after') || 'null'); if (a && a.theme === practice.after) fens = a.fens || []; } catch (e) { /* none */ }
    const all = (await api('mistakes')).mistakes;
    const game = fens.map(f => all.find(p => p.fen === f)).filter(Boolean);
    const more = all.filter(p => practice.match(p) && !game.includes(p) && p.box < 4).sort((a, b) => a.box - b.box || b.created - a.created);
    const mine = [...new Set(game)].concat(more).slice(0, Math.max(6, game.length));
    practice.fromGame = game.length;
    data = { due: mine, total: mine.length, boxes: {}, mastered: 0 };
  } else if (practice && practice.mixed) {
    const [all, lib] = await Promise.all([api('mistakes'), api('library/progress')]);
    const open = pathState(all.mistakes, lib).filter(st => !st.locked && st.total).map(st => st.key);
    const r = await api(`library/mixed?n=${SITTING}&steps=${open.join(',')}`);
    const mine = r.puzzles.map(libPuzzle);
    data = { due: mine, total: mine.length, boxes: {}, mastered: 0 };
  } else if (practice && practice.path) {
    const now = Date.now() / 1000, all = (await api('mistakes')).mistakes;
    const own = all.filter(practice.match).sort((a, b) => (b.due <= now) - (a.due <= now) || a.box - b.box || a.created - b.created);
    const ownDue = own.filter(p => p.due <= now).slice(0, 3);
    const lib = await api(`library/pick?concept=${practice.path}&n=${practice.path === 'save' || practice.path === 'threat' ? 30 : 8}`);
    const libPz = lib.puzzles.map(libPuzzle).filter(p => conceptKey(p) === practice.path).slice(0, 5 - ownDue.length);
    const rest = own.filter(p => !ownDue.includes(p)).slice(0, Math.max(0, 5 - ownDue.length - libPz.length));
    const mine = [...ownDue, ...libPz, ...rest];
    practice.lib = await api('library/progress');
    practice.levelBefore = pathState(all, practice.lib).find(s => s.key === practice.path).level;
    data = { due: mine, total: mine.length, boxes: {}, mastered: 0 };
  } else if (practice) {
    const mk = (await api('mistakes')).mistakes.filter(practice.match);
    data = { due: mk, total: mk.length, boxes: {}, mastered: 0 };
  } else data = await api('puzzles');
  // Real tactics first; "find a good plan" puzzles (no one right answer) at the end. Mixed stays mixed.
  queue = practice && (practice.mixed || practice.after) ? data.due.slice() : data.due.slice().sort((a, b) => quiet(conceptKey(a)) - quiet(conceptKey(b)));
  if (!practice) queue = queue.slice(0, SITTING);   // a sitting of 10 feels doable; "Keep going" brings the next 10
  session = { total: new Set(queue.map(p => p.id)).size, finished: new Set(), right: 0, streak: 0, best: 0 };
  next();
}

const SITTING = 10;

function next() {
  cur = queue.shift() || null;
  tries = 0;
  phase = 'solve';
  if (!cur && practice && practice.daily) { dailyDone(); return; }
  if (!cur && practice && practice.path) { pathDone(); return; }
  if (!cur && practice && practice.mixed) { mixedDone(); return; }
  if (!cur && practice) {
    el.querySelector('#body').innerHTML = `<div class="card" style="max-width:560px"><h2>Done</h2>
      ${sittingScore()}<p>${practice.single ? 'That’s the one.' : practice.after ? `Lesson practised${practice.fromGame ? `, starting with ${practice.fromGame === 1 ? 'the move' : `the ${practice.fromGame} moves`} from your game` : ''}. Take it into the next one: ${esc(practice.tip)}`
        : `You’ve been through all ${data.total} of these. The idea to keep in mind: ${esc(practice.tip)}`}</p>
      <div class="row">${practice.after ? `<a class="btn primary" href="#play">${ic('pawn')}Play another game</a><a class="btn" href="#puzzles">${ic('puzzle')}Puzzles</a>`
        : `<a class="btn primary" href="${practice.single ? practice.back : '#puzzles'}">${ic('puzzle')}${practice.single ? 'Back to all puzzles' : 'Puzzles'}</a><a class="btn" href="#play">${ic('pawn')}Play a game</a>`}</div></div>`;
    pageTopbar();
    return;
  }
  if (!cur) {
    const more = Math.max(0, data.due.length - (session ? session.total : 0));
    el.querySelector('#body').innerHTML = `<div class="card" style="max-width:560px"><h2>${more ? 'Sitting done' : 'All caught up'}</h2>
      ${sittingScore()}<p>${more ? `${more} more due. Keep going, or come back later.` : data.next_due ? 'The next puzzle comes back ' + inTime(data.next_due) + '.' : 'Nothing else is due.'}</p>
      <div class="row">${more ? `<button class="primary" id="keep">${ic('puzzle')}Keep going</button>` : ''}
        <a class="btn ${more ? '' : 'primary'}" href="#puzzles">${ic('prev')}Back to Puzzles</a><a class="btn" href="#play">${ic('pawn')}Play a game</a></div></div>`;
    const k = el.querySelector('#keep');
    if (k) k.onclick = () => show(el, ['solve']);
    pageTopbar();
    return;
  }
  layout();
  hintLevel = 0;
  line = null;
  wrong = null;
  play = null;
  const c = new Chess(cur.fen);
  board.setOrientation(c.turn);
  board.arrows([]);
  board.setMarks({});
  board.set(c, { lastMove: prevMove(cur), movable: c.turn });
  if (!hidden()) drawVisuals();
  if (cur.playout) startPlay();
  renderSide();
}

/** In a mixed sitting the idea stays hidden until the puzzle is over (you'd have no label in a game). */
const hidden = () => !!(practice && practice.mixed) && (phase === 'solve' || phase === 'line');
const WAS = { hanging: 'It was a free piece.', fork: 'It was a fork.', pin: 'It was a pin.', mate: 'It was a checkmate.', win: 'There was material to win.',
  save: 'Your piece needed saving.', threat: 'Their threat needed stopping.' };
const MIXED_PROMPT = ['Your move. Is there a tactic here, or is it a quiet position?', 'Your move. Look at checks, captures and threats, for both sides. Then decide.',
  'What’s going on here? Find the best move.'];

/** The puzzle's picture: attackers/defenders or the last move's threat (see puzzleVisuals). */
function drawVisuals() {
  cur.visuals = cur.visuals || (STRATEGY[conceptKey(cur)] && !cur.playout ? strategyVisuals(cur.fen, conceptKey(cur)) : puzzleVisuals(cur.fen, cur.prev_uci, conceptOf(cur)));
  board.arrows(cur.visuals.arrows);
  board.setMarks(cur.visuals.marks);
}

/** The puzzle's idea (computed once per puzzle). */
const conceptOf = p => p.concept || (p.concept = p.strategy
  ? strategyConcept(p.fen, p.best_uci, p.libConcept, p.tempt, p.drop)
  : p.lib
  ? libraryConcept(p.fen, p.best_pv, p.libConcept === 'defend' ? defendKind(p.fen, p.best_uci).key : p.libConcept)
  : puzzleConcept(p.fen, p.played_uci, puzzleJudgment(p)));
/** A puzzle's step key: library puzzles from their concept, your own from the remembered labels. */
const conceptKey = p => (p.lib ? conceptOf(p).key : ownKey(p));

function sanOf(fen, uci) {
  const c = new Chess(fen), m = c.find(uci);
  return m ? c.san(m) : uci;
}

/** A library (Lichess) row as a puzzle: the opponent's first move is played, the rest is the solution. */
function libPuzzle(row) {
  const x = row.extra;
  if (x) {   // a strategy position: you move first, and any move on its list (or as good) counts
    const best = x.idea || (x.good || [])[0] || null;
    return { lib: true, strategy: true, playout: !!x.playout, mate: x.mate || 0, good: x.good || [], tempt: x.tempt || null, drop: x.drop || 0, id: 'L' + row.id, libId: row.id, fen: row.fen, prev_uci: null,
      best_uci: best, best_pv: best ? [best] : [], reply_pv: [], played_uci: null, played_san: null, kind: null, source: 'strategy',
      rating: row.rating, libConcept: row.concept, due: Infinity, box: 0 };
  }
  const c = new Chess(row.fen), prev = row.moves[0];
  c.move(prev);
  return { lib: true, id: 'L' + row.id, libId: row.id, fen: c.fen(), prev_uci: prev, best_uci: row.moves[1], best_pv: row.moves.slice(1),
    reply_pv: [], played_uci: null, played_san: null, kind: null, source: 'lichess', rating: row.rating, libConcept: row.concept, due: Infinity, box: 0 };
}

/** The end of a path session: level progress, a level-up celebration, what's next. */
async function pathDone() {
  const id = epoch, key = practice.path, before = practice.levelBefore || 0;
  const all = (await api('mistakes')).mistakes;
  if (id !== epoch) return;
  const steps = pathState(all, await api('library/progress')), st = steps.find(s => s.key === key);
  const up = st.level > before;
  if (up) {
    const r = await api('xp', { kind: 'levelup', note: `${key} level ${st.level}` }).catch(() => null);
    if (r && r.xp) showXp(r);
    toast(`${CONCEPTS[key].name}: level ${st.level} reached!${r && r.xp ? ' +' + r.xp + ' XP' : ''}`, 4500);
  }
  const nextStep = steps[PATH.indexOf(key) + 1];
  const done = session ? session.finished.size : 0, right = session ? session.right : 0;
  el.querySelector('#body').innerHTML = `<div class="card daily-done">
      <span class="tb-tile lesson-icon" style="width:64px;height:64px;font-size:32px">${CONCEPTS[key].icon}</span>
      <h2>${up ? `Level ${st.level} reached!` : st.level >= 5 ? 'Mastered!' : 'Session done'}</h2>
      <div class="step-stars big">${[1, 2, 3, 4, 5].map(n => `<span class="${n <= st.level ? 'on' : ''} ${up && n === st.level ? 'pop' : ''}">★</span>`).join('')}</div>
      <p>${right}/${done} right first time${(session && session.xp) ? ` · +${session.xp} XP` : ''}</p>
      <p class="muted">${st.level >= 5 ? 'Every level of this step is done.' : `${st.next} more right answer${st.next > 1 ? 's' : ''} to level ${st.level + 1}. Puzzles you got right come back on their schedule; ones you missed come back tomorrow.`}</p>
      <div class="row" style="justify-content:center;margin-top:12px">
        ${nextStep && !nextStep.locked && st.level >= 1 ? `<a class="btn primary" href="#puzzles/path/${nextStep.key}">${ic('next')}Next step: ${esc(CONCEPTS[nextStep.key].name)}</a>` : ''}
        <button id="again">${ic('repeat')}Practise again</button>
        <a class="btn" href="#puzzles">${ic('prev')}Back to the path</a>
      </div>
    </div>`;
  el.querySelector('#again').onclick = () => show(el, ['path', key]);
  pageTopbar();
}

/** The end of a mixed sitting: how you did on each kind, and the one to practise. */
function mixedDone() {
  const kinds = Object.entries((session && session.kinds) || {});
  const done = session ? session.finished.size : 0, right = session ? session.right : 0;
  const name = k => k === 'quiet' ? 'Quiet positions' : CONCEPTS[k].name;
  const icon = k => k === 'quiet' ? 'c-plan' : 'c-' + k;
  const weak = kinds.filter(([, v]) => v.right < v.n).sort((a, b) => (a[1].right / a[1].n) - (b[1].right / b[1].n))[0];
  const weakHref = weak ? (weak[0] === 'quiet' ? '#puzzles/path/develop' : `#puzzles/path/${weak[0]}`) : '';
  el.querySelector('#body').innerHTML = `<div class="card daily-done mixed-done">
      <span class="tb-tile lesson-icon" style="width:64px;height:64px;font-size:32px">${ic('shuffle')}</span>
      <h2>${done && right === done ? 'Perfect!' : 'Sitting done'}</h2>
      <p>${right}/${done} right first time${session && session.xp ? ` · +${session.xp} XP` : ''}</p>
      <div class="rows">${kinds.sort((a, b) => b[1].n - a[1].n).map(([k, v]) => rowCard({ icon: icon(k), title: name(k),
        sub: `${v.right} of ${v.n} spotted`, right: `<span class="pill ${v.right === v.n ? 'won' : v.right ? '' : 'lost'}">${v.right === v.n ? 'All' : v.right ? 'Some' : 'Missed'}</span>` })).join('')}</div>
      <div class="row" style="justify-content:center;margin-top:12px">
        ${weak ? `<a class="btn primary" href="${weakHref}">${ic('target')}Practise ${esc(name(weak[0]).toLowerCase())}</a>` : ''}
        <button class="${weak ? '' : 'primary'}" id="again">${ic('shuffle')}Another 10</button>
        <a class="btn" href="#puzzles">${ic('prev')}Back to Puzzles</a>
      </div>
    </div>`;
  el.querySelector('#again').onclick = () => show(el, ['mixed']);
  pageTopbar();
}

/** The end of Daily practice: XP, a perfect-session bonus, the streak, and what's next. */
async function dailyDone() {
  const id = epoch;
  const done = session ? session.finished.size : 0, right = session ? session.right : 0;
  let bonus = null;
  if (done >= 3 && right === done) bonus = await api('xp', { kind: 'perfect', note: 'daily practice' }).catch(() => null);
  const [x, o] = await Promise.all([api('xp'), api('openings')]);
  if (id !== epoch) return;
  if (bonus) showXp(bonus);
  const now = Date.now() / 1000;
  const openingDue = ALL_LINES.filter(l => o.progress[l.id] && o.progress[l.id].due <= now).length;
  const earned = (session ? session.xp || 0 : 0) + (bonus ? bonus.xp : 0);
  const pct = Math.min(100, Math.round(100 * x.today / x.goal));
  el.querySelector('#body').innerHTML = `<div class="card daily-done">
      <div class="daily-ring ${x.done_today ? 'done' : ''}"><svg viewBox="0 0 36 36"><circle class="track" cx="18" cy="18" r="15"/><circle class="fill" cx="18" cy="18" r="15" pathLength="100" stroke-dasharray="${pct} 100"/></svg>
        <span>${x.done_today ? ic('flame') : `${x.today}<small>/${x.goal}</small>`}</span></div>
      <h2>${done ? (right === done && done >= 3 ? 'Perfect practice!' : 'Practice done') : 'Nothing to practise right now'}</h2>
      <div class="rv-stats" style="justify-content:center">
        <div><b>+${earned}</b><span>XP earned</span></div>
        ${done ? `<div><b>${right}/${done}</b><span>right first time</span></div>` : ''}
        <div><b>${x.streak}</b><span>day streak${x.freezes ? ` · ${x.freezes} freeze${x.freezes > 1 ? 's' : ''}` : ''}</span></div>
      </div>
      <p class="muted">${x.done_today ? 'Today’s goal is done. See you tomorrow!' : `${x.goal - x.today} XP to go for today’s goal.`}${bonus ? ' Perfect session: +' + bonus.xp + ' XP bonus.' : ''}</p>
      <div class="row" style="justify-content:center;margin-top:12px">
        ${openingDue ? `<a class="btn primary" href="#openings/practice">${ic('book')}Review ${openingDue} opening line${openingDue > 1 ? 's' : ''}</a>` : ''}
        <a class="btn ${openingDue ? '' : 'primary'}" href="#puzzles/solve">${ic('puzzle')}Keep going</a>
        <a class="btn" href="#home">${ic('home')}Back to Today</a>
      </div>
    </div>`;
  pageTopbar();
}

/** Bring a missed puzzle back once more before this sitting ends (only once, or a session could go on for ever). */
function again(p) {
  if (!session) return;
  session.again = session.again || new Set();
  if (session.again.has(p.id) || queue.includes(p)) return;
  session.again.add(p.id);
  queue.push(p);
}

/** The opponent's move just before the puzzle, for the board's highlight. */
const prevMove = p => p.prev_uci ? { from: sqIndex(p.prev_uci.slice(0, 2)), to: sqIndex(p.prev_uci.slice(2, 4)) } : null;

/** The hint ladder for this move (coach.js hintLadder): a question, the idea here, the piece. Each rung has its picture. */
function hintLines(concept) {
  if (phase === 'play') return hintLadder(play.chess.fen(), play.best || '', null, concept.key, null, concept.hint);
  const inLine = phase === 'line', at = inLine ? line.at : 0;
  const fen = inLine ? line.chess.fen() : cur.fen, u = inLine ? cur.best_pv[at] : cur.best_uci;
  return hintLadder(fen, u, inLine ? cur.best_pv[at - 1] : cur.prev_uci, concept.key, inLine ? null : concept.target, concept.hint, (cur.best_pv || []).slice(at));
}

/** Draw the current rung's picture on the board. */
function applyHint() {
  if (!hintLevel || !cur) return;
  const r = hintLines(conceptOf(cur))[hintLevel - 1];
  board.setMarks(r.marks);
  board.arrows(r.arrows);
}

/** Hints: a question first (free), then the idea in this position, then the piece to move. */
function giveHint() {
  if (phase !== 'solve' && phase !== 'line' && phase !== 'play') return;
  if (wrong) tryAgain();
  hintLevel = Math.min(3, hintLevel + 1);
  if (phase === 'play' && hintLevel >= 2) play.hinted = true;
  applyHint();
  renderSide('hint');
}

/** The hint card: which rung you're on, what it says, and a way to the next one (with what it costs). */
function hintHTML(concept) {
  if (!hintLevel) return '';
  const r = hintLines(concept)[hintLevel - 1];
  // The first hint is free; from the second, a right first try earns half (practice sets earn half anyway).
  const half = hintLevel === 1 && !tries && (cur.lib || !((practice && !practice.daily && !practice.path) || cur.extra));
  return `<div class="hint-step">
      <p class="hint-head no-say">${ic('hint')}<b>Hint ${hintLevel} of 3</b><span class="hint-dots">${[1, 2, 3].map(n => `<i class="${n <= hintLevel ? 'on' : ''}"></i>`).join('')}</span></p>
      <p class="hint-text">${sqText(r.text)}</p>
      ${hintLevel < 3 ? `<p class="hint-more no-say"><button class="tonal" id="more-hint">${hintLevel === 1 ? 'Another hint' : 'Show me the piece'}<kbd>H</kbd></button>${half ? '<span class="muted small">halves this puzzle’s XP</span>' : ''}</p>` : ''}
    </div>`;
}

function layout() {
  const body = el.querySelector('#body');
  if (body.querySelector('#board')) return;
  body.innerHTML = `<div class="arena"><div><div id="board"></div></div><div class="panel" id="side"></div></div>`;
  board = new Board(body.querySelector('#board'), { onMove });
}

const SOURCE = { coach: 'a game against the coach', chesscom: 'one of your Chess.com games', lichess: 'a Lichess puzzle', strategy: 'a strategy position' };

/**
 * How hard a library puzzle is for you: its Lichess rating, and a word comparing
 * it with your rating for this step (warm-up, your level, stretch).
 */
function difficultyChip(p) {
  const mine = (ratings[conceptKey(p)] || { rating: 700 }).rating, d = p.rating - mine;
  const [cls, word, tip] = d < -100 ? ['easy', 'Warm-up', 'easier than your rating']
    : d <= 100 ? ['level', 'Your level', 'close to your rating'] : ['hard', 'Stretch', 'harder than your rating'];
  return `<span class="diff-chip ${cls}" title="Rated ${p.rating}${p.strategy ? '' : ' by Lichess players'}: ${tip} for this step (${mine})."><i></i>${word} · ${p.rating}</span>`;
}

/** After a first try at a library puzzle: your new rating for the step and how it moved. */
function ratingChangeHTML(rc, name) {
  const d = rc.after - rc.before;
  return `<p class="rating-change ${d > 0 ? 'up' : d < 0 ? 'down' : ''}">Your rating for ${esc(name)}: <b>${rc.after}</b>
    <span>${d > 0 ? '▲ ' + d : d < 0 ? '▼ ' + -d : 'no change'}</span></p>`;
}

/**
 * What the voice says about a puzzle: a quick prompt when it appears, a reaction
 * when it's solved or shown, a reason when a try fails. Short, and not the card
 * read out (see speech.js).
 */
const SAY_START = {
  hanging: ['There’s a free piece somewhere. Grab it.', 'Look for something unguarded.', 'Something’s free here. Find it.'],
  fork: ['Look for a fork.', 'One move can hit two things here.', 'Find the double attack.'],
  pin: ['There’s a pin to use.', 'Something’s stuck. Make it pay.'],
  mate: ['There’s a checkmate here. Find it.', 'Mate is on the board. Look at your checks.'],
  win: ['There’s material to win. Start with forcing moves.', 'Checks, captures, attacks. Something wins here.'],
  threat: ['They’re threatening something. Stop it.', 'What’s their threat? Deal with it first.'],
  plan: ['No tactic here. Just improve your position.', 'A quiet move is needed. Make your position better.'],
  ...STRATEGY_SAY,
};
const SAY_DONE = { hanging: 'Free piece, grabbed.', fork: 'That fork wins material.', pin: 'The pin pays off.', mate: 'Checkmate!',
  win: 'That wins material.', save: 'Piece saved.', threat: 'Threat stopped.', plan: 'Good, solid move.',
  develop: 'Another piece in the game.', centre: 'The centre is yours.', activate: 'That piece has a real job now.', files: 'Rook on the open file.',
  trade: 'Good trade. When you’re ahead, simple is best.', basicmate: 'Checkmate! Well done.', kpawn: 'A new queen. That ending is won.' };
const SAY_SHOWN = { hanging: 'It was a free piece.', fork: 'It was a fork.', pin: 'It was a pin.', mate: 'There was a checkmate.',
  win: 'There was material to win.', save: 'Your piece needed saving.', threat: 'Their threat needed stopping.', plan: 'This was the best plan.',
  develop: 'A piece needed developing.', centre: 'The centre was the place.', activate: 'That piece needed a better square.', files: 'The rook wanted the open file.', trade: 'A trade made it simple.' };
/** A puzzle's opening line (p: the puzzle, c: its concept). */
function startLine(p, c) {
  const k = c.key, seed = String(p.id) + 0;
  if (k === 'save') {
    const q = c.target != null ? new Chess(p.fen).board[c.target] : null;
    const piece = q ? NAME[q.toLowerCase()] : 'piece';
    return pick([`Your ${piece} is in trouble. Save it.`, `Rescue your ${piece}.`], seed);
  }
  if (k === 'threat' && /checkmate/.test(c.prompt)) return 'They’re threatening mate. Defend!';
  return pick(SAY_START[k] || ['Your move. What’s going on here?'], seed);
}
/** What it says when you solve it first time (made ahead, so it's instant). */
const doneLine = (p, c, n = 1) => `${pick(['Nice!', 'Yes!', 'Got it!'], String(p.id) + n)} ${SAY_DONE[c.key] || ''}`;

function spokenFor(concept, result) {
  const k = concept.key, seed = String(cur.id) + tries;
  if (hintLevel && (!result || result === 'hint') && (phase === 'solve' || phase === 'line' || phase === 'play')) return hintLines(concept)[hintLevel - 1].text;
  if (phase === 'solve' && !result) return hidden() ? pick(['Your move. What’s going on here?', 'Tactic, or a quiet move? You decide.', 'Have a good look. Your move.'], String(cur.id)) : startLine(cur, concept);
  if ((result === 'wrong' || result === 'lineWrong') && wrong) return `${wrong.why.say} Try again.`;
  if (result === 'wrong') return 'Not quite. Try again.';
  if (result === 'lineGood') return pick(['Good, keep going.', 'Yes, next move.'], seed + line.done);
  if (result === 'lineWrong') return 'Not that one.';
  if (result === 'ok' || result === 'also') return doneLine(cur, concept, tries);
  if (phase === 'shown') return `Here’s the answer. ${SAY_SHOWN[k] || ''} Step through the line to see it.`;
  return '';
}
let spokenFor_last = null;   // the puzzle whose prompt was last spoken (say it once, not on every redraw)

function renderSide(result) {
  const c = new Chess(cur.fen), side = c.turn === 'w' ? 'White' : 'Black';
  const left = queue.length;
  const s = el.querySelector('#side');
  if (!s) return;   // you've left the puzzle (a late answer from the server)
  const concept = conceptOf(cur);
  const chip = hidden() ? `<span class="concept-chip">${ic('shuffle')} Mixed</span>` : `<span class="concept-chip">${concept.icon} ${esc(concept.name)}</span>`;
  const diff = cur.lib ? difficultyChip(cur) : '';
  const origin = cur.strategy ? (cur.playout ? 'An endgame to play out: the computer defends as well as it can.' : 'A position from the coach’s strategy set. More than one move can be right.')
    : cur.lib ? `From the Lichess puzzle collection.` : `In ${SOURCE[cur.source] || 'a game'} you played <b>${esc(cur.played_san || cur.played_uci)}</b> here${cur.move_number ? ' (move ' + cur.move_number + ')' : ''} — a ${esc(cur.kind)}.`;
  let body;
  if (phase === 'solve' || phase === 'line' || phase === 'play') {
    const last = phase === 'solve' && !hidden() ? lastMoveNote(cur.fen, cur.prev_uci) : '';
    const togo = phase === 'line' ? line.need - line.done : concept.steps;
    body = `<div class="card coachcard concept">
        <div class="title">${chip}${diff}<span class="muted small" style="font-style:normal;font-family:var(--sans)">${side} to move</span></div>
        ${phase === 'line'
          ? `<p class="prompt"><b>${result === 'lineWrong' ? 'Not that one.' : pick(['Good! Keep going.', 'Yes! Keep it up.', 'That’s it, keep going.'], cur.id + ':' + line.done)}</b> ${togo} more move${togo > 1 ? 's' : ''} to finish the idea.</p>`
          : `<p class="prompt">${sqText(hidden() ? pick(MIXED_PROMPT, String(cur.id)) : concept.prompt)}</p>
             ${last ? `<p class="lastmove">↳ ${sqText(last)}</p>` : ''}
             ${cur.visuals && cur.visuals.legend && !hidden() && !hintLevel ? `<p class="legend"><i class="lg-${cur.visuals.tone || 'red'}"></i>${esc(cur.visuals.legend)}</p>` : ''}
             ${concept.steps > 1 && !hidden() ? `<p class="small muted">This one takes ${concept.steps} moves — play them all.</p>` : ''}
             ${phase === 'play' ? `<p class="small muted no-say">${result === 'playGood' ? pick(['Good. Keep going.', 'That keeps the win.', 'Yes, carry on.'], cur.id + ':' + play.moves) + ' · ' : ''}Your move ${play.moves + 1}${play.limit ? ` of ${play.limit}` : ''}</p>` : ''}
             ${result === 'wrong' && !wrong ? `<p class="miss" style="color:var(--q-blunder)"><b>Not quite.</b> Have another look${tries > 1 ? ', or take a hint' : ''}.</p>` : ''}`}
        ${wrong ? `<div class="why-not">
            <p class="why-head">${ic('flag')}${esc(wrong.why.headline)}</p>
            <ul class="reasons open">${wrong.why.reasons.map(r => `<li>${sqText(r)}</li>`).join('')}</ul>
            <div class="row"><button class="primary" id="try-again">${ic('undo')}Try again<kbd>Space</kbd></button>
              <button id="show-what">${ic('play')}Show what happens<kbd>S</kbd></button></div>
          </div>` : ''}
        ${hintHTML(concept)}
        ${phase === 'solve' && !hidden() ? `<p class="small muted origin">${origin}</p>` : ''}
      </div>`;
  } else {
    const ex = cur.lib ? null : explain(cur.fen, cur.played_uci, puzzleJudgment(cur));
    const good = phase === 'solved';
    body = `<div class="card coachcard ${good ? 'best' : 'blunder'}">
        <div class="title">${good ? (result === 'also' ? 'That works too!' : pick(['Nice!', 'Got it!', 'Well spotted!', 'That’s it!'], cur.id)) : 'Here’s the answer'} ${chip}${diff}</div>
        ${practice && practice.mixed ? `<p class="small muted mixed-was">${quiet(conceptKey(cur)) ? 'No tactic here: a quiet, good move was the answer.' : esc(WAS[conceptKey(cur)] || 'There was a tactic here.')}</p>` : ''}
        ${cur.lib && cur.ratingChange ? ratingChangeHTML(cur.ratingChange, concept.name) : ''}
        <h3 class="idea-h">The idea</h3>
        <p class="idea">${sqText(concept.idea)}</p>
        ${concept.contrast ? `<p class="idea contrast">${sqText(concept.contrast)}</p>` : ''}
        ${phase === 'solved' && cur.after && cur.after.legend ? `<p class="legend no-say"><i class="lg-green"></i>${esc(cur.after.legend)}</p>` : ''}
        ${stepsHTML()}
        ${ex ? `<p class="small"><b>What went wrong in your game:</b> ${sqText(ex.reasons[0] || ex.text)}</p>` : ''}
        <p class="muted small no-say">${cur.strategy && !cur.added ? `Strategy position · rated ${cur.rating}.` : cur.lib ? (cur.added ? 'Added to your puzzles — it comes back tomorrow.' : `Lichess puzzle · rated ${cur.rating}.`) : ((practice && !practice.daily) || cur.extra ? '' : good && tries === 1 ? 'Comes back ' + inTime(cur.due) + '.' : 'Comes back tomorrow.')}</p>
      </div>
      <div class="row"><button class="primary" id="next">${left ? 'Next puzzle' + ic('next', true) : ic('check') + 'Finish'}<kbd>Space</kbd></button>
        <button class="tonal" id="like">${ic('repeat')}Another puzzle like this</button>
        ${cur.best_pv && cur.best_pv.length ? `<button id="replay">${ic('play')}Play through the line</button>` : ''}
        ${cur.lib ? '' : `<button class="ghost" id="hide" title="Never show this puzzle again">${ic('flag')}Not useful</button>`}</div>`;
  }
  // The voice: a quick prompt when a puzzle appears (once), then a reaction to each answer.
  queueMicrotask(() => {
    const card = s.querySelector('.coachcard');
    if (!card) return;
    card.dataset.say = spokenFor(concept, result);
    const fresh = phase === 'solve' && !result && !tries && spokenFor_last !== cur.id;
    if (fresh) {
      spokenFor_last = cur.id;
      // Ready ahead: the "solved" reaction, and the next puzzle's opening line.
      prefetch(doneLine(cur, concept));
      const nx = queue[0];
      if (nx) { try { prefetch(startLine(nx, conceptOf(nx))); } catch (e) { /* fine */ } }
    }
    if (fresh || ['ok', 'also', 'wrong', 'lineWrong', 'hint'].includes(result) || phase === 'shown') autoSay(card);
  });
  s.innerHTML = body + `<div class="muted small">${practice && practice.single ? '' : practice && (practice.daily || practice.path || practice.mixed) ? `${left} to go` : practice ? `${left} more of this kind` : `${left} to go`}</div>`;
  if (s.querySelector('#more-hint')) s.querySelector('#more-hint').onclick = giveHint;
  if (wrong) {
    s.querySelector('#try-again').onclick = tryAgain;
    s.querySelector('#show-what').onclick = playRefutation;
  }
  if (phase === 'solved' || phase === 'shown') {
    s.querySelector('#next').onclick = () => { refreshBadge(); next(); };
    if (s.querySelector('#replay')) s.querySelector('#replay').onclick = replay;
    s.querySelectorAll('.steps-list li').forEach(li => li.onclick = () => { replayRun++; showStep(+li.dataset.k); if (state.settings.speech_auto) say(lineSteps()[+li.dataset.k].say); });
    s.querySelector('#like').onclick = anotherLikeThis;
    if (!cur.lib) s.querySelector('#hide').onclick = async () => {
      const p = cur;
      await api(`puzzles/${p.id}/hide`, { hidden: true });
      data.total = Math.max(0, data.total - 1);
      queue = queue.filter(q => q.id !== p.id);
      toast('Puzzle removed.', 6000, { label: 'Undo', run: async () => { await api(`puzzles/${p.id}/hide`, { hidden: false }); toast('Puzzle restored.'); } });
      refreshBadge();
      next();
    };
  }
  el.querySelector('.head').hidden = true;   // the title is in the top bar while solving
  pageTopbar();
}

/** Top bar: Puzzles (or the theme, with a way back), the tools, this sitting's progress, Import. */
function pageTopbar() {
  const T = practice;
  const solving = !!cur && (phase === 'solve' || phase === 'line' || phase === 'play');
  const due = data ? data.due.length : 0;
  const pill = session && session.total && cur
    ? `<span class="sep"></span><span class="status-pill" data-tone="${session.streak >= 2 ? 'good' : 'go'}" title="Puzzles finished this sitting${session.streak >= 2 ? ', and right first time in a row' : ''}">${session.finished.size} of ${session.total}${session.streak >= 2 ? ` · ${ic('flame')}${session.streak}` : ''}</span>` : '';
  topbar({
    left: titlePill(T ? { back: T.back, icon: T.icon, title: esc(T.short), sub: 'practice' }
      : { back: '#puzzles', icon: ic('puzzle'), title: 'Puzzles', sub: data ? `${due} due` : '' }),
    mid: cur ? `<div class="pillgroup">
        <button class="icon-btn" id="tb-hint" title="Hint (H). The first one is free." aria-label="Hint" ${solving ? '' : 'disabled'}>${ic('hint')}</button>
        <button class="icon-btn" id="tb-give" title="Show the answer" aria-label="Show the answer" ${solving ? '' : 'disabled'}>${ic('eye')}</button>
        <button class="icon-btn" id="tb-skip" title="Skip for now" aria-label="Skip" ${solving ? '' : 'disabled'}>${ic('skip')}</button>
        ${pill}
      </div>` : '',
    right: T && T.path && LESSONS[T.path] ? `<div class="pillgroup"><button class="tb-btn" id="tb-lesson" title="The lesson for this step">${ic('book')}<span class="label">Lesson</span></button></div>` : '',
  });
  if (document.getElementById('tb-lesson')) document.getElementById('tb-lesson').onclick = () => { lessonAsked = true; show(el, ['path', T.path]); };
  const $ = id => document.getElementById(id);
  if ($('tb-hint')) {
    $('tb-hint').onclick = giveHint;
    $('tb-give').onclick = () => {
      if (wrong) tryAgain();
      if (phase === 'play') {   // an endgame: show your best move here
        if (!play.best) { toast('Still thinking — try again in a second.'); return; }
        play.hinted = true;
        board.arrows([{ from: play.best.slice(0, 2), to: play.best.slice(2, 4), kind: 'best' }]);
        return;
      }
      if (phase === 'line') {   // mid-line: show the next move of the idea
        const w = new Chess(line.chess.fen()).find(cur.best_pv[line.at]);
        if (w) board.arrows([{ from: w.from, to: w.to, kind: 'best' }]);
        return;
      }
      answer({ giveUp: true });
    };
    $('tb-skip').onclick = () => { queue.push(cur); next(); };
  }
}

function onMove(mv) {
  if (wrong) return false;   // your wrong try is on the board: Try again first
  if (phase === 'play') return playMove(mv);
  board.arrows([]); board.setMarks({});
  if (phase === 'line') return lineMove(mv);
  if (phase !== 'solve') return false;
  const c = new Chess(cur.fen), m = c.move(mv);
  if (!m) return false;
  board.set(c, { lastMove: m, movable: null });
  answer({ uci: m.uci, fenAfter: c.fen(), mated: c.isCheckmate() });
  return true;
}

async function answer({ uci, fenAfter, mated, giveUp }) {
  const id = epoch;
  tries++;
  let r;
  try {
  if (cur.lib) {
    // Library puzzles have "only move" solutions (any mate counts), so they're checked here.
    // Strategy positions: any listed move counts; for another move the server asks the engine (null).
    const correct = giveUp ? false : cur.strategy ? (cur.good.includes(uci) || !!mated ? true : null) : (uci === cur.best_uci || !!mated);
    r = await api(`library/${cur.libId}/answer`, { correct, step: conceptKey(cur), hinted: hintLevel >= 2, second_try: tries > 1,
      uci: giveUp ? null : uci, san: giveUp ? null : sanOf(cur.fen, uci),
      fen: cur.fen, fen_after: fenAfter, mated, prev_uci: cur.prev_uci });
    showXp(r);
    if (session && r.correct && tries === 1) session.xp = (session.xp || 0) + (r.xp || 0);
    if (r.added) cur.added = true;
    if (cur.strategy && r.correct && uci !== cur.best_uci) r.also_good = true;
    const key = conceptKey(cur);
    if (r.step_rating && tries === 1) {   // only first tries change your rating
      cur.ratingChange = { before: (ratings[key] || { rating: 700 }).rating, after: r.step_rating.rating };
      ratings[key] = r.step_rating;
    }
  } else if (giveUp) {
    r = await api(`puzzles/${cur.id}/answer`, { uci: '-', retry: tries > 1 || (!!practice && !practice.daily && !practice.path) || !!cur.extra });
  } else {
    r = await api(`puzzles/${cur.id}/answer`, { uci, fen_after: fenAfter, mated, retry: tries > 1 || (!!practice && !practice.daily && !practice.path) || !!cur.extra, tolerance: quiet(conceptKey(cur)) ? 9 : 4,
      // XP: 10 right first time, 5 with a hint or when practising, none for second tries.
      practice: (!!practice && !practice.daily && !practice.path) || !!cur.extra, second_try: tries > 1, hinted: hintLevel >= 2 });   // the first hint is only a question: it's free
    showXp(r);
    if (session && r.correct && tries === 1) session.xp = (session.xp || 0) + (r.xp || 0);
  }
  } catch (e) {
    // The coach couldn't be reached (or said no): put the position back so you can try again.
    tries--;
    if (id !== epoch) return;
    const c = new Chess(cur.fen);
    board.set(c, { lastMove: prevMove(cur), movable: c.turn });
    toast('Couldn’t check that move — the coach isn’t responding. Try again in a moment.');
    return;
  }
  if (id !== epoch) return;
  if (tries === 1 && r.puzzle) cur.due = r.puzzle.due;
  const c = new Chess(cur.fen);
  // This sitting's score: first tries only; a puzzle is finished once solved or shown.
  if (session) {
    // First tries only, and each puzzle once (a missed one comes back later in the sitting; that doesn't count again).
    session.seen = session.seen || new Set();
    if (tries === 1 && !session.seen.has(cur.id)) {
      session.seen.add(cur.id);
      if (r.correct) { session.right++; session.streak++; session.best = Math.max(session.best, session.streak); }
      else session.streak = 0;
      const k = quiet(conceptKey(cur)) ? 'quiet' : conceptKey(cur), kd = (session.kinds = session.kinds || {})[k] = session.kinds[k] || { n: 0, right: 0 };
      kd.n++; if (r.correct && !giveUp) kd.right++;
    }
    if (r.correct || giveUp) session.finished.add(cur.id);
  }
  flashBoard(r.correct ? 'good' : 'bad');
  if (r.correct) {
    const concept = conceptOf(cur);
    board.setMarks({});
    if (!r.also_good && uci === cur.best_uci && concept.steps > 1 && !mated) {
      // A forcing line: play the rest of it, the computer answering.
      const lc = new Chess(fenAfter);
      line = { chess: lc, at: 1, done: 1, need: concept.steps };
      phase = 'line';
      board.set(lc, { lastMove: { from: sqIndex(uci.slice(0, 2)), to: sqIndex(uci.slice(2, 4)) }, movable: null });
      renderSide('lineGood');
      lineReply();
      return;
    }
    phase = 'solved';
    board.setMarks({ [sqIndex(uci.slice(2, 4))]: 'good' });
    if (!r.also_good) showLine(); else board.set(new Chess(fenAfter), { lastMove: c.find(uci), movable: null });
    if (STRATEGY[conceptKey(cur)] && !cur.playout) {   // what your move changed: the squares the piece reaches now
      cur.after = strategyAfter(cur.fen, uci, conceptKey(cur));
      board.setMarks(cur.after.marks);
    }
    renderSide(r.also_good ? 'also' : 'ok');
  } else if (giveUp) {
    phase = 'shown';
    again(cur);   // once more before the session ends
    board.set(c, { lastMove: null, movable: null });
    board.arrows([{ from: cur.best_uci.slice(0, 2), to: cur.best_uci.slice(2, 4), kind: 'best' }]);
    renderSide();
  } else {
    if (tries === 1) again(cur);
    if (r.refutation) {
      // Keep your try on the board and say why it fails: their best answer, and what it does.
      const why = whyNot({ fen: cur.fen, uci, best: cur.lib ? r.best : cur.score_before, bestPv: cur.best_pv, after: r.refutation.after,
        replyPv: r.refutation.reply_pv, concept: conceptKey(cur) });
      wrong = { fen: fenAfter, uci, why, replyPv: r.refutation.reply_pv };
      showWrong();
    } else {
      board.flash([uci.slice(0, 2), uci.slice(2, 4)], 'bad');
      setTimeout(() => { if (id === epoch && phase === 'solve') board.set(new Chess(cur.fen), { lastMove: null, movable: c.turn }); }, 500);
    }
    renderSide('wrong');
  }
}

/** "This sitting: 8 of 10 right first time · best streak 5", once you've done some. */
function sittingScore() {
  if (!session || !session.finished.size) return '';
  return `<p class="note" style="min-height:0"><b>This sitting:</b> ${session.right} of ${session.finished.size} right first time${session.best >= 2 ? ` · best streak ${session.best}` : ''}.</p>`;
}

/** A quick green or red glow around the board. */
function flashBoard(kind) {
  const b = el.querySelector('.board');
  if (!b) return;
  b.classList.remove('flash-good', 'flash-bad');
  void b.offsetWidth;   // restart the animation
  b.classList.add('flash-' + kind);
}

/** Your wrong try on the board: the opponent's answer in red, the piece it goes after marked. */
function showWrong() {
  const after = new Chess(wrong.fen);
  board.set(after, { lastMove: { from: sqIndex(wrong.uci.slice(0, 2)), to: sqIndex(wrong.uci.slice(2, 4)) }, movable: null });
  const r = wrong.replyPv && wrong.replyPv[0];
  board.arrows(r ? [{ from: r.slice(0, 2), to: r.slice(2, 4), kind: 'bad' }] : []);
  board.setMarks(wrong.why.target !== null && wrong.why.target !== undefined ? { [wrong.why.target]: 'bad' } : {});
}

/** "Show what happens": play the opponent's punishing line after your try. */
async function playRefutation() {
  const id = epoch, c = new Chess(wrong.fen);
  board.arrows([]); board.setMarks({});
  for (const u of wrong.replyPv.slice(0, 4)) {
    await new Promise(r => setTimeout(r, 750));
    if (id !== epoch || !wrong) return;
    const m = c.move(u);
    if (!m) break;
    board.set(c, { lastMove: m, movable: null });
  }
}

/** Back to the position before your wrong try. */
function tryAgain() {
  const lineFen = wrong && wrong.lineFen;
  wrong = null;
  board.arrows([]); board.setMarks({});
  if (phase === 'play' && play) {   // take your move back
    play.chess = new Chess(play.history.pop() || cur.fen);
    play.moves = Math.max(0, play.moves - 1);
    board.set(play.chess, { lastMove: null, movable: play.chess.turn });
    analyseBest();
  } else if (phase === 'line' && line) board.set(line.chess, { lastMove: null, movable: line.chess.turn });
  else { const c = new Chess(cur.fen); board.set(c, { lastMove: prevMove(cur), movable: c.turn }); if (!hidden()) drawVisuals(); }
  applyHint();
  renderSide();
}

// ---------------------------------------------------------------- endgames you play out
//
// Basic checkmates and king-and-pawn endings aren't one move: you play until you
// win, the computer defending as well as it can. After each of your moves the
// engine checks the win is still there; if it slipped (or it's stalemate, or
// it's taking far too long), you see why and can take the move back.

const flipScore = sc => Object.fromEntries(Object.entries(sc).map(([k, v]) => [k, -v]));

function startPlay() {
  // How many moves you get: three times the shortest mate (at least 20), or 40 for a pawn ending.
  const limit = cur.mate ? Math.max(20, cur.mate * 3) : 40;
  play = { chess: new Chess(cur.fen), history: [], moves: 0, best: null, limit, failed: false, hinted: false, busy: false };
  phase = 'play';
  analyseBest();
}

/** Your best move in the current position (for hints and "show me"), and how many moves you get. */
async function analyseBest() {
  const id = epoch, fen = play.chess.fen();
  const r = await api('analyse', { fen, depth: 16, movetime: 700 }).catch(() => null);
  if (id !== epoch || !play || play.chess.fen() !== fen) return;
  const l = r && r.lines[0];
  play.best = l ? l.pv[0] : null;
}

function playMove(mv) {
  if (play.busy || wrong) return false;
  const before = play.chess.fen(), c = new Chess(before), m = c.move(mv);
  if (!m) return false;
  play.history.push(before);
  play.chess = c;
  play.moves++;
  hintLevel = 0;
  board.arrows([]); board.setMarks({});
  board.set(c, { lastMove: m, movable: null });
  if (c.isCheckmate()) { playDone(); return true; }
  if (c.isStalemate()) { playMiss(m, 'stalemate'); return true; }
  play.busy = true;
  checkPlay(m);
  return true;
}

async function checkPlay(m) {
  const id = epoch, fen = play.chess.fen(), key = conceptKey(cur);
  let r;
  try { r = await api('analyse', { fen, depth: 16, movetime: 700 }); } catch (e) {
    if (id !== epoch || !play) return;
    play.busy = false;
    play.chess = new Chess(play.history.pop()); play.moves--;
    board.set(play.chess, { lastMove: null, movable: play.chess.turn });
    toast('Couldn’t check that move — the coach isn’t responding. Try again in a moment.');
    return;
  }
  if (id !== epoch || !play) return;
  play.busy = false;
  const l = r.lines[0], mine = l ? flipScore(l.score) : { cp: 0 };
  const winning = mine.mate > 0 || (mine.cp !== undefined && mine.cp >= (key === 'kpawn' ? 400 : 700));
  if (!winning) return playMiss(m, 'slip', l);
  if (key === 'kpawn' && m.promotion) return playDone();
  if (play.moves >= play.limit) return playMiss(m, 'slow', l);
  setTimeout(() => {   // their reply
    if (id !== epoch || !play || phase !== 'play') return;
    const rm = play.chess.move(l.pv[0]);
    if (!rm) return;
    play.best = l.pv[1] || null;
    if (!play.best) analyseBest();
    board.set(play.chess, { lastMove: rm, movable: play.chess.turn });
    renderSide('playGood');
  }, 450);
}

/** The win slipped: say why, and offer to take the move back. */
function playMiss(m, how, l) {
  const key = conceptKey(cur), c = new Chess(play.history[play.history.length - 1]);
  const san = c.san(c.find(m.uci) || m) || m.uci;
  const reply = l && l.pv[0] ? play.chess.clone().find(l.pv[0]) : null;
  const lost = reply && reply.captured ? NAME[reply.captured.toLowerCase()] : '';
  const why = how === 'stalemate'
    ? { headline: `Stalemate! After ${san} it’s a draw.`, reasons: ['Their king isn’t in check, but it has no legal move, so the game is drawn. Always leave the king a square until you can deliver mate.'], say: 'Stalemate. That’s a draw. Leave the king a square.' }
    : how === 'slow'
    ? { headline: 'That’s taking too long.', reasons: [`You’ve used ${play.moves} moves. ${key === 'kpawn' ? 'Push on: king in front, then the pawn.' : 'Shrink the king’s box every move, and bring your own king closer.'}`], say: 'That’s taking too long. Box the king in faster.' }
    : lost
    ? { headline: `Careful! After ${san} they can take your ${lost}.`, reasons: [`Without your ${lost} there’s no win left. Keep it protected, or out of reach of their king.`], say: `That lets them take your ${lost}.` }
    : key === 'kpawn'
    ? { headline: `${san} lets the win slip: it’s a draw now.`, reasons: ['Their king can get in front of your pawn, or you lose the standoff between the kings. Keep your king ahead of the pawn, and make their king step aside first.'], say: 'That lets the win slip. Keep your king in front.' }
    : { headline: `${san} throws the win away.`, reasons: ['Keep shrinking the box the king is in, and don’t leave your piece where it can be taken.'], say: 'That throws the win away.' };
  wrong = { fen: play.chess.fen(), uci: m.uci, why: { ...why, target: null }, replyPv: l ? l.pv : [] };
  if (!play.failed) { play.failed = true; playReport(false, false); }
  showWrong();
  renderSide('wrong');
}

async function playDone() {
  phase = 'solved';
  flashBoard('good');
  await playReport(true, play.failed);
}

/**
 * Tell the server how it went. Only the first result counts toward your rating,
 * level and XP (second: you already slipped once and took the move back).
 */
async function playReport(ok, second) {
  const id = epoch, key = conceptKey(cur);
  tries = second ? 2 : 1;
  try {
    const r = await api(`library/${cur.libId}/answer`, { correct: ok, step: key, hinted: play.hinted, second_try: second, fen: cur.fen });
    if (id !== epoch) return;
    showXp(r);
    if (!second) {
      if (session) {
        if (ok) { session.right++; session.streak++; session.best = Math.max(session.best, session.streak); session.xp = (session.xp || 0) + (r.xp || 0); }
        else session.streak = 0;
      }
      if (r.step_rating) { cur.ratingChange = { before: (ratings[key] || { rating: 700 }).rating, after: r.step_rating.rating }; ratings[key] = r.step_rating; }
    }
    if (!ok) again(cur);
  } catch (e) { /* the result isn't essential to playing on */ }
  if (id === epoch && phase === 'solved') { if (session) session.finished.add(cur.id); renderSide('ok'); }
}

/** The computer's answer in a forcing line, then your turn. */
function lineReply() {
  const id = epoch, u = cur.best_pv[line.at];
  if (!u) return lineSolved();
  setTimeout(() => {
    if (id !== epoch || phase !== 'line') return;
    const m = line.chess.move(u);
    if (!m) return lineSolved();
    line.at++;
    hintLevel = 0;
    board.setMarks({});
    board.set(line.chess, { lastMove: m, movable: line.chess.turn });
    if (!cur.best_pv[line.at]) return lineSolved();
    renderSide('lineGood');
  }, 550);
}

/** Your move in a forcing line: the engine's move, or any checkmate. */
function lineMove(mv) {
  const want = cur.best_pv[line.at];
  const test = new Chess(line.chess.fen()), m = test.move(mv);
  if (!m) return false;
  if (m.uci === want || test.isCheckmate()) {
    line.chess.move(m.uci);
    line.at++;
    line.done++;
    board.arrows([]);
    board.set(line.chess, { lastMove: m, movable: null });
    if (line.done >= line.need || line.chess.isCheckmate()) { lineSolved(); return true; }
    renderSide('lineGood');
    lineReply();
    return true;
  }
  // Not the line: say why (ask the engine about both positions), then let you try again.
  line.misses = (line.misses || 0) + 1;
  explainLineMiss(m.uci, test.fen());
  return false;
}

async function explainLineMiss(uci, fenAfter) {
  const id = epoch, fen = line.chess.fen();
  const [b, a] = await Promise.all([api('analyse', { fen, depth: 12, movetime: 500 }), api('analyse', { fen: fenAfter, depth: 12, movetime: 500 })]);
  if (id !== epoch || phase !== 'line') return;
  const best = b.lines[0], ans = a.lines[0];
  if (!best || !ans) { renderSide('lineWrong'); return; }
  const flipScore = sc => Object.fromEntries(Object.entries(sc).map(([k, v]) => [k, -v]));
  const why = whyNot({ fen, uci, best: best.score, bestPv: best.pv, after: flipScore(ans.score), replyPv: ans.pv, concept: conceptKey(cur) });
  wrong = { fen: fenAfter, uci, why, replyPv: ans.pv, lineFen: fen };
  showWrong();
  renderSide('lineWrong');
}

function lineSolved() {
  phase = 'solved';
  flashBoard('good');
  board.set(line.chess, { lastMove: line.chess.history.length ? line.chess.history[line.chess.history.length - 1].move : null, movable: null });
  renderSide('ok');
}

/** "Another one like this": the next puzzle with the same idea (due or not). */
async function anotherLikeThis() {
  const key = conceptKey(cur), id = epoch;
  let k = queue.findIndex(p => p.id !== cur.id && conceptKey(p) === key);
  if (k >= 0) { queue.unshift(queue.splice(k, 1)[0]); }
  else {
    const all = (await api('mistakes')).mistakes;
    if (id !== epoch) return;
    const seen = new Set([cur.id, ...queue.map(p => p.id), ...(session ? session.finished : [])]);
    let more = all.find(p => !seen.has(p.id) && conceptKey(p) === key);
    if (!more) {
      // None of yours left: one from the Lichess collection.
      const lib = await api(`library/pick?concept=${key}&n=${key === 'save' || key === 'threat' ? 30 : 6}`);
      if (id !== epoch) return;
      more = lib.puzzles.map(libPuzzle).find(p => !seen.has(p.id) && conceptKey(p) === key);
    }
    if (!more) { toast(`No more “${CONCEPTS[key].name}” puzzles yet — they come from your games.`); return; }
    more.extra = true;   // not due: practising it doesn't change its schedule
    queue.unshift(more);
  }
  refreshBadge();
  next();
}

function showLine() {
  const { chess, moves } = playLine(cur.fen, cur.best_pv.slice(0, 1));
  board.set(chess, { lastMove: moves[0], movable: null });
}

/** The best line as readable steps: each move with a plain note. Click one to see it on the board. */
function lineSteps() {
  return walk(cur.fen, (cur.best_pv || []).slice(0, 6), new Chess(cur.fen).turn, 8, true);
}

function stepsHTML() {
  const steps = lineSteps();
  if (!steps.length) return '';
  return `<ol class="steps-list no-say" title="Click a move to see it on the board">${steps.map((st, k) =>
    `<li data-k="${k}" class="${st.mine ? 'mine' : 'theirs'}"><b>${esc(st.label)}</b><span>${sqText(st.note)}</span></li>`).join('')}</ol>`;
}

/** Show the position after step k of the line (and mark it in the list). */
function showStep(k) {
  const steps = lineSteps(), st = steps[k];
  if (!st) return;
  board.arrows([]); board.setMarks({});
  board.set(new Chess(st.fen), { lastMove: st.move, movable: null });
  el.querySelectorAll('.steps-list li').forEach(li => li.classList.toggle('cur', +li.dataset.k === k));
}

/** Play through the line, the coach saying each move as it happens. */
let replayRun = 0;
async function replay() {
  const id = epoch, run = ++replayRun, live = () => id === epoch && run === replayRun;
  const start = new Chess(cur.fen);
  board.arrows([]);
  board.setMarks({});
  board.set(start, { lastMove: null, movable: null });
  el.querySelectorAll('.steps-list li').forEach(li => li.classList.remove('cur'));
  const steps = lineSteps(), voice = state.settings.speech_auto;
  const last = voice ? steps.storyEnd : steps.length - 1;
  for (let k = 0; k <= last; k++) {
    await new Promise(r => setTimeout(r, voice ? 450 : 900));
    if (!live()) return;
    showStep(k);
    if (!voice) continue;
    if (steps[k + 1]) prefetch(steps[k + 1].say);
    await narrate(steps[k].say);
    if (!live()) return;
  }
}

// ---------------------------------------------------------------- nothing due: progress + import

/**
 * The Puzzles home page: what's due (Solve them), your collection, the
 * Chess.com import, and the lessons. Solving opens with a Back arrow to here.
 */
async function hub() {
  const id = epoch;
  const [p, mk, lib] = await Promise.all([api('puzzles'), api('mistakes'), api('library/progress')]);
  if (id !== epoch) return;
  data = p;
  topbar({ left: titlePill({ icon: ic('coach'), title: 'Learn' }), mid: learnSwitch('puzzles') });
  el.innerHTML = `<div class="page" id="hub">
    <div class="page-title"><span class="title-tile">${ic('puzzle')}</span><h1 title="Every mistake you make becomes a puzzle. Solve it right and it comes back later (1, 3, 7, 14 days…); miss it and it comes back tomorrow.">Puzzles</h1></div>
    ${pathBannerHTML(mk.mistakes, lib, p.due.length)}
    ${modesHTML(mk.mistakes, lib)}
    ${pathHeadHTML(mk.mistakes, lib)}
    <div id="path-area"></div>
  </div>`;
  hubData = { mk: mk.mistakes, lib };
  renderPath();
  // A locked stop (or an idea with no puzzles yet) says why instead of opening.
  el.querySelector('#path-area').onclick = e => {
    const a = e.target.closest('[data-why]');
    if (a) { e.preventDefault(); toast(a.dataset.why); }
  };
}

/** Practice like a real game: Mixed (no labels) and Is it safe? (check a move before playing it). */
function modesHTML(mk, lib) {
  const open = pathState(mk, lib).filter(st => !st.locked && st.total && TACTICS_STEPS.includes(st.key)).length;
  const mixed = open >= 2
    ? rowCard({ href: '#puzzles/mixed', icon: 'shuffle', title: 'Mixed puzzles', sub: 'No step names, no clues: like a real game' })
    : rowCard({ href: '#puzzles', icon: 'shuffle', title: 'Mixed puzzles', sub: 'Opens when two Tactics steps are open', cls: 'locked',
        right: `<span class="pill">${ic('lock')}</span>`, tip: 'Reach level 1 in Free piece to open it' });
  return `<div class="practice-modes">${mixed}
    ${rowCard({ href: '#puzzles/check', icon: 'shield', title: 'Is it safe?', sub: 'Check a move before you play it' })}</div>`;
}

/** The path on the Puzzles page, as wide as the page allows (it refits when the window changes). */
let hubData = null;
function renderPath() {
  const box = el.querySelector('#path-area');
  if (!box || !hubData) return;
  box.innerHTML = pathHTML(hubData.mk, hubData.lib, { width: Math.max(440, Math.min(900, box.clientWidth)) });
}
let resizeTimer;
window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => { if (el && el.querySelector('#path-area')) renderPath(); }, 150); });

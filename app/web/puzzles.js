// Puzzles made from your own mistakes, brought back on a spaced schedule.
import { Chess, parsePGN, sqIndex } from './chess.js';
import { Board, miniBoard } from './board.js';
import { api, state, saveSettings, esc, sqText, toast, inTime, refreshBadge, topbar, titlePill, showXp } from './app.js';
import { explain, lineText, playLine, hintText, THEMES, themeOf, themeCounts, puzzleJudgment, puzzleConcept, lastMoveNote, CONCEPTS, conceptKey as ownKey, themeKey, whyNot, walk, puzzleVisuals, libraryConcept, defendKind } from './coach.js';
import { ic } from './icons.js';
import * as catalog from './catalog.js';
import { lessonCards, pathHTML, pathProgressHTML, pathState, stepHTML, PATH, LEVELS } from './lessons.js';
import { ALL_LINES } from './openings-data.js';

let el, board, data, queue = [], cur = null, phase = 'solve', tries = 0, epoch = 0, pollTimer = null;
let wrong = null;      // your last wrong try: {fen (after it), uci, why, replyPv, lineFen?}
let hintLevel = 0;      // 0 none, 1 the concept's hint, 2 which piece
let line = null;       // playing out a forcing line: {chess, at (index in best_pv), done, need}
let session = null;   // this sitting: {total, finished: Set of ids, right, streak, best}
let ratings = {};     // your puzzle rating per path step: {step: {rating, tries, week_ago}} (library puzzles)
let practice = null;   // practising one kind: {name, short, tip, back, icon, match(p)} (#puzzles/theme/… or #puzzles/concept/…)

export async function show(root, args = []) {
  el = root;
  epoch++;
  if (args[0] === 'all') { practice = null; cur = null; return catalog.show(root, args[1]); }   // the catalog (#puzzles/all[/concept])
  if (!args[0] || args[0] === 'lessons') { practice = null; cur = null; return hub(); }              // the Puzzles home page (#puzzles)
  if (args[0] === 'lesson' && CONCEPTS[args[1]]) { practice = null; cur = null; return stepPage(args[1]); }   // a step of the path
  practice = args[0] === 'theme' && THEMES[args[1]]
    ? { ...THEMES[args[1]], back: '#puzzles', icon: ic('target'), match: p => themeKey(p) === args[1] }
    : args[0] === 'path' && CONCEPTS[args[1]]   // a step of the path: up to 5 puzzles that count toward its levels
    ? { name: CONCEPTS[args[1]].name, short: CONCEPTS[args[1]].name, tip: CONCEPTS[args[1]].lesson, path: args[1], back: '#puzzles', icon: ic('coach'), match: p => conceptKey(p) === args[1] }
    : args[0] === 'daily'            // Daily practice: due puzzles + your weakest concept, then a summary
    ? { name: 'Daily practice', short: 'Daily practice', tip: '', daily: true, back: '#home', icon: ic('target'), match: () => true }
    : args[0] === 'one' && args[1]   // one puzzle from the catalog
    ? { name: 'Puzzle', short: 'Puzzle', tip: '', single: true, back: args[2] === 'path' ? '#puzzles' : '#puzzles/all', icon: ic('puzzle'), match: p => p.id === +args[1] }
    : args[0] === 'lib' && args[1]   // one Lichess puzzle, picked from a step's popover
    ? { name: 'Puzzle', short: 'Lichess puzzle', tip: '', single: true, libOne: args[1], back: '#puzzles', icon: ic('puzzle'), match: () => false }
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
  await load();
}

export function leave() { epoch++; clearInterval(pollTimer); window.removeEventListener('keydown', keys); }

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
  } else if (k === 'h' && (phase === 'solve' || phase === 'line')) { e.preventDefault(); giveHint(); }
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
    const due = p.due.slice().sort((a, b) => (conceptKey(a) === 'plan') - (conceptKey(b) === 'plan')).slice(0, 6);
    const dueIds = new Set(due.map(x => x.id));
    const counts = {};
    for (const x of all.mistakes) if (conceptKey(x) !== 'plan' && x.box < 4) counts[conceptKey(x)] = (counts[conceptKey(x)] || 0) + 1;
    const weakest = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
    const extra = weakest ? all.mistakes.filter(x => conceptKey(x) === weakest[0] && !dueIds.has(x.id) && x.box < 4).slice(0, due.length ? 2 : 8) : [];
    extra.forEach(x => { x.extra = true; });
    data = { due: [...due, ...extra], total: due.length + extra.length, boxes: {}, mastered: 0, weakest: weakest && weakest[0], next_due: p.next_due };
  } else if (practice && practice.libOne) {
    const r = await api(`library/one?id=${encodeURIComponent(practice.libOne)}`);
    data = { due: [libPuzzle(r.puzzle)], total: 1, boxes: {}, mastered: 0 };
    ratings = (await api('library/progress').catch(() => ({}))).ratings || ratings;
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
  // Real tactics first; "find a good plan" puzzles (no one right answer) at the end.
  queue = data.due.slice().sort((a, b) => (conceptKey(a) === 'plan') - (conceptKey(b) === 'plan'));
  session = { total: new Set(queue.map(p => p.id)).size, finished: new Set(), right: 0, streak: 0, best: 0 };
  next();
}

function next() {
  cur = queue.shift() || null;
  tries = 0;
  phase = 'solve';
  if (!cur && practice && practice.daily) { dailyDone(); return; }
  if (!cur && practice && practice.path) { pathDone(); return; }
  if (!cur && practice) {
    el.querySelector('#body').innerHTML = `<div class="card" style="max-width:560px"><h2>Done</h2>
      ${sittingScore()}<p>${practice.single ? 'That’s the one.' : `You’ve been through all ${data.total} of these. The idea to keep in mind: ${esc(practice.tip)}`}</p>
      <div class="row"><a class="btn primary" href="${practice.single ? practice.back : '#puzzles'}">${ic('puzzle')}${practice.single ? (practice.back === '#puzzles' ? 'Back to the path' : 'Back to all puzzles') : 'Puzzles'}</a><a class="btn" href="#play">${ic('pawn')}Play a game</a></div></div>`;
    pageTopbar();
    return;
  }
  if (!cur) {
    el.querySelector('#body').innerHTML = `<div class="card" style="max-width:560px"><h2>All caught up</h2>
      ${sittingScore()}<p>${data.next_due ? 'The next puzzle comes back ' + inTime(data.next_due) + '.' : 'Nothing else is due.'}</p>
      <div class="row"><a class="btn primary" href="#puzzles">${ic('prev')}Back to Puzzles</a><a class="btn" href="#play">${ic('pawn')}Play a game</a></div></div>`;
    pageTopbar();
    return;
  }
  layout();
  hintLevel = 0;
  line = null;
  wrong = null;
  const c = new Chess(cur.fen);
  board.setOrientation(c.turn);
  board.arrows([]);
  board.setMarks({});
  board.set(c, { lastMove: prevMove(cur), movable: c.turn });
  drawVisuals();
  renderSide();
}

/** The puzzle's picture: attackers/defenders or the last move's threat (see puzzleVisuals). */
function drawVisuals() {
  cur.visuals = cur.visuals || puzzleVisuals(cur.fen, cur.prev_uci, conceptOf(cur));
  board.arrows(cur.visuals.arrows);
  board.setMarks(cur.visuals.marks);
}

/** The puzzle's idea (computed once per puzzle). */
const conceptOf = p => p.concept || (p.concept = p.lib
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
  const c = new Chess(row.fen), prev = row.moves[0];
  c.move(prev);
  return { lib: true, id: 'L' + row.id, libId: row.id, fen: c.fen(), prev_uci: prev, best_uci: row.moves[1], best_pv: row.moves.slice(1),
    reply_pv: [], played_uci: null, played_san: null, kind: null, source: 'lichess', rating: row.rating, libConcept: row.concept, due: Infinity, box: 0 };
}

/** A step of the path: its lesson, your level and Practise (#puzzles/lesson/<key>). */
async function stepPage(key) {
  const id = epoch, mk = (await api('mistakes')).mistakes;
  if (id !== epoch) return;
  topbar({ left: titlePill({ back: '#puzzles', icon: ic('coach'), title: esc(CONCEPTS[key].name), sub: `step ${PATH.indexOf(key) + 1} of ${PATH.length}` }) });
  const lib = await api('library/progress');
  ratings = lib.ratings || {};
  el.innerHTML = `<div class="page">${stepHTML(key, mk, lib)}</div>`;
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
        <span>${x.done_today ? '🔥' : `${x.today}<small>/${x.goal}</small>`}</span></div>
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

/** Hints: first the concept's hint, then the piece to move. */
function giveHint() {
  if (phase !== 'solve' && phase !== 'line') return;
  if (wrong) tryAgain();
  hintLevel = Math.min(2, hintLevel + 1);
  if (hintLevel >= 2) {
    const u = phase === 'line' ? cur.best_pv[line.at] : cur.best_uci;
    board.setMarks({ [sqIndex(u.slice(0, 2))]: 'hint' });
  }
  renderSide();
}

function layout() {
  const body = el.querySelector('#body');
  if (body.querySelector('#board')) return;
  body.innerHTML = `<div class="arena"><div><div id="board"></div></div><div class="panel" id="side"></div></div>`;
  board = new Board(body.querySelector('#board'), { onMove });
}

const SOURCE = { coach: 'a game against the coach', chesscom: 'one of your Chess.com games', lichess: 'a Lichess puzzle' };

/**
 * How hard a library puzzle is for you: its Lichess rating, and a word comparing
 * it with your rating for this step (warm-up, your level, stretch).
 */
function difficultyChip(p) {
  const mine = (ratings[conceptKey(p)] || { rating: 700 }).rating, d = p.rating - mine;
  const [cls, word, tip] = d < -100 ? ['easy', 'Warm-up', 'easier than your rating']
    : d <= 100 ? ['level', 'Your level', 'close to your rating'] : ['hard', 'Stretch', 'harder than your rating'];
  return `<span class="diff-chip ${cls}" title="Rated ${p.rating} by Lichess players: ${tip} for this step (${mine})."><i></i>${word} · ${p.rating}</span>`;
}

/** After a first try at a library puzzle: your new rating for the step and how it moved. */
function ratingChangeHTML(rc, name) {
  const d = rc.after - rc.before;
  return `<p class="rating-change ${d > 0 ? 'up' : d < 0 ? 'down' : ''}">Your ${esc(name.toLowerCase())} rating: <b>${rc.after}</b>
    <span>${d > 0 ? '▲ ' + d : d < 0 ? '▼ ' + -d : 'no change'}</span></p>`;
}

function renderSide(result) {
  const c = new Chess(cur.fen), side = c.turn === 'w' ? 'White' : 'Black';
  const left = queue.length;
  const s = el.querySelector('#side');
  const concept = conceptOf(cur);
  const chip = `<span class="concept-chip">${concept.icon} ${esc(concept.name)}</span>`;
  const diff = cur.lib ? difficultyChip(cur) : '';
  const origin = cur.lib ? `From the Lichess puzzle collection.` : `In ${SOURCE[cur.source] || 'a game'} you played <b>${esc(cur.played_san || cur.played_uci)}</b> here${cur.move_number ? ' (move ' + cur.move_number + ')' : ''} — a ${esc(cur.kind)}.`;
  let body;
  if (phase === 'solve' || phase === 'line') {
    const last = phase === 'solve' ? lastMoveNote(cur.fen, cur.prev_uci) : '';
    const togo = phase === 'line' ? line.need - line.done : concept.steps;
    body = `<div class="card coachcard concept">
        <div class="title">${chip}${diff}<span class="muted small" style="font-style:normal;font-family:var(--sans)">${side} to move</span></div>
        ${phase === 'line'
          ? `<p class="prompt"><b>${result === 'lineWrong' ? 'Not that one.' : 'Good! Keep going.'}</b> ${togo} more move${togo > 1 ? 's' : ''} to finish the idea.</p>`
          : `<p class="prompt">${sqText(concept.prompt)}</p>
             ${last ? `<p class="lastmove">↳ ${sqText(last)}</p>` : ''}
             ${cur.visuals && cur.visuals.legend ? `<p class="legend"><i class="lg-red"></i>${esc(cur.visuals.legend)}</p>` : ''}
             ${concept.steps > 1 ? `<p class="small muted">This one takes ${concept.steps} moves — play them all.</p>` : ''}
             ${result === 'wrong' && !wrong ? `<p style="color:var(--q-blunder)"><b>Not quite.</b> Try again${tries > 1 ? ' — or take a hint' : ''}.</p>` : ''}`}
        ${wrong ? `<div class="why-not">
            <p class="why-head">${ic('flag')}${esc(wrong.why.headline)}</p>
            <ul class="reasons open">${wrong.why.reasons.map(r => `<li>${sqText(r)}</li>`).join('')}</ul>
            <div class="row"><button class="primary" id="try-again">${ic('undo')}Try again<kbd>Space</kbd></button>
              <button id="show-what">${ic('play')}Show what happens<kbd>S</kbd></button></div>
          </div>` : ''}
        ${hintLevel >= 1 ? `<div class="note" style="min-height:0;margin-top:8px">💡 ${esc(concept.hint)}</div>` : ''}
        ${hintLevel >= 2 ? `<div class="note" style="min-height:0;margin-top:6px">💡 ${esc(hintText(phase === 'line' ? line.chess.fen() : cur.fen, phase === 'line' ? cur.best_pv[line.at] : cur.best_uci))}</div>` : ''}
        ${phase === 'solve' ? `<p class="small muted origin">${origin}</p>` : ''}
      </div>`;
  } else {
    const ex = cur.lib ? null : explain(cur.fen, cur.played_uci, puzzleJudgment(cur));
    const good = phase === 'solved';
    body = `<div class="card coachcard ${good ? 'best' : 'blunder'}">
        <div class="title">${good ? (result === 'also' ? 'Correct — that works too!' : 'Correct!') : 'The answer'} ${chip}${diff}</div>
        ${cur.lib && cur.ratingChange ? ratingChangeHTML(cur.ratingChange, concept.name) : ''}
        <h3 class="idea-h">The idea</h3>
        <p class="idea">${sqText(concept.idea)}</p>
        ${stepsHTML()}
        ${ex ? `<p class="small"><b>Why ${esc(cur.played_san || 'your move')} failed:</b> ${sqText(ex.reasons[0] || ex.text)}</p>` : ''}
        <p class="muted small">${cur.lib ? (cur.added ? 'Added to your puzzles — it comes back tomorrow.' : `Lichess puzzle · rated ${cur.rating}.`) : ((practice && !practice.daily) || cur.extra ? '' : good && tries === 1 ? 'Comes back ' + inTime(cur.due) + '.' : 'Comes back tomorrow.')}</p>
      </div>
      <div class="row"><button class="primary" id="next">${left ? 'Next puzzle' + ic('next', true) : ic('check') + 'Finish'}<kbd>Space</kbd></button>
        <button class="tonal" id="like">${ic('repeat')}Another puzzle like this</button>
        <button id="replay">${ic('play')}Play through the line</button>
        ${cur.lib ? '' : `<button class="ghost" id="hide" title="Never show this puzzle again">${ic('flag')}Not useful</button>`}</div>`;
  }
  s.innerHTML = body + `<div class="muted small">${practice && practice.single ? '' : practice && (practice.daily || practice.path) ? `${left} to go` : practice ? `${left} more of this kind` : `${left} more due today · ${data.total} puzzles in all`}</div>`;
  if (wrong) {
    s.querySelector('#try-again').onclick = tryAgain;
    s.querySelector('#show-what').onclick = playRefutation;
  }
  if (phase === 'solved' || phase === 'shown') {
    s.querySelector('#next').onclick = () => { refreshBadge(); next(); };
    s.querySelector('#replay').onclick = replay;
    s.querySelectorAll('.steps-list li').forEach(li => li.onclick = () => showStep(+li.dataset.k));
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
  const solving = !!cur && (phase === 'solve' || phase === 'line');
  const due = data ? data.due.length : 0;
  const pill = session && session.total && cur
    ? `<span class="sep"></span><span class="status-pill" data-tone="${session.streak >= 2 ? 'good' : 'go'}" title="Puzzles finished this sitting${session.streak >= 2 ? ', and right first time in a row' : ''}">${session.finished.size} of ${session.total}${session.streak >= 2 ? ` · 🔥 ${session.streak}` : ''}</span>` : '';
  topbar({
    left: titlePill(T ? { back: T.back, icon: T.icon, title: esc(T.short), sub: 'practice' }
      : { back: '#puzzles', icon: ic('puzzle'), title: 'Puzzles', sub: data ? `${due} due` : '' }),
    mid: cur ? `<div class="pillgroup">
        <button class="icon-btn" id="tb-hint" title="Hint (H)" aria-label="Hint" ${solving ? '' : 'disabled'}>${ic('hint')}</button>
        <button class="icon-btn" id="tb-give" title="Show the answer" aria-label="Show the answer" ${solving ? '' : 'disabled'}>${ic('eye')}</button>
        <button class="icon-btn" id="tb-skip" title="Skip for now" aria-label="Skip" ${solving ? '' : 'disabled'}>${ic('skip')}</button>
        ${pill}
      </div>` : '',
    right: '',
  });
  const $ = id => document.getElementById(id);
  if ($('tb-hint')) {
    $('tb-hint').onclick = giveHint;
    $('tb-give').onclick = () => {
      if (wrong) tryAgain();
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
    const correct = !giveUp && (uci === cur.best_uci || !!mated);
    r = await api(`library/${cur.libId}/answer`, { correct, step: conceptKey(cur), hinted: hintLevel > 0, second_try: tries > 1,
      uci: giveUp ? null : uci, san: giveUp ? null : sanOf(cur.fen, uci),
      fen: cur.fen, fen_after: fenAfter, mated, prev_uci: cur.prev_uci });
    showXp(r);
    if (session && r.correct && tries === 1) session.xp = (session.xp || 0) + (r.xp || 0);
    if (r.added) cur.added = true;
    const key = conceptKey(cur);
    if (r.step_rating && tries === 1) {   // only first tries change your rating
      cur.ratingChange = { before: (ratings[key] || { rating: 700 }).rating, after: r.step_rating.rating };
      ratings[key] = r.step_rating;
    }
  } else if (giveUp) {
    r = await api(`puzzles/${cur.id}/answer`, { uci: '-', retry: tries > 1 || (!!practice && !practice.daily && !practice.path) || !!cur.extra });
  } else {
    r = await api(`puzzles/${cur.id}/answer`, { uci, fen_after: fenAfter, mated, retry: tries > 1 || (!!practice && !practice.daily && !practice.path) || !!cur.extra, tolerance: conceptKey(cur) === 'plan' ? 9 : 4,
      // XP: 10 right first time, 5 with a hint or when practising, none for second tries.
      practice: (!!practice && !practice.daily && !practice.path) || !!cur.extra, second_try: tries > 1, hinted: hintLevel > 0 });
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
    if (tries === 1) {
      if (r.correct) { session.right++; session.streak++; session.best = Math.max(session.best, session.streak); }
      else session.streak = 0;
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
  if (phase === 'line' && line) board.set(line.chess, { lastMove: null, movable: line.chess.turn });
  else { const c = new Chess(cur.fen); board.set(c, { lastMove: prevMove(cur), movable: c.turn }); drawVisuals(); }
  renderSide();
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
  return walk(cur.fen, (cur.best_pv || []).slice(0, 6), new Chess(cur.fen).turn);
}

function stepsHTML() {
  const steps = lineSteps();
  if (!steps.length) return '';
  return `<ol class="steps-list" title="Click a move to see it on the board">${steps.map((st, k) =>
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

async function replay() {
  const id = epoch;
  const start = new Chess(cur.fen);
  board.arrows([]);
  board.setMarks({});
  board.set(start, { lastMove: null, movable: null });
  el.querySelectorAll('.steps-list li').forEach(li => li.classList.remove('cur'));
  const steps = lineSteps();
  for (let k = 0; k < steps.length; k++) {
    await new Promise(r => setTimeout(r, 900));
    if (id !== epoch) return;
    showStep(k);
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
  topbar({ left: titlePill({ icon: ic('puzzle'), title: 'Puzzles', sub: `${p.due.length} due` }) });
  const b = p.boxes || {};
  const learning = (b[0] || 0) + (b[1] || 0) + (b[2] || 0) + (b[3] || 0);
  el.innerHTML = `<div class="page" id="hub">
    <div class="head"><div class="grow"><h1>Puzzles</h1>
      <p>Every mistake you make becomes a puzzle. Solve it right and it comes back later (1, 3, 7, 14 days…); miss it and it comes back tomorrow.</p></div></div>
    <div class="grid three hub-top">
      <div class="card">
        <h3>Due today</h3>
        <div class="stat">${p.due.length}</div>
        <p class="muted">${p.due.length ? 'puzzles waiting for you' : p.total ? (p.next_due ? 'all caught up — next ' + inTime(p.next_due) : 'all caught up') : 'none yet: play a game or import yours'}</p>
        ${p.due.length ? `<a class="btn primary" href="#puzzles/solve">${ic('puzzle')}Solve them</a>` : `<a class="btn" href="#play">${ic('pawn')}Play a game</a>`}
      </div>
      <div class="card">
        <h3>Your puzzles</h3>
        <div class="stat">${p.total}</div>
        <p class="muted">${learning} still learning · ${p.mastered} mastered</p>
        <a class="btn" href="#puzzles/all">${ic('puzzle')}Browse all</a>
      </div>
      <div class="card" id="import"></div>
    </div>
    <h2 class="hub-h">Your path</h2>
    <p class="muted" style="margin:-4px 0 14px">Learn one idea at a time. Each step has 5 levels — earn them by solving its puzzles right first time. The next step opens at level 1.</p>
    ${pathProgressHTML(mk.mistakes, lib)}
    <div id="path-area"></div>
  </div>`;
  hubData = { mk: mk.mistakes, lib };
  openKey = null;
  renderPath();
  el.querySelector('#path-area').onclick = e => {
    const a = e.target.closest('.path-step[data-key]');
    if (!a) return;
    e.preventDefault();
    openKey = openKey === a.dataset.key ? null : a.dataset.key;
    renderPath(true);
  };
  renderImport();
}

/**
 * The path on the Puzzles page, as wide as the page allows. Clicking a step opens
 * its panel right on the road (the steps after it move down): where you are on
 * it, Practise, and a few of its puzzles to pick from. A locked step shows what
 * it teaches instead. Clicking the step again folds it away.
 */
let hubData = null, openKey = null;
const picksCache = {};   // step → puzzles to pick from (fetched once per visit)

function renderPath(scroll = false) {
  const box = el.querySelector('#path-area');
  if (!box || !hubData) return;
  const width = Math.max(440, Math.min(900, box.clientWidth));
  const wide = width >= 700;
  const st = openKey && pathState(hubData.mk, hubData.lib).find(s => s.key === openKey);
  const panelH = !st ? 0 : st.locked || !st.total ? (wide ? 210 : 330) : (wide ? 240 : 470);
  box.innerHTML = pathHTML(hubData.mk, hubData.lib, { width, open: openKey, panel: st ? stepPanelHTML(st, wide) : '', panelH });
  if (!st) return;
  if (scroll) {
    const r = box.querySelector('.step-panel').getBoundingClientRect(), view = el.getBoundingClientRect();
    if (r.bottom > view.bottom - 16) el.scrollBy({ top: r.bottom - view.bottom + 24, behavior: 'smooth' });
  }
  if (!st.locked && st.total) fillPicks(st.key);
}
let resizeTimer;
window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => { if (el && el.querySelector('#path-area')) renderPath(); }, 150); });

function stepPanelHTML(st, wide) {
  const c = CONCEPTS[st.key], idx = PATH.indexOf(st.key);
  const pips = `<span class="pips big">${[1, 2, 3, 4, 5].map(n => `<i class="${n <= st.level ? 'on' : ''}"></i>`).join('')}</span>`;
  const idea = c.lesson.split(/(?<=[.!?])\s/)[0];
  const head = `<div class="pop-head"><span class="tb-tile">${c.icon}</span>
      <div class="grow"><span class="muted small">Step ${idx + 1} of ${PATH.length}</span><h3>${esc(c.name)}</h3></div></div>`;
  if (st.locked || !st.total) {
    const ex = new Chess(c.example.fen), mv = c.example.move;
    return `<div class="panel-cols ${wide ? '' : 'stack'}">
      <div>${head}
        <p class="small">${st.locked ? `<b>Locked.</b> Reach level 1 in ${esc(CONCEPTS[PATH[idx - 1]].name)} to open it.` : 'No puzzles here yet: they come from your games as you play and import them.'}</p>
        <p class="small muted">${esc(idea)}</p></div>
      <div class="pop-example">${miniBoard(ex, ex.turn, { from: sqIndex(mv.slice(0, 2)), to: sqIndex(mv.slice(2, 4)) })}
        <div><b class="small">What you’ll learn</b><p class="small">${sqText(c.example.caption)}</p></div></div>
    </div>`;
  }
  const from = LEVELS[st.level - 1] || 0, to = LEVELS[st.level];
  const pct = st.level >= 5 ? 100 : Math.round(100 * (st.right - from) / (to - from));
  return `<div class="panel-cols ${wide ? '' : 'stack'}">
    <div class="panel-main">${head}
      <p class="small muted panel-idea">${esc(idea)}</p>
      <div class="pop-level"><b>${st.level >= 5 ? 'Mastered' : `Level ${st.level} of 5`}</b>${pips}</div>
      <div class="bar"><i style="width:${pct}%"></i></div>
      <p class="small muted" style="margin:6px 0 12px">${st.level >= 5 ? 'Every level done. Practise to keep it sharp.' : `${st.next} more right answer${st.next > 1 ? 's' : ''} to level ${st.level + 1}.`}</p>
      <a class="btn primary pop-go" href="#puzzles/path/${st.key}">${ic('target')}${st.level >= 5 ? 'Practise' : st.level ? `Practise · level ${st.level + 1}` : 'Start level 1'}<span class="muted-ink">5 puzzles</span></a>
    </div>
    <div class="panel-picks">
      <h4 class="pop-h">Or pick one</h4>
      <div class="pop-grid"><div class="pop-loading muted small">Finding puzzles…</div></div>
      ${st.own ? `<a class="pop-all small" href="#puzzles/all/${st.key}">See all ${st.own} from your games ${ic('next', true)}</a>` : ''}
    </div>
  </div>`;
}

/** The open step's puzzles to pick from: up to 2 of yours (due first), then Lichess ones near your rating. */
async function fillPicks(key) {
  const id = epoch;
  if (!picksCache[key]) {
    const now = Date.now() / 1000;
    const own = hubData.mk.filter(p => ownKey(p) === key).sort((p, q) => (q.due <= now) - (p.due <= now) || p.box - q.box).slice(0, 2);
    let libs = [];
    try {
      const r = await api(`library/pick?concept=${key}&n=${key === 'save' || key === 'threat' ? 30 : 6}`);
      libs = r.puzzles.map(libPuzzle).filter(p => conceptKey(p) === key);
    } catch (e) { /* just yours, then */ }
    picksCache[key] = [...own, ...libs].slice(0, 4);
  }
  if (id !== epoch || openKey !== key) return;
  const grid = el.querySelector('.step-panel .pop-grid');
  if (!grid) return;
  const now = Date.now() / 1000, picks = picksCache[key];
  const mine = (ratings[key] || (hubData.lib.ratings || {})[key] || { rating: 700 }).rating;
  grid.innerHTML = picks.length ? picks.map(p => {
    const c2 = new Chess(p.fen), d = p.lib ? p.rating - mine : 0;
    const tag = p.lib ? `<span class="diff-chip ${d < -100 ? 'easy' : d <= 100 ? 'level' : 'hard'}" title="Lichess puzzle rated ${p.rating}"><i></i>${p.rating}</span>`
      : `<span class="pop-src" title="From one of your games">Yours${p.due <= now ? ' · due' : ''}</span>`;
    return `<a class="pop-pz" href="${p.lib ? `#puzzles/lib/${p.libId}` : `#puzzles/one/${p.id}/path`}" title="${c2.turn === 'w' ? 'White' : 'Black'} to move">
      ${miniBoard(c2, c2.turn)}${tag}</a>`;
  }).join('') : '<p class="muted small">No puzzles left to pick here right now.</p>';
}

function renderImport(status) {
  const box = el.querySelector('#import');
  if (!box) return;
  const user = state.settings.chesscom_user || '';
  box.innerHTML = `<h2>Your Chess.com games</h2>
    <p class="muted">Bring in your recent games. The coach checks every move you made and turns your mistakes into puzzles.</p>
    <div class="row" style="margin:12px 0">
      <input type="text" id="user" placeholder="Chess.com username" value="${esc(user)}" style="flex:1">
      <select id="count" aria-label="How many games"><option value="10">Last 10 games</option><option value="25" selected>Last 25 games</option><option value="50">Last 50 games</option></select>
    </div>
    <button class="primary" id="go">${ic('download')}Import games</button>
    <div id="istatus" class="muted small" style="margin-top:10px">${status || ''}</div>`;
  box.querySelector('#go').onclick = () => importGames(box.querySelector('#user').value.trim(), +box.querySelector('#count').value);
  pollJobs(false);
}

async function importGames(user, count) {
  if (!user) { toast('Type your Chess.com username first.'); return; }
  const st = el.querySelector('#istatus'), go = el.querySelector('#go');
  go.disabled = true;
  st.textContent = 'Asking Chess.com for your games…';
  try {
    if (user !== state.settings.chesscom_user) await saveSettings({ chesscom_user: user });
    const r = await api('chesscom/fetch', { username: user, count });
    if (!r.games.length) { st.textContent = r.total ? 'Those games are already in. Nothing new.' : 'No games found for that username.'; go.disabled = false; return; }
    const games = [];
    for (const raw of r.games) {
      const g = toMoves(raw, user);
      if (g) games.push(g);
    }
    const res = await api('chesscom/import', { games });
    st.textContent = `Added ${res.added} games. Checking them now…`;
    pollJobs(true);
  } catch (e) {
    st.textContent = e.message;
  }
  go.disabled = false;
}

/** Chess.com game JSON → moves, positions and which side you were. */
function toMoves(raw, user) {
  const [p] = parsePGN(raw.pgn);
  if (!p) return null;
  const startFen = p.headers.FEN || undefined;
  const c = new Chess(startFen), fens = [c.fen()], moves = [], sans = [];
  for (const s of p.moves) {
    const m = c.move(s);
    if (!m) break;
    moves.push(m.uci); sans.push(m.san); fens.push(c.fen());
  }
  if (moves.length < 6) return null;
  const color = raw.white.toLowerCase() === user.toLowerCase() ? 'white' : raw.black.toLowerCase() === user.toLowerCase() ? 'black' : null;
  if (!color) return null;
  return { url: raw.url, end_time: raw.end_time, time_class: raw.time_class, white: raw.white, black: raw.black,
    user_color: color, result: p.headers.Result, start_fen: c.startFen, moves, sans, fens, mated: c.isCheckmate() };
}

function pollJobs(force) {
  clearInterval(pollTimer);
  const id = epoch;
  const tick = async () => {
    if (id !== epoch) { clearInterval(pollTimer); return; }
    let j;
    try { j = await api('jobs'); } catch (e) { return; }
    const st = el.querySelector('#istatus');
    if (!st) return;
    if (j.waiting) {
      st.innerHTML = `Checking your games: ${j.done} of ${j.queued} done${j.current ? ' (' + esc(j.current) + ')' : ''} · ${j.puzzles} new puzzles so far
        <div class="bar" style="margin-top:6px"><i style="width:${Math.round(100 * j.done / Math.max(1, j.queued))}%"></i></div>`;
    } else {
      clearInterval(pollTimer);
      if (j.queued) {
        st.textContent = `Done: ${j.puzzles} new puzzles from your games.`;
        if (j.puzzles && force) { refreshBadge(); if (el.querySelector('#hub')) hub(); }
      }
    }
  };
  tick();
  pollTimer = setInterval(tick, 1500);
}

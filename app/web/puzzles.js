// Puzzles made from your own mistakes, brought back on a spaced schedule.
import { Chess, parsePGN, sqIndex } from './chess.js';
import { Board } from './board.js';
import { api, state, saveSettings, esc, toast, inTime, refreshBadge, topbar, titlePill } from './app.js';
import { explain, lineText, playLine, hintText, THEMES, themeOf, themeCounts, puzzleJudgment, puzzleConcept, lastMoveNote, CONCEPTS } from './coach.js';
import { ic } from './icons.js';
import * as catalog from './catalog.js';

let el, board, data, queue = [], cur = null, phase = 'solve', tries = 0, epoch = 0, pollTimer = null;
let hintLevel = 0;      // 0 none, 1 the concept's hint, 2 which piece
let line = null;       // playing out a forcing line: {chess, at (index in best_pv), done, need}
let session = null;   // this sitting: {total, finished: Set of ids, right, streak, best}
let practice = null;   // practising one kind: {name, short, tip, back, icon, match(p)} (#puzzles/theme/… or #puzzles/concept/…)

export async function show(root, args = []) {
  el = root;
  epoch++;
  if (args[0] === 'all') { practice = null; cur = null; return catalog.show(root, args[1]); }   // the catalog (#puzzles/all[/concept])
  practice = args[0] === 'theme' && THEMES[args[1]]
    ? { ...THEMES[args[1]], back: '#puzzles', icon: ic('target'), match: p => themeOf(p.fen, p.played_uci, puzzleJudgment(p)) === args[1] }
    : args[0] === 'one' && args[1]   // one puzzle from the catalog
    ? { name: 'Puzzle', short: 'Puzzle', tip: '', single: true, back: '#puzzles/all', icon: ic('puzzle'), match: p => p.id === +args[1] }
    : args[0] === 'concept' && CONCEPTS[args[1]]
    ? { name: CONCEPTS[args[1]].name, short: CONCEPTS[args[1]].name, tip: CONCEPTS[args[1]].lesson, back: '#lessons', icon: ic('coach'), match: p => conceptOf(p).key === args[1] }
    : null;
  const T = practice;
  el.innerHTML = `<div class="page">
    <div class="head"><div class="grow">${T ? `<a class="back-link" href="${T.back}">← Back</a>` : ''}<h1>${T ? esc(T.name) : 'Puzzles'}</h1>
      <p class="muted">${T ? esc(T.tip) + ' These puzzles are all mistakes of this kind; practising them doesn’t change when they’re due.'
        : 'Every mistake you make becomes a puzzle. Solve it right and it comes back later (1, 3, 7, 14 days…); miss it and it comes back tomorrow.'}</p></div></div>
    <div id="body"></div></div>`;
  pageTopbar();
  await load();
}

export function leave() { epoch++; clearInterval(pollTimer); }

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
  if (practice) {
    const mk = (await api('mistakes')).mistakes.filter(practice.match);
    data = { due: mk, total: mk.length, boxes: {}, mastered: 0 };
  } else data = await api('puzzles');
  // Real tactics first; "find a good plan" puzzles (no one right answer) at the end.
  queue = data.due.slice().sort((a, b) => (conceptOf(a).key === 'plan') - (conceptOf(b).key === 'plan'));
  session = { total: new Set(queue.map(p => p.id)).size, finished: new Set(), right: 0, streak: 0, best: 0 };
  next();
}

function next() {
  cur = queue.shift() || null;
  tries = 0;
  phase = 'solve';
  if (!cur && practice) {
    el.querySelector('#body').innerHTML = `<div class="card" style="max-width:560px"><h2>Done</h2>
      ${sittingScore()}<p>${practice.single ? 'That’s the one.' : `You’ve been through all ${data.total} of these. The idea to keep in mind: ${esc(practice.tip)}`}</p>
      <div class="row"><a class="btn primary" href="${practice.single ? '#puzzles/all' : '#puzzles'}">${ic('puzzle')}${practice.single ? 'Back to all puzzles' : 'Puzzles'}</a><a class="btn" href="#play">${ic('pawn')}Play a game</a></div></div>`;
    pageTopbar();
    return;
  }
  if (!cur) return summary();
  layout();
  hintLevel = 0;
  line = null;
  const c = new Chess(cur.fen);
  board.setOrientation(c.turn);
  board.arrows([]);
  board.setMarks({});
  board.set(c, { lastMove: prevMove(cur), movable: c.turn });
  renderSide();
}

/** The puzzle's idea (computed once per puzzle). */
const conceptOf = p => p.concept || (p.concept = puzzleConcept(p.fen, p.played_uci, puzzleJudgment(p)));

/** The opponent's move just before the puzzle, for the board's highlight. */
const prevMove = p => p.prev_uci ? { from: sqIndex(p.prev_uci.slice(0, 2)), to: sqIndex(p.prev_uci.slice(2, 4)) } : null;

/** Hints: first the concept's hint, then the piece to move. */
function giveHint() {
  if (phase !== 'solve' && phase !== 'line') return;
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

const SOURCE = { coach: 'a game against the coach', chesscom: 'one of your Chess.com games' };

function renderSide(result) {
  const c = new Chess(cur.fen), side = c.turn === 'w' ? 'White' : 'Black';
  const left = queue.length;
  const s = el.querySelector('#side');
  const concept = conceptOf(cur);
  const chip = `<span class="concept-chip">${concept.icon} ${esc(concept.name)}</span>`;
  const origin = `In ${SOURCE[cur.source] || 'a game'} you played <b>${esc(cur.played_san || cur.played_uci)}</b> here${cur.move_number ? ' (move ' + cur.move_number + ')' : ''} — a ${esc(cur.kind)}.`;
  let body;
  if (phase === 'solve' || phase === 'line') {
    const last = phase === 'solve' ? lastMoveNote(cur.fen, cur.prev_uci) : '';
    const togo = phase === 'line' ? line.need - line.done : concept.steps;
    body = `<div class="card coachcard concept">
        <div class="title">${chip}<span class="muted small" style="font-style:normal;font-family:var(--sans)">${side} to move</span></div>
        ${phase === 'line'
          ? `<p class="prompt"><b>${result === 'lineWrong' ? 'Close — there’s a stronger move here. Play the green arrow.' : 'Good! Keep going.'}</b> ${togo} more move${togo > 1 ? 's' : ''} to finish the idea.</p>`
          : `<p class="prompt">${esc(concept.prompt)}</p>
             ${last ? `<p class="lastmove">↳ ${esc(last)}</p>` : ''}
             ${concept.steps > 1 ? `<p class="small muted">This one takes ${concept.steps} moves — play them all.</p>` : ''}
             ${result === 'wrong' ? `<p style="color:var(--q-blunder)"><b>Not quite.</b> Try again${tries > 1 ? ' — or take a hint' : ''}.</p>` : ''}`}
        ${hintLevel >= 1 ? `<div class="note" style="min-height:0;margin-top:8px">💡 ${esc(concept.hint)}</div>` : ''}
        ${hintLevel >= 2 ? `<div class="note" style="min-height:0;margin-top:6px">💡 ${esc(hintText(phase === 'line' ? line.chess.fen() : cur.fen, phase === 'line' ? cur.best_pv[line.at] : cur.best_uci))}</div>` : ''}
        ${phase === 'solve' ? `<p class="small muted origin">${origin}</p>` : ''}
      </div>`;
  } else {
    const ex = explain(cur.fen, cur.played_uci, puzzleJudgment(cur));
    const good = phase === 'solved';
    body = `<div class="card coachcard ${good ? 'best' : 'blunder'}">
        <div class="title">${good ? (result === 'also' ? 'Correct — that works too!' : 'Correct!') : 'The answer'} ${chip}</div>
        <h3 class="idea-h">The idea</h3>
        <p class="idea">${esc(concept.idea)}</p>
        <p class="line" style="margin:8px 0 12px">${esc(ex.bestLine)}</p>
        <p class="small"><b>Why ${esc(cur.played_san || 'your move')} failed:</b> ${esc(ex.reasons[0] || ex.text)}</p>
        <p class="muted small">${practice || cur.extra ? '' : good && tries === 1 ? 'Comes back ' + inTime(cur.due) + '.' : 'Comes back tomorrow.'}</p>
      </div>
      <div class="row"><button class="primary" id="next">${left ? 'Next puzzle' + ic('next', true) : ic('check') + 'Finish'}</button>
        <button class="tonal" id="like">${ic('repeat')}Another ${esc(concept.name.toLowerCase())} puzzle</button>
        <button id="replay">${ic('play')}Play through the line</button>
        <button class="ghost" id="hide" title="Never show this puzzle again">${ic('flag')}Not useful</button></div>`;
  }
  s.innerHTML = body + `<div class="muted small">${practice ? `${left} more of this kind` : `${left} more due today · ${data.total} puzzles in all`}</div>`;
  if (phase === 'solved' || phase === 'shown') {
    s.querySelector('#next').onclick = () => { refreshBadge(); next(); };
    s.querySelector('#replay').onclick = replay;
    s.querySelector('#like').onclick = anotherLikeThis;
    s.querySelector('#hide').onclick = async () => {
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
      : { icon: ic('puzzle'), title: 'Puzzles', sub: data ? `${due} due` : '' }),
    mid: cur ? `<div class="pillgroup">
        <button class="icon-btn" id="tb-hint" title="Hint: which piece to move" aria-label="Hint" ${solving ? '' : 'disabled'}>${ic('hint')}</button>
        <button class="icon-btn" id="tb-give" title="Show the answer" aria-label="Show the answer" ${solving ? '' : 'disabled'}>${ic('eye')}</button>
        <button class="icon-btn" id="tb-skip" title="Skip for now" aria-label="Skip" ${solving ? '' : 'disabled'}>${ic('skip')}</button>
        ${pill}
      </div>` : '',
    right: T ? '' : `<div class="pillgroup">
        <a class="tb-btn" href="#puzzles/all" title="Browse every puzzle">${ic('puzzle')}<span class="label">All puzzles</span></a>
        <button class="tb-btn" id="tb-import" title="Import your Chess.com games">${ic('download')}<span class="label">Import games</span></button></div>`,
  });
  const $ = id => document.getElementById(id);
  if ($('tb-hint')) {
    $('tb-hint').onclick = giveHint;
    $('tb-give').onclick = () => {
      if (phase === 'line') {   // mid-line: show the next move of the idea
        const w = new Chess(line.chess.fen()).find(cur.best_pv[line.at]);
        if (w) board.arrows([{ from: w.from, to: w.to, kind: 'best' }]);
        return;
      }
      answer({ giveUp: true });
    };
    $('tb-skip').onclick = () => { queue.push(cur); next(); };
  }
  if ($('tb-import')) $('tb-import').onclick = () => { epoch++; cur = null; summary(); };
}

function onMove(mv) {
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
  if (giveUp) {
    r = await api(`puzzles/${cur.id}/answer`, { uci: '-', retry: tries > 1 || !!practice || !!cur.extra });
  } else {
    r = await api(`puzzles/${cur.id}/answer`, { uci, fen_after: fenAfter, mated, retry: tries > 1 || !!practice || !!cur.extra, tolerance: conceptOf(cur).key === 'plan' ? 9 : 4 });
  }
  if (id !== epoch) return;
  if (tries === 1) cur.due = r.puzzle.due;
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
    if (tries === 1 || !queue.includes(cur)) queue.push(cur);   // once more before the session ends
    board.set(c, { lastMove: null, movable: null });
    board.arrows([{ from: cur.best_uci.slice(0, 2), to: cur.best_uci.slice(2, 4), kind: 'best' }]);
    renderSide();
  } else {
    if (tries === 1) queue.push(cur);
    board.flash([uci.slice(0, 2), uci.slice(2, 4)], 'bad');
    setTimeout(() => { if (id === epoch && phase === 'solve') board.set(new Chess(cur.fen), { lastMove: null, movable: c.turn }); }, 500);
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
  // Not the line: show the stronger move and let you play it.
  const w = new Chess(line.chess.fen()).find(want);
  board.flash([m.from, m.to], 'bad', 600);
  if (w) board.arrows([{ from: w.from, to: w.to, kind: 'best' }]);
  renderSide('lineWrong');
  return false;
}

function lineSolved() {
  phase = 'solved';
  flashBoard('good');
  board.set(line.chess, { lastMove: line.chess.history.length ? line.chess.history[line.chess.history.length - 1].move : null, movable: null });
  renderSide('ok');
}

/** "Another one like this": the next puzzle with the same idea (due or not). */
async function anotherLikeThis() {
  const key = conceptOf(cur).key, id = epoch;
  let k = queue.findIndex(p => p.id !== cur.id && conceptOf(p).key === key);
  if (k >= 0) { queue.unshift(queue.splice(k, 1)[0]); }
  else {
    const all = (await api('mistakes')).mistakes;
    if (id !== epoch) return;
    const seen = new Set([cur.id, ...queue.map(p => p.id), ...(session ? session.finished : [])]);
    const more = all.find(p => !seen.has(p.id) && conceptOf(p).key === key);
    if (!more) { toast(`No more ${CONCEPTS[key].name.toLowerCase()} puzzles yet — they come from your games.`); return; }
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

async function replay() {
  const id = epoch;
  const start = new Chess(cur.fen);
  board.arrows([]);
  board.setMarks({});
  board.set(start, { lastMove: null, movable: null });
  for (const u of cur.best_pv.slice(0, 8)) {
    await new Promise(r => setTimeout(r, 750));
    if (id !== epoch) return;
    const m = start.move(u);
    if (!m) break;
    board.set(start, { lastMove: m, movable: null });
  }
}

// ---------------------------------------------------------------- nothing due: progress + import

function summary() {
  if (queue.length || cur) data.due = [cur, ...queue].filter(Boolean);
  el.querySelector('.head').hidden = false;
  const was = cur; cur = null; pageTopbar(); cur = was;
  const body = el.querySelector('#body');
  const b = data.boxes || {};
  const learning = (b[0] || 0) + (b[1] || 0) + (b[2] || 0) + (b[3] || 0);
  body.innerHTML = `<div class="grid two">
      <div class="card">
        <h2>${data.due.length ? data.due.length + ' puzzles waiting' : data.total ? 'All caught up' : 'No puzzles yet'}</h2>
        ${sittingScore()}
        ${data.due.length ? '<p><button class="primary" id="solve">' + ic('puzzle') + 'Solve them</button></p>' : ''}
        ${data.total ? `<p>${!data.due.length && data.next_due ? 'The next puzzle comes back ' + inTime(data.next_due) + '.' : ''}</p>
          <div class="grid two" style="margin-top:12px">
            <div><div class="stat">${learning}</div><div class="muted">still learning</div></div>
            <div><div class="stat">${data.mastered}</div><div class="muted">mastered (2+ weeks)</div></div>
          </div>` : `<p class="muted">Play a game against the coach or bring in your Chess.com games — every mistake you make becomes a puzzle here.</p>
          <a class="btn primary" href="#play">${ic('pawn')}Play a game</a>`}
      </div>
      <div class="card" id="import"></div>
    </div>`;
  const solve = body.querySelector('#solve');
  if (solve) solve.onclick = () => { body.innerHTML = ''; load(); };
  renderImport();
  themesCard();
}

/** On the summary: practise one kind of mistake, whether or not it's due. */
async function themesCard() {
  const id = epoch, body = el.querySelector('#body');
  const mk = (await api('mistakes')).mistakes;
  if (id !== epoch || !mk.length || !body) return;
  const box = document.createElement('div');
  box.className = 'card';
  box.style.marginTop = '16px';
  box.innerHTML = `<h2>Practise one kind of mistake</h2>
    <p class="muted">Drill the mistakes you make most, even when they aren’t due.</p>
    <div class="chips">${themeCounts(mk).map(t => `<a class="btn" href="#puzzles/theme/${t.key}">${esc(t.short)} <b>${t.count}</b></a>`).join('')}</div>`;
  body.appendChild(box);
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
        if (j.puzzles && force) { data = await api('puzzles'); queue = data.due.slice(); refreshBadge(); if (queue.length) { el.querySelector('#body').innerHTML = ''; next(); } }
      }
    }
  };
  tick();
  pollTimer = setInterval(tick, 1500);
}

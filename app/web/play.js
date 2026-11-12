// Play against the coach: the computer at your level, with feedback on every move.
import { Chess, START, sqIndex, sqName } from './chess.js';
import { Board, pieceHTML } from './board.js';
import { api, state, saveSettings, esc, sqText, toast, topbar, titlePill, showXp } from './app.js';
import { pick, explain, hintText, hintLadder, walk, THEMES, whiteShare, themeOf, winChance, whyNot } from './coach.js';
import { ic } from './icons.js';
import { loaderSVG } from './shapemorph.js';

/** The engine's thinking mark: a small shape that morphs and turns (shapemorph). */
const thinkingShape = () => loaderSVG({ size: 18, label: 'Thinking' });
import { autoSay, say, narrate, prefetch, stop as stopSpeech } from './speech.js';
import { ideaOf, strategyPraise, STRATEGY } from './strategy.js';

const KEY = 'cc-game';
let g = null;          // the game: {id, startFen, moves, userColor, level, coach, judgments, over, saved}
let epoch = 0;
let walking = null;   // the "Walk me through it" view: {j, uci, tab: 'bad'|'best', i, steps: {bad, best}}
let chess, board, el, busy = false, waiting = false, viewPly = null, hintStep = 0, hintMove = null;

const save = () => localStorage.setItem(KEY, JSON.stringify(g));
const userTurn = () => chess.turn === g.userColor;
const levelName = l => { const x = state.settings.levels[l - 1]; return x ? `${x.name} (${x.rating})` : 'Level ' + l; };

export async function show(root) {
  el = root;
  try { g = JSON.parse(localStorage.getItem(KEY)); } catch (e) { g = null; }
  el.innerHTML = `<div class="page"><div class="arena play-arena">
      <div>
        <div class="who" id="top" style="margin-bottom:8px"></div>
        <div class="boardwrap">
          <div class="evalbar" id="evalbar" hidden><i></i><span></span></div>
          <div id="board"></div>
        </div>
        <div class="who" id="bottom" style="margin-top:8px"></div>
      </div>
      <div class="panel" id="panel"></div>
    </div></div>`;
  board = new Board(el.querySelector('#board'), { onMove });
  busy = waiting = false;
  viewPly = null;
  epoch++;
  walking = null;
  window.addEventListener('keydown', walkKeys);
  if (!g) setup();
  else { rebuild(); board.setOrientation(g.userColor); render(); resume(); }
}

export function leave() { if (g) save(); epoch++; walking = null; window.removeEventListener('keydown', walkKeys); }

function walkKeys(e) {
  if (e.target.closest && e.target.closest('input, select, textarea, .menu')) return;
  if (!walking && g && (g.over || viewPly !== null) && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
    e.preventDefault();
    stepReview(e.key === 'ArrowRight' ? 1 : -1);
    return;
  }
  if (!walking) return;
  if (e.key === 'ArrowRight') { e.preventDefault(); walkTo(walking.i + 1); }
  if (e.key === 'ArrowLeft') { e.preventDefault(); walkTo(walking.i - 1); }
  if (e.key === 'Escape') { e.preventDefault(); endWalk(); }
}

function rebuild() {
  chess = new Chess(g.startFen);
  for (const u of g.moves) chess.move(u);
}

// ---------------------------------------------------------------- setup

function setup() {
  chess = new Chess();
  board.setOrientation('w');
  board.set(chess, { lastMove: null, movable: null });
  board.arrows([]);
  const bar = el.querySelector('#evalbar');
  if (bar) bar.hidden = true;   // the last game's evaluation doesn't belong to a new one
  el.querySelector('#top').innerHTML = '';
  el.querySelector('#bottom').innerHTML = '';
  topbar({ left: titlePill({ icon: ic('pawn'), title: 'New game' }) });
  const s = state.settings;
  // Both cards fit the board's height: the explanations are tooltips, and the ladder scrolls.
  el.querySelector('#panel').innerHTML = `<div class="card ng-card">
      <h2 title="Play the computer at your level. The coach checks every move you make and stops you when you make a mistake, so you can see why and try again.">New game</h2>
      <div class="ng-pick"><label class="field">Play as
        <div class="seg" id="color">
          ${['white', 'random', 'black'].map(c => `<button data-c="${c}" class="${s.color === c ? 'on' : ''}">${c[0].toUpperCase() + c.slice(1)}</button>`).join('')}
        </div></label>
      <label class="field" title="Ratings are rough. If you win easily, go up a level.">Opponent
        <select id="level">${s.levels.map((l, i) => `<option value="${i + 1}" ${s.level == i + 1 ? 'selected' : ''}>${l.name} · ${l.rating}</option>`).join('')}</select></label></div>
      <div class="ng-go">
        <label class="row" title="The coach pauses the game when you make a mistake, so you can see why and try again."><input type="checkbox" id="coach" ${s.coach !== false ? 'checked' : ''}> Coach me</label>
        <button class="primary" id="start">${ic('play')}Start game</button>
      </div>
    </div>
    <div class="card ladder-card" id="ladder" hidden></div>`;
  showLadder();
  el.querySelectorAll('#color button').forEach(b => b.onclick = () => {
    el.querySelectorAll('#color button').forEach(x => x.classList.toggle('on', x === b));
  });
  el.querySelector('#start').onclick = async () => {
    const color = el.querySelector('#color .on').dataset.c, level = +el.querySelector('#level').value;
    const coach = el.querySelector('#coach').checked;
    saveSettings({ color, level, coach });
    const side = color === 'random' ? (Math.random() < .5 ? 'w' : 'b') : color[0];
    epoch++;
    g = { id: Date.now(), startFen: START, moves: [], userColor: side, level, coach, judgments: {}, over: null, saved: false };
    save();
    rebuild();
    board.setOrientation(side);
    render();
    resume();
  };
}

/** The ladder: beat each level in turn (a win at a level clears it and every rung below). */
async function showLadder() {
  const id = epoch;
  let L;
  try { L = await api('ladder'); } catch (e) { return; }
  const box = el.querySelector('#ladder');
  if (id !== epoch || !box) return;
  const record = r => r.played ? [r.won && `${r.won} won`, r.drawn && `${r.drawn} drawn`, r.lost && `${r.lost} lost`].filter(Boolean).join(' · ') : '';
  const top = L.rungs.length;
  const status = L.best === top ? 'You’ve beaten every level. Well climbed!'
    : L.best ? `Level ${L.best} of ${top} cleared. Beat level ${L.next} to climb.` : 'Beat level 1 to start climbing.';
  box.innerHTML = `<div class="ladder-head"><h2 class="grow" title="Beat each level in turn: a win clears it and every level below.">The ladder</h2>
      <span class="ladder-count" title="${status}"><b>${L.best}</b>/${top}</span></div>
    <ol class="ladder">${L.rungs.slice().reverse().map(r => `
      <li class="rung ${r.state}">
        <span class="rung-dot">${r.state === 'cleared' ? ic('check') : r.level}</span>
        <div class="grow"><b>${esc(r.name)}</b> <span class="muted small">${esc(r.rating)}</span>
          ${record(r) ? `<div class="small muted">${record(r)}</div>` : r.state === 'cleared' ? '<div class="small muted">passed on the way up</div>' : ''}</div>
        ${r.state === 'next' ? `<button class="tonal" data-level="${r.level}">${ic('pawn')}Challenge</button>`
          : r.state === 'cleared' && r.level === L.best ? '<span class="tag good">your rung</span>' : ''}
      </li>`).join('')}</ol>`;
  box.hidden = false;
  // The list scrolls inside the card: open it on the rung to beat next (or your top one).
  const list = box.querySelector('.ladder'), cur = box.querySelector('.rung.next') || box.querySelector('.rung.cleared');
  if (list && cur) list.scrollTop = cur.offsetTop - (list.clientHeight - cur.offsetHeight) / 2;
  const ch = box.querySelector('[data-level]');
  if (ch) ch.onclick = () => {
    const sel = el.querySelector('#level');
    sel.value = ch.dataset.level;
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    el.querySelector('#start').click();
  };
}

// ---------------------------------------------------------------- the game

function resume() {
  if (g.over) { finish(); return; }
  const last = g.moves.length - 1;
  // Waiting on a decision about the last move?
  if (last >= 0 && !userTurn() && g.judgments[last] && isBad(g.judgments[last]) && g.coach && !g.judgments[last].continued) {
    waiting = true; render(); return;
  }
  if (!userTurn()) engineMove();
  else api('prefetch', { fen: chess.fen() }).catch(() => {});
}

const isBad = j => j && (j.kind === 'mistake' || j.kind === 'blunder');

function onMove(mv) {
  if (busy || waiting || g.over || !userTurn() || viewPly !== null) return false;
  if (g.retry && g.retry.revealed) return false;   // answer shown: use the card's buttons
  const fenBefore = chess.fen();
  const m = chess.move(mv);
  if (!m) return false;
  g.moves.push(m.uci);
  const ply = g.moves.length - 1;
  hintStep = 0; hintMove = null;
  board.arrows([]);
  board.setMarks({});
  save();
  afterUserMove(ply, fenBefore, m);
  return true;
}

async function afterUserMove(ply, fenBefore, m) {
  const id = epoch;
  busy = true;
  const out = chess.outcome();
  render(out ? null : 'Coach is looking…');
  const retry = g.retry && g.retry.ply === ply ? g.retry : null;
  let j = null;
  try {
    // Second tries aren't saved as puzzles: the first try already was.
    j = await api('judge', { fen: fenBefore, uci: m.uci, san: m.san, fen_after: chess.fen(), mated: chess.isCheckmate(), save: !retry,
      prev_uci: g.moves[ply - 1] || null });   // the opponent's move just before, shown in the puzzle
  } catch (e) { toast('The coach couldn’t check that move: ' + e.message); }
  if (id !== epoch) return;
  if (j && j.kind !== 'none') j.fen = fenBefore;
  busy = false;

  if (retry) {
    if (j && (j.kind === 'best' || j.kind === 'good' || m.uci === retry.j.best_uci)) {
      // Found it: this move stays in the game, and the first try is remembered.
      j.firstTry = { ...retry.j, uci: retry.uci, san: retry.san };
      api('xp', { kind: 'fix', note: m.san }).then(showXp).catch(() => {});   // +5 XP for fixing your own mistake
      g.judgments[ply] = j;
      g.retry = null;
      save();
      if (out) { g.over = out; save(); finish(); return; }
      render();
      engineMove();
    } else {
      retry.tries++;
      // Why this try doesn't work either: the opponent's best answer to it.
      const why = j && j.reply_pv ? whyNot({ fen: fenBefore, uci: m.uci, best: j.before, bestPv: j.best_pv, after: j.after, replyPv: j.reply_pv }) : null;
      retry.last = { san: m.san, uci: m.uci, kind: j ? j.kind : null, why, replyPv: j ? j.reply_pv : [], fen: fenBefore };
      g.moves.pop();
      rebuild();
      if (retry.tries >= 2) retry.revealed = true;
      save();
      render();
      if (!retry.revealed) board.flash([m.from, m.to], 'bad', 700);
    }
    return;
  }

  if (j && j.kind !== 'none') { notePraise(j, ply, fenBefore, m); g.judgments[ply] = j; save(); }
  if (out) { g.over = out; save(); finish(); return; }
  if (g.coach && isBad(j)) {
    // Don't give the answer away: take the move back and let you look again.
    g.retry = { ply, uci: m.uci, san: m.san, j, tries: 0, clue: 0, revealed: false };
    delete g.judgments[ply];
    g.moves.pop();
    rebuild();
    save();
    render();
    return;
  }
  render();
  engineMove();
}

/** After the answer is shown (or you'd rather not look): play `uci` and carry on. */
function playAfterRetry(uci) {
  const r = g.retry;
  if (!r || busy) return;
  const m = chess.move(uci);
  if (!m) return;
  g.moves.push(m.uci);
  g.judgments[r.ply] = uci === r.uci
    ? { ...r.j, continued: true }
    : { kind: 'best', fen: r.j.fen, before: r.j.before, after: r.j.before, best_uci: r.j.best_uci, best_pv: r.j.best_pv, reply_pv: [], drop: 0,
        firstTry: { ...r.j, uci: r.uci, san: r.san }, shown: true };
  g.retry = null;
  board.arrows([]);
  board.setMarks({});
  save();
  const out = chess.outcome();
  if (out) { g.over = out; save(); finish(); return; }
  engineMove();
}

function retryClue() {
  const r = g.retry;
  if (!r) return;
  r.clue = Math.min(2, r.clue + 1);
  save();
  render();
}

async function engineMove() {
  const id = epoch;
  busy = true;
  render();
  const t0 = Date.now();
  let r;
  try { r = await api('play', { fen: g.startFen, moves: g.moves, level: g.level }); }
  catch (e) { busy = false; render(); toast('The engine didn’t answer: ' + e.message); return; }
  const wait = 450 + Math.random() * 400 - (Date.now() - t0);
  if (wait > 0) await new Promise(res => setTimeout(res, wait));
  if (id !== epoch) return;
  busy = false;
  const m = r.uci && chess.move(r.uci);
  if (m) { g.moves.push(m.uci); save(); }
  const out = chess.outcome();
  if (out) { g.over = out; save(); render(); finish(); return; }
  render();
  api('prefetch', { fen: chess.fen() }).catch(() => {});
}

function takeBack() {
  if (busy) return;
  if (g.retry) { g.retry = null; save(); if (!g.moves.length) { render(); return; } }
  if (!g.moves.length) return;
  waiting = false;
  // Undo back to the position before your last move.
  do {
    g.moves.pop();
    delete g.judgments[g.moves.length];
    rebuild();
  } while (g.moves.length && !userTurn());
  g.over = null;
  hintStep = 0; hintMove = null;
  board.arrows([]);
  board.setMarks({});
  save();
  render();
  resume();
}

function continueAfterMistake() {
  const last = g.judgments[g.moves.length - 1];
  if (last) last.continued = true;
  waiting = false;
  board.arrows([]);
  board.setMarks({});
  save();
  engineMove();
}

async function hint() {
  if (busy || waiting || !userTurn() || g.over) return;
  const id = epoch;
  if (!hintMove) {
    const r = await api('analyse', { fen: chess.fen(), depth: 14, movetime: 800 });
    if (id !== epoch || !r.lines.length) return;
    hintMove = r.lines[0].pv[0];
  }
  hintStep++;
  const from = sqIndex(hintMove.slice(0, 2));
  if (hintStep === 1) {
    // A question first; the piece and the move only if you ask again.
    const h = chess.history[chess.history.length - 1];
    const r = hintLadder(chess.fen(), hintMove, h ? sqName(h.move.from) + sqName(h.move.to) : null)[0];
    board.setMarks(r.marks); board.arrows(r.arrows);   // what the question is about
    renderCoach({ hint: r.text, step: 1 });
  } else if (hintStep === 2) { board.arrows([]); board.setMarks({ [from]: 'hint' }); renderCoach({ hint: hintText(chess.fen(), hintMove), step: 2 }); }
  else { board.arrows([{ from: hintMove.slice(0, 2), to: hintMove.slice(2, 4), kind: 'hint' }]); renderCoach({ hint: 'The coach would play this move.', step: 3 }); }
}

function resign() {
  if (g.over || !confirm('Resign this game?')) return;
  g.over = { result: g.userColor === 'w' ? '0-1' : '1-0', reason: 'resignation' };
  save();
  finish();
}

// ---------------------------------------------------------------- showing it

function render(status) {
  walking = null;
  const before = viewPly !== null && g.judgments[viewPly] && !g.judgments[viewPly].firstTry && g.judgments[viewPly].kind !== 'best' && g.judgments[viewPly].kind !== 'good';
  const upto = viewPly === null ? g.moves.length : before ? viewPly : viewPly + 1;
  const c = viewPly === null ? chess : (() => { const x = new Chess(g.startFen); g.moves.slice(0, upto).forEach(u => x.move(u)); return x; })();
  const hist = c.history, last = hist.length ? hist[hist.length - 1].move : null;
  if (before) {
    const j = g.judgments[viewPly], u = g.moves[viewPly];
    board.arrows([{ from: u.slice(0, 2), to: u.slice(2, 4), kind: 'bad' }, { from: j.best_uci.slice(0, 2), to: j.best_uci.slice(2, 4), kind: 'best' }]);
  } else if (viewPly !== null) board.arrows([]);
  const movable = (!busy && !waiting && !g.over && viewPly === null && userTurn() && !(g.retry && g.retry.revealed)) ? g.userColor : null;
  board.set(c, { lastMove: last, movable });
  const thinking = busy && !userTurn() && !status
    ? `<span class="thinking-pill"><span class="thinking">${thinkingShape()}</span>Thinking</span>` : '';
  const cap = captured(c), me = g.userColor, them = me === 'w' ? 'b' : 'w';
  el.querySelector('#top').innerHTML = `<span>Computer</span><span class="muted">${esc(levelName(g.level))}</span>${capturedHTML(cap, them)}${thinking}`;
  el.querySelector('#bottom').innerHTML = `<span>You</span><span class="muted">${me === 'w' ? 'White' : 'Black'}</span>${capturedHTML(cap, me)}`;
  el.querySelector('#top').classList.toggle('to-move', !g.over && !userTurn());
  el.querySelector('#bottom').classList.toggle('to-move', !g.over && userTurn());
  renderPanel(status);
  updateEval(c);
}

// ---------------------------------------------------------------- material and the evaluation bar

const START_COUNT = { p: 8, n: 2, b: 2, r: 2, q: 1 };

/** What each side has taken, and the material balance (white − black, pawns = 1). */
function captured(c) {
  const have = { w: { p: 0, n: 0, b: 0, r: 0, q: 0 }, b: { p: 0, n: 0, b: 0, r: 0, q: 0 } };
  for (const p of c.board) if (p && p.toLowerCase() !== 'k') have[p === p.toUpperCase() ? 'w' : 'b'][p.toLowerCase()]++;
  const took = { w: [], b: [] };   // took.w = black pieces white has captured
  for (const t of 'qrbnp') {
    for (let i = have.b[t]; i < START_COUNT[t]; i++) took.w.push(t);
    for (let i = have.w[t]; i < START_COUNT[t]; i++) took.b.push(t);
  }
  return { took, balance: c.material() };
}

function capturedHTML(cap, color) {
  const pieces = cap.took[color];
  const lead = color === 'w' ? cap.balance : -cap.balance;
  if (!pieces.length && lead <= 0) return '';
  const groups = [];
  for (const t of pieces) (groups.length && groups[groups.length - 1][0] === t ? groups[groups.length - 1] : groups[groups.push([]) - 1]).push(t);
  return `<span class="captured" title="Pieces taken">${groups.map(grp => `<span class="cgroup">${grp.map(t => pieceHTML(color === 'w' ? t : t.toUpperCase())).join('')}</span>`).join('')}${lead > 0 ? `<b>+${lead}</b>` : ''}</span>`;
}

const evalCache = new Map();
let evalFor = '';

/** The bar beside the board: always when looking back or walking through; while playing only if chosen in Settings. */
async function updateEval(c) {
  const bar = el.querySelector('#evalbar');
  if (!bar) return;
  const show = g && (g.over || viewPly !== null || walking || state.settings.show_eval);
  bar.hidden = !show;
  if (!show) return;
  bar.classList.toggle('flipped', board.orientation === 'b');
  const fen = c.fen();
  evalFor = fen;
  let score = evalCache.get(fen);
  if (score === undefined) {
    if (c.isCheckmate()) score = { mate: -1 };
    else if (!c.moves().length) score = { cp: 0 };
    else {
      try { const r = await api('analyse', { fen, depth: 12, movetime: 400 }); score = r.lines[0] ? r.lines[0].score : { cp: 0 }; }
      catch (e) { return; }
    }
    evalCache.set(fen, score);
    if (evalFor !== fen) return;   // the board moved on while we waited
  }
  const white = whiteShare(score, c.turn);
  const fromWhite = c.turn === 'w' ? score : Object.fromEntries(Object.entries(score).map(([k, v]) => [k, -v]));
  const label = 'mate' in fromWhite ? (fromWhite.mate === 0 ? '#' : 'M' + Math.abs(fromWhite.mate))
    : (Math.abs(fromWhite.cp) / 100).toFixed(1);
  bar.querySelector('i').style.height = white + '%';
  const sp = bar.querySelector('span');
  sp.textContent = label;
  sp.className = (('mate' in fromWhite ? fromWhite.mate > 0 : fromWhite.cp >= 0) ? 'w' : 'b');
  bar.title = `Evaluation: ${'mate' in fromWhite ? (fromWhite.mate > 0 ? 'White' : 'Black') + ' can force mate' : (fromWhite.cp >= 0 ? '+' : '−') + label + ' for ' + (fromWhite.cp >= 0 ? 'White' : 'Black')}`;
}

function renderPanel(status) {
  const p = el.querySelector('#panel');
  // Like Chess.com: the coach, the moves (taking the free height), then the game buttons.
  const canAct = !g.over && !busy && viewPly === null;
  p.innerHTML = `<div class="card coachcard" id="coach"></div>
    <div class="moves" id="moves"></div>
    <div class="game-actions">
      ${g.over
        ? `<button class="primary" id="ga-new" title="New game (⌘N)">${ic('plus')}<span>New game</span></button>`
        : `<button id="ga-resign" title="Resign">${ic('flag')}<span>Resign</span></button>`}
      <button id="ga-back" title="Take back (⌘Z)" ${!busy && (g.moves.length || g.retry) ? '' : 'disabled'}>${ic('undo')}<span>Take back</span></button>
      <button id="ga-hint" title="Hint (⌘I)" ${canAct && userTurn() && !waiting ? '' : 'disabled'}>${ic('hint')}<span>Hint</span></button>
    </div>`;
  const $ = id => p.querySelector('#' + id);
  if ($('ga-new')) $('ga-new').onclick = () => command('new');
  if ($('ga-resign')) $('ga-resign').onclick = resign;
  $('ga-back').onclick = takeBack;
  $('ga-hint').onclick = hint;
  renderMoves();
  renderCoach({ status });
  renderTopbar(status);
}

// ---------------------------------------------------------------- the top bar

/** One or two words on where the game stands, for the status pill. */
function gameStatus(status) {
  if (g.over && walking) return ['Walk-through', ''];
  if (g.over && viewPly !== null) return [`Reviewing · move ${Math.floor(viewPly / 2) + 1}`, ''];
  if (g.over) {
    const won = (g.over.result === '1-0' && g.userColor === 'w') || (g.over.result === '0-1' && g.userColor === 'b');
    return g.over.result === '1/2-1/2' ? ['Draw', ''] : won ? ['You won', 'good'] : ['You lost', 'bad'];
  }
  if (walking) return ['Walk-through', ''];
  if (viewPly !== null) return ['Looking back', ''];
  if (status) return ['Coach is looking…', 'busy'];
  if (g.retry) return [g.retry.revealed ? 'Coach’s answer' : 'Find a better move', 'bad'];
  if (waiting) return ['Coach paused', 'bad'];
  if (busy && !userTurn()) return ['Thinking…', 'busy'];
  return [userTurn() ? 'Your move' : 'Computer’s move', 'go'];
}

function renderTopbar(status) {
  if (!g) return;
  const [word, tone] = gameStatus(status);
  const showEval = !!state.settings.show_eval;
  topbar({
    left: titlePill({ icon: ic('pawn'), title: 'vs Computer', sub: `${esc(levelName(g.level))} · You’re ${g.userColor === 'w' ? 'White' : 'Black'}` }),
    mid: `<div class="pillgroup">
        <button class="icon-btn" id="tb-flip" title="Flip board (⌘F)" aria-label="Flip board">${ic('flip')}</button>
        <button class="icon-btn ${showEval ? 'on' : ''}" id="tb-eval" title="Evaluation bar while playing: ${showEval ? 'on' : 'off'}" aria-label="Evaluation bar" aria-pressed="${showEval}">${ic('evalbar')}</button>
        <button class="icon-btn ${g.coach ? 'on' : ''}" id="tb-coach" title="${g.coach ? 'Coach is on: it pauses after mistakes' : 'Coach is off: you’ll see how you did after the game'}" aria-label="Coach" aria-pressed="${g.coach}">${ic('coach')}</button>
        <span class="sep"></span>
        <span class="status-pill" data-tone="${tone}">${esc(word)}</span>
      </div>`,
    right: `<div class="pillgroup">
        <button class="tb-btn" id="tb-new" title="New game (⌘N)">${ic('plus')}<span class="label">New game</span></button>
      </div>`,
  });
  const $ = id => document.getElementById(id);
  $('tb-flip').onclick = () => { board.flip(); updateEval(board.chess); };
  $('tb-eval').onclick = async () => { await saveSettings({ show_eval: !showEval }); renderTopbar(); updateEval(board.chess); };
  $('tb-coach').onclick = () => {
    g.coach = !g.coach; save();
    toast(g.coach ? 'Coach on: it pauses after mistakes.' : 'Coach off: you’ll see how you did after the game.');
    if (!g.coach && (waiting || g.retry)) { if (g.retry) playAfterRetry(g.retry.uci); else continueAfterMistake(); }
    else renderTopbar();
  };
  $('tb-new').onclick = () => command('new');
}

function renderMoves() {
  const box = el.querySelector('#moves');
  const sans = (() => { const c = new Chess(g.startFen); return g.moves.map(u => c.move(u).san); })();
  const cur = viewPly === null ? sans.length - 1 : viewPly;
  let html = '';
  sans.forEach((s, i) => {
    if (i % 2 === 0) html += `<span class="n">${i / 2 + 1}.</span>`;
    const j = g.judgments[i];
    const k = j && (j.firstTry || j).kind;
    const dot = ['blunder', 'mistake', 'inaccuracy'].includes(k) ? `<i class="dot ${k}" title="${j.firstTry ? 'Fixed after a ' + k : k}"></i>` : '';
    html += `<span class="m ${i === cur ? 'cur' : ''}" data-i="${i}">${esc(s)}${dot}</span>`;
  });
  if (sans.length % 2) html += '<span></span>';
  box.innerHTML = html;
  box.scrollTop = box.scrollHeight;
  box.onclick = e => {
    const m = e.target.closest('.m');
    if (!m || busy) return;
    const i = +m.dataset.i;
    viewPly = i === sans.length - 1 ? null : i;
    board.arrows([]);
    render();
  };
}

/** Give a card its spoken line, and say it the first time that moment appears (cards are redrawn often). */
let saidKey = null;
function speakCard(c, key, line) {
  c.dataset.say = line;
  if (key === saidKey) return;
  saidKey = key;
  queueMicrotask(() => autoSay(c));
}

function renderCoach({ status, hint, step } = {}) {
  const c = el.querySelector('#coach');
  c.className = 'card coachcard';
  if (hint) { c.innerHTML = `<div class="title">Hint${step ? ` ${Math.min(step, 3)} of 3` : ''}</div><p>${esc(hint)}</p>`; c.dataset.say = hint; queueMicrotask(() => autoSay(c)); return; }
  if (status) { c.innerHTML = `<div class="title"><span class="thinking">${thinkingShape()}</span> ${esc(status)}</div>`; return; }
  if (g.over && viewPly === null) return finishCard(c);
  if (viewPly !== null) {
    if (g.judgments[viewPly]) { showJudgment(viewPly, c); speakCard(c, 'j' + viewPly, c.dataset.say); }
    else c.innerHTML = `<div class="title">Looking back</div><p class="muted">The position after move ${Math.floor(viewPly / 2) + 1}.</p>`;
    const b = document.createElement('div');
    b.className = 'row'; b.style.marginTop = '10px';
    b.innerHTML = `<button id="rv-prev" title="Previous move (←)" aria-label="Previous move" ${viewPly <= 0 ? 'disabled' : ''}>${ic('prev')}</button>
      <button id="rv-next" title="Next move (→)" aria-label="Next move">${ic('next')}</button>
      <span class="muted small">Move ${Math.floor(viewPly / 2) + 1}${viewPly % 2 ? '…' : '.'} · ← → keys</span>
      <span class="spacer"></span>
      ${g.over && reviewKeys.includes(viewPly) ? `<button class="tonal" id="rv-nextkey">${reviewKeys.indexOf(viewPly) < reviewKeys.length - 1 ? 'Next key moment' : 'Done'} (${reviewKeys.indexOf(viewPly) + 1}/${reviewKeys.length})${ic('next', true)}</button>` : ''}
      <button id="live">${g.over ? ic('check') + 'Back to the summary' : ic('prev') + 'Back to the game'}</button>`;
    c.appendChild(b);
    b.querySelector('#live').onclick = () => { viewPly = null; board.arrows([]); render(); };
    b.querySelector('#rv-prev').onclick = () => stepReview(-1);
    b.querySelector('#rv-next').onclick = () => stepReview(1);
    const nk = b.querySelector('#rv-nextkey');
    if (nk) nk.onclick = () => {
      const k = reviewKeys.indexOf(viewPly) + 1;
      viewPly = k < reviewKeys.length ? reviewKeys[k] : null;
      if (viewPly === null) reviewKeys = [];
      board.arrows([]); render();
    };
    return;
  }
  if (g.retry) return retryCard(c);
  const last = g.moves.length - 1;
  const lastUser = userTurn() ? last - 1 : last;
  const j = g.judgments[lastUser];
  if (waiting && j) return showJudgment(lastUser, c, true);
  if (j) return showJudgment(lastUser, c);
  c.innerHTML = g.moves.length ? `<div class="title">${userTurn() ? 'Your move' : 'Computer’s move'}</div>`
    : `<div class="title">${g.userColor === 'w' ? 'Your move — you’re White' : 'You’re Black'}</div><p class="muted">Tip: develop your knights and bishops, take the centre, and castle early.</p>`;
}

/**
 * A good move that follows one of the strategy ideas (develop, centre, worst
 * piece, open files, trading when ahead) gets a word of praise on its card, and a
 * link to practise the idea. Each idea is praised at most twice a game.
 */
function notePraise(j, ply, fenBefore, m) {
  if (j.kind !== 'best' && j.kind !== 'good') return;
  const c = new Chess(fenBefore), mv = c.find(m.uci);
  const key = mv ? ideaOf(c, mv, ply) : null;
  if (!key) return;
  g.praised = g.praised || {};
  if ((g.praised[key] || 0) >= 2) return;
  g.praised[key] = (g.praised[key] || 0) + 1;
  j.praise = { key, text: strategyPraise(fenBefore, m.uci, key) };
}

function showJudgment(ply, c = el.querySelector('#coach'), deciding = false) {
  const j = g.judgments[ply];
  if (!j || !j.fen) return;
  if (j.firstTry) return foundCard(ply, c);
  const ex = explain(j.fen, g.moves[ply], j);
  c.className = 'card coachcard ' + j.kind;
  const bad = isBad(j) || j.kind === 'inaccuracy';
  c.dataset.say = (ex.say || ex.text || '') + (deciding && bad ? ' Want to try again?' : '');
  if (deciding) queueMicrotask(() => autoSay(c));   // a fresh mistake: a quick heads-up
  c.innerHTML = `<div class="title"><span class="tag ${j.kind}">${esc(ex.title)}</span> ${esc(ex.played)}</div>
    ${bad ? `<p class="headline">${esc(ex.headline)}</p>
      ${reasonsHTML(ex.reasons)}
      <p class="better"><span class="tag best">Instead</span> <b>${esc(ex.best)}</b>${ex.bestWhy ? ': ' + esc(ex.bestWhy) : ''}</p>
      ${ex.rule ? `<p class="rule">${ic('hint')}<span><b>Remember:</b> ${esc(ex.rule)}</span></p>` : ''}`
    : `<p>${esc(ex.text)}</p>
      ${j.praise && j.praise.text ? `<p class="praise">${STRATEGY[j.praise.key].icon}<span>${sqText(j.praise.text)} <a class="no-say" href="#puzzles/path/${j.praise.key}" title="${esc(STRATEGY[j.praise.key].name)}">Practise this idea</a></span></p>` : ''}`}
    ${j.saved ? '<p class="muted small no-say">Saved to your puzzles, so you can practise it later.</p>' : ''}
    <div class="row" style="margin-top:12px">
      ${bad ? '<button class="tonal" id="walk">' + ic('play') + 'Walk me through it</button>' : ''}
      ${deciding ? `<button class="primary" id="retry">${ic('undo')}Take back and try again</button>
        <button class="ghost" id="cont">${ic('play')}Keep playing</button>` : ''}
    </div>`;
  bindMore(c);
  if (bad) c.querySelector('#walk').onclick = () => startWalk(j, g.moves[ply]);
  if (deciding) {
    c.querySelector('#retry').onclick = takeBack;
    c.querySelector('#cont').onclick = continueAfterMistake;
    // On the board: the answer you allowed (red) and the piece it goes after.
    if (ex.threat) {
      board.arrows([{ from: ex.threat.from, to: ex.threat.to, kind: 'bad' }]);
      board.setMarks(ex.target !== null ? { [ex.target]: 'bad' } : {});
    }
  }
}

// The coach's reasons: the main one, and the rest behind "More" (remembered while you play).
let allReasons = false;
function reasonsHTML(rs) {
  const extra = rs.length - 1;
  return `<ul class="reasons ${allReasons ? 'open' : ''}">${rs.map((r, i) => `<li class="${i ? 'extra' : ''}">${sqText(r)}</li>`).join('')}</ul>`
    + (extra > 0 ? `<button class="ghost more-btn">${allReasons ? 'Less' : `More (${extra})`}</button>` : '');
}
function bindMore(c) {
  const b = c.querySelector('.more-btn');
  if (!b) return;
  b.onclick = () => {
    allReasons = !allReasons;
    c.querySelector('.reasons').classList.toggle('open', allReasons);
    b.textContent = allReasons ? 'Less' : `More (${c.querySelectorAll('.reasons .extra').length})`;
  };
}

// ---------------------------------------------------------------- try it yourself

const TEASER = {
  hanging: 'It leaves something of yours undefended.',
  tactic: 'It walks into a tactic.',
  missed: 'You missed a chance to win material.',
  mate: 'Watch out — checkmate is in the air.',
  opening: 'It breaks one of the opening rules.',
  king: 'It puts your king in danger.',
  position: 'There’s a clearly better move here.',
};

function retryCard(c) {
  const r = g.retry, j = r.j, ex = explain(j.fen, r.uci, j);
  c.className = 'card coachcard ' + j.kind;
  if (r.revealed) {
    // The answer: your move in red, the better one in green, then the full explanation.
    board.arrows([{ from: r.uci.slice(0, 2), to: r.uci.slice(2, 4), kind: 'bad' }, { from: j.best_uci.slice(0, 2), to: j.best_uci.slice(2, 4), kind: 'best' }]);
    board.setMarks(ex.target !== null ? { [ex.target]: 'bad' } : {});
    c.innerHTML = `<div class="title"><span class="tag ${j.kind}">${esc(ex.title)}</span> ${esc(r.san)}</div>
      <p class="headline">${esc(ex.headline)}</p>
      ${reasonsHTML(ex.reasons)}
      <p class="better"><span class="tag best">Better</span> <b>${esc(ex.best)}</b>${ex.bestWhy ? ' — ' + esc(ex.bestWhy) : ''}</p>
      ${j.saved ? '<p class="muted small">Saved to your puzzles, so you can practise it later.</p>' : ''}
      <div class="row" style="margin-top:12px">
        <button class="primary" id="playbest">${ic('check')}Play ${esc(ex.best)}</button>
        <button class="tonal" id="walk">${ic('play')}Walk me through it</button>
        <button class="ghost" id="keep">${ic('check')}Keep ${esc(r.san)}</button>
      </div>`;
    bindMore(c);
    c.querySelector('#playbest').onclick = () => playAfterRetry(j.best_uci);
    c.querySelector('#walk').onclick = () => startWalk(j, r.uci);
    c.querySelector('#keep').onclick = () => playAfterRetry(r.uci);
    speakCard(c, `retry-shown|${g.moves.length}|${r.uci}`, `Here’s the answer. The better move is ${ex.best}. Walk through it if you want to see why.`);
    return;
  }
  // Still looking: say what kind of problem it is, offer clues, keep the answer back.
  const clues = [];
  if (r.clue >= 1) {
    // (After a capture the square still holds their piece in this position, so only name it if it's yours.)
    const onSq = ex.target !== null ? new Chess(j.fen).board[ex.target] : null;
    const here = onSq && (onSq === onSq.toUpperCase()) === (g.userColor === 'w') ? onSq : null;
    let clue;
    if (ex.target !== null && here) clue = `Look at your ${({ p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' })[here.toLowerCase()]} on ${'abcdefgh'[ex.target % 8]}${8 - Math.floor(ex.target / 8)}. Count how many pieces attack it and how many defend it.`;
    else if (ex.target !== null) clue = `Where you put your piece, it can be taken. Find a safer move.`;
    else if (ex.theme === 'opening' || ex.theme === 'king') clue = ex.reasons[ex.reasons.length - 1];
    else if (ex.theme === 'tactic' && ex.threat) clue = 'Look at what your opponent could do after your move — their checks, captures and attacks.';
    else if (ex.theme === 'missed') clue = 'Look for a capture or an attack of your own.';
    else clue = 'Look for a move that improves your worst piece or stops your opponent’s plan.';
    clues.push(clue);
    if (ex.target !== null && here) board.setMarks({ [ex.target]: 'hint' });
  }
  if (r.clue >= 2) {
    clues.push(hintText(j.fen, j.best_uci));
    board.setMarks({ [ex.target ?? -1]: 'hint', [ 'abcdefgh'.indexOf(j.best_uci[0]) + (8 - +j.best_uci[1]) * 8 ]: 'good' });
  }
  c.innerHTML = `<div class="title"><span class="tag ${j.kind}">${esc(ex.title)}</span> ${esc(r.san)}</div>
    <p><b>${esc(TEASER[ex.theme] || TEASER.position)}</b> I’ve taken it back — can you find a better move?</p>
    ${r.last ? (r.last.why ? `<div class="why-not">
        <p class="why-head">${ic('flag')}${esc(r.last.why.headline)}</p>
        <ul class="reasons open">${r.last.why.reasons.map(x => `<li>${sqText(x)}</li>`).join('')}</ul>
        <div class="row"><button id="show-try">${ic('play')}Show what happens</button><span class="muted small">Then find a better move — one more try.</span></div>
      </div>` : `<p style="color:var(--q-blunder)">Not quite — ${esc(r.last.san)} isn’t it either. One more try.</p>`) : ''}
    ${clues.map(x => `<div class="note" style="min-height:0;margin-top:8px">💡 ${esc(x)}</div>`).join('')}
    <div class="row" style="margin-top:12px">
      ${r.clue < 2 ? `<button class="tonal" id="clue">${ic('hint')}${r.clue ? 'Another clue' : 'Give me a clue'}</button>` : ''}
      <button id="reveal">${ic('eye')}Show me the answer</button>
      <button class="ghost" id="keep">${ic('check')}Keep ${esc(r.san)}</button>
    </div>`;
  const cl = c.querySelector('#clue');
  if (cl) cl.onclick = retryClue;
  const st = c.querySelector('#show-try');
  if (st) st.onclick = () => showTry(r.last);
  c.querySelector('#reveal').onclick = () => { r.revealed = true; save(); render(); };
  c.querySelector('#keep').onclick = () => playAfterRetry(r.uci);
  // The voice: why it's been taken back, then each clue, or why the next try failed too.
  const newClue = r.clue > (r.saidClue || 0);
  r.saidClue = r.clue;
  const line = newClue ? clues[clues.length - 1]
    : r.last ? `${(r.last.why && (r.last.why.say || r.last.why.headline)) || `Not quite, ${r.last.san} isn’t it either.`} One more try.`
    : `${TEASER[ex.theme] || TEASER.position} I’ve taken it back. Can you find a better move?`;
  speakCard(c, `retry|${g.moves.length}|${r.uci}|${r.clue}|${r.last ? r.last.uci : ''}`, line);
}

/** Play your wrong try and the opponent's answer on the board, then put the position back. */
async function showTry(last) {
  const id = epoch, x = new Chess(last.fen), line = [last.uci, ...(last.replyPv || []).slice(0, 3)];
  const steps = walk(last.fen, line, g.userColor);
  busy = true;
  board.arrows([]); board.setMarks({});
  for (let k = 0; k < line.length; k++) {
    const m = x.move(line[k]);
    if (!m) break;
    board.set(x, { lastMove: m, movable: null });
    if (state.settings.speech_auto && steps[k]) await narrate(steps[k].say);
    else await new Promise(res => setTimeout(res, 800));
    if (id !== epoch) return;
  }
  await new Promise(res => setTimeout(res, 600));
  if (id !== epoch) return;
  busy = false;
  render();
}

/** You found a better move after a mistake (or played the one the coach showed). */
function foundCard(ply, c) {
  const j = g.judgments[ply], f = j.firstTry, ex = explain(f.fen, f.uci, f);
  const san = new Chess(j.fen).move(g.moves[ply])?.san || '';
  c.className = 'card coachcard best';
  c.innerHTML = `<div class="title"><span class="tag best">${j.shown ? 'Better move' : 'Found it!'}</span> ${esc(san)}</div>
    <p>${j.shown ? `You played the better move instead of ${esc(f.san)}.` : `Well spotted — much better than ${esc(f.san)}${ex.bestWhy && g.moves[ply] === f.best_uci ? ': ' + esc(ex.bestWhy) : ''}.`}</p>
    <p class="muted small">Your first try, ${esc(f.san)}, ${({ blunder: 'was a blunder', mistake: 'was a mistake' })[f.kind] || 'wasn’t the best'}: ${esc(ex.reasons[0] || '')}</p>
    <div class="row" style="margin-top:10px"><button class="tonal" id="walk">${ic('play')}Why was ${esc(f.san)} bad?</button></div>`;
  c.querySelector('#walk').onclick = () => startWalk(f, f.uci);
  speakCard(c, 'j' + ply, j.shown ? 'Good. That’s the better move.' : pick(['Well spotted!', 'That’s it, much better.', 'Yes, you found it.'], f.uci));
}

// ---------------------------------------------------------------- walk me through it

function startWalk(j, uci) {
  const me = g.userColor;
  walking = {
    j, uci, tab: 'bad', i: 0,
    steps: {
      bad: walk(j.fen, [uci, ...(j.reply_pv || []).slice(0, 5)], me),
      best: walk(j.fen, (j.best_pv || []).slice(0, 6), me, 8, true),
    },
  };
  // Your move's own note: why it was a problem before the answer even comes.
  const ex = explain(j.fen, uci, j), first = walking.steps.bad[0];
  const why = ex.reasons.find(r => /attacked|castling|second time|queen out|edge|nothing defends/.test(r));
  if (first) {
    first.note = `You play ${ex.played}.${why ? ' ' + why : ''}`;
    first.say = `Let’s see what goes wrong. You played ${ex.played}.${why ? ' ' + why : ''}${walking.steps.bad.storyEnd === 0 && walking.steps.bad.result ? ' ' + walking.steps.bad.result : ''}`;
  }
  showWalk(0);
  if (state.settings.speech_auto) walkPlay();   // with the voice on, it tells the story by itself
}

/** What the coach says at the current step of the walk-through. */
function walkLine() {
  const w = walking, step = w.steps[w.tab][w.i];
  if (step) return step.say;
  const ex = explain(w.j.fen, w.uci, w.j);
  return w.tab === 'bad' ? `Here’s the position before you played ${ex.played}.` : `Now the better move: ${ex.best}. Here’s how it goes.`;
}

/** Go to a step by hand: stops any narration and says just that step. */
function walkTo(i) {
  if (!walking) return;
  walking.auto = false;
  walking.run = (walking.run || 0) + 1;
  showWalk(i);
  if (state.settings.speech_auto) say(walkLine()); else stopSpeech();
}

/** Narrate: what goes wrong, then the better move, moving the board as each line is said. */
async function walkPlay() {
  const w = walking;
  if (!w) return;
  const run = w.run = (w.run || 0) + 1, at = location.hash;
  const live = () => walking === w && w.run === run && location.hash === at;
  const end = () => w.steps[w.tab].storyEnd;
  w.auto = true;
  showWalk(w.i >= end() ? (w.tab === 'bad' ? 0 : -1) : w.i);
  for (;;) {
    const next = w.steps[w.tab][w.i + 1];
    if (next) prefetch(next.say);
    await narrate(walkLine());
    if (!live()) return;
    await new Promise(r => setTimeout(r, 400));
    if (!live()) return;
    if (w.i < end()) showWalk(w.i + 1);
    else if (w.tab === 'bad' && w.steps.best.length) { w.tab = 'best'; showWalk(-1); }
    else break;
  }
  w.auto = false;
  showWalk(w.i);
}

function walkPause() {
  if (!walking) return;
  walking.auto = false;
  walking.run++;
  stopSpeech();
  showWalk(walking.i);
}

function showWalk(i) {
  if (!walking) return;
  const steps = walking.steps[walking.tab];
  walking.i = Math.max(-1, Math.min(steps.length - 1, i));
  const j = walking.j, ex = explain(j.fen, walking.uci, j);
  const step = walking.i >= 0 ? steps[walking.i] : null;
  // The board: the position after this step, the move just played highlighted,
  // and an arrow showing what comes next.
  const c = new Chess(step ? step.fen : j.fen);
  board.set(c, { lastMove: step ? step.move : null, movable: null });
  updateEval(c);
  renderTopbar();
  const next = steps[walking.i + 1];
  board.arrows(next ? [{ from: next.move.from, to: next.move.to, kind: walking.tab === 'best' ? 'best' : next.mine ? 'line' : 'bad' }] : []);
  board.setMarks(walking.tab === 'bad' && ex.target !== null && walking.i <= 0 ? { [ex.target]: 'bad' } : {});

  const card = el.querySelector('#coach');
  card.className = 'card coachcard ' + (walking.tab === 'best' ? 'best' : j.kind);
  const note = step ? step.note : walking.tab === 'bad'
    ? `The position before your move. You played ${ex.played}; next you’ll see what it allows.`
    : `The position before your move. ${ex.best} was better${ex.bestWhy ? ' — ' + ex.bestWhy : ''}.`;
  card.innerHTML = `<div class="title">Walk through · ${esc(ex.played)}</div>
    <div class="seg" style="margin-bottom:12px">
      <button data-tab="bad" class="${walking.tab === 'bad' ? 'on' : ''}">What goes wrong</button>
      <button data-tab="best" class="${walking.tab === 'best' ? 'on' : ''}">The better move</button>
    </div>
    <div class="note walk-note">${sqText(note)}</div>
    <div class="steps">
      <button class="step ${walking.i === -1 ? 'cur' : ''}" data-i="-1">Start</button>
      ${steps.map((st, k) => `<button class="step ${k === walking.i ? 'cur' : ''} ${st.mine ? 'mine' : ''}" data-i="${k}">${esc(st.label)}</button>`).join('')}
    </div>
    <div class="row" style="margin-top:12px">
      <button id="wprev" ${walking.i <= -1 ? 'disabled' : ''}>${ic('prev')}Back</button>
      <button class="primary" id="wnext" ${walking.i >= steps.length - 1 ? 'disabled' : ''}>Next${ic('next', true)}</button>
      <button class="tonal" id="wplay">${ic(walking.auto ? 'pause' : 'play')}${walking.auto ? 'Pause' : 'Narrate'}</button>
      <span class="spacer"></span>
      <span class="muted small">← → keys</span>
      <button class="ghost" id="wdone">${ic('check')}Done</button>
    </div>`;
  card.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { walking.tab = b.dataset.tab; walkTo(walking.tab === 'bad' ? 0 : -1); });
  card.querySelectorAll('.step').forEach(b => b.onclick = () => walkTo(+b.dataset.i));
  card.querySelector('#wprev').onclick = () => walkTo(walking.i - 1);
  card.querySelector('#wnext').onclick = () => walkTo(walking.i + 1);
  card.querySelector('#wplay').onclick = () => (walking.auto ? walkPause() : walkPlay());
  card.querySelector('#wdone').onclick = endWalk;
  card.dataset.say = walkLine();
}

function endWalk() {
  if (!walking) return;
  walking.run = (walking.run || 0) + 1;
  stopSpeech();
  board.arrows([]);
  board.setMarks({});
  render();
}

// ---------------------------------------------------------------- the end

const REASONS = { checkmate: 'by checkmate', resignation: 'by resignation' };

async function finish() {
  busy = false; waiting = false;
  render();
  if (g.saved) return;
  const counts = { blunder: 0, mistake: 0, inaccuracy: 0 };
  const losses = [];
  for (const x of Object.values(g.judgments)) { const j = x.firstTry || x; if (counts[j.kind] !== undefined) counts[j.kind]++; losses.push(j.drop || 0); }
  const you = 'You', comp = 'Computer (' + levelName(g.level) + ')';
  try {
    const res = await api('games', {
      white: g.userColor === 'w' ? you : comp, black: g.userColor === 'w' ? comp : you,
      user_color: g.userColor === 'w' ? 'white' : 'black', result: g.over.result, level: g.level,
      pgn: chess.pgn({ Event: 'Chess Coach', White: g.userColor === 'w' ? you : comp, Black: g.userColor === 'w' ? comp : you, Result: g.over.result }),
      start_fen: g.startFen, moves: g.moves, blunders: counts.blunder, mistakes: counts.mistake, inaccuracies: counts.inaccuracy, losses,
    });
    showXp(res);
    if (res.new_level) {
      setTimeout(() => toast(`New rung on the ladder: ${levelName(g.level)} beaten! +50 XP`, 4000), 1200);
      const card = el.querySelector('.review .rv-stats'), L = res.ladder;
      if (card && L) card.insertAdjacentHTML('afterend', `<div class="note rv-ladder">${ic('medal')}<div><b>You climbed the ladder to level ${L.best}.</b>
        ${L.next ? `Next up: level ${L.next} (${esc(L.rungs[L.next - 1].rating)}).` : 'That’s the top. Every level beaten!'}</div></div>`);
    }
    g.saved = true;
    save();
  } catch (e) { toast('Couldn’t save the game: ' + e.message); }
}

/** Step one move back or forward while reviewing (past the last move = the summary). */
function stepReview(d) {
  const last = g.moves.length - 1;
  let i = viewPly === null ? last + 1 : viewPly;
  i = Math.max(0, Math.min(last + 1, i + d));
  viewPly = i > last ? null : i;
  board.arrows([]);
  render();
  const cur = el.querySelector('.moves .m.cur');
  if (cur) cur.scrollIntoView({ block: 'nearest' });
}

const eff = j => j.firstTry || j;   // a mistake you then fixed still counts as the mistake
const PHASE_NAMES = { opening: 'Opening', middlegame: 'Middlegame', endgame: 'Endgame' };

/** Which part of the game a position is in: the first 12 moves, few pieces left, or between. */
function phaseOf(fen, ply) {
  if (ply < 24) return 'opening';
  const pieces = fen.split(' ')[0].replace(/[^nbrqNBRQ]/g, '').length;
  return pieces <= 6 ? 'endgame' : 'middlegame';
}

/** White's winning chances (0–100) after each move, from the coach's notes on your moves. */
function evalSeries() {
  const pts = [];
  const me = g.userColor;
  for (const [k, j] of Object.entries(g.judgments)) {
    const i = +k;
    const toWhite = sc => (me === 'w' ? winChance(sc) : 100 - winChance(sc));
    if (j.before) pts.push([i, toWhite(j.before)]);        // the position before your move (after theirs)
    if (j.after) pts.push([i + 1, toWhite(j.after)]);      // after your move
  }
  pts.sort((a, b) => a[0] - b[0]);
  return pts;
}

/** The evaluation graph: white's share above the middle line, a dot on each mistake. Click to jump. */
function evalGraph(bad) {
  const pts = evalSeries(), n = Math.max(g.moves.length, 1);
  if (pts.length < 2) return '';
  const W = 600, H = 90, x = i => (i / n) * W, y = w => H - (w / 100) * H;
  const line = pts.map(([i, w], k) => `${k ? 'L' : 'M'}${x(i).toFixed(1)},${y(w).toFixed(1)}`).join(' ');
  const area = `${line} L${x(pts[pts.length - 1][0]).toFixed(1)},${H} L${x(pts[0][0]).toFixed(1)},${H} Z`;
  const dots = bad.map(([i, j]) => {
    const p = pts.find(q => q[0] === i + 1) || pts.find(q => q[0] === i);
    return p ? `<circle class="gdot ${eff(j).kind}" cx="${x(i + 1).toFixed(1)}" cy="${y(p[1]).toFixed(1)}" r="5.5"><title>${Math.floor(i / 2) + 1}. ${eff(j).kind}</title></circle>` : '';
  }).join('');
  return `<div class="evalgraph" title="Click to see that move">
      <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><rect class="gbg" width="${W}" height="${H}"/><path class="garea" d="${area}"/>
        <line class="gmid" x1="0" y1="${H / 2}" x2="${W}" y2="${H / 2}"/><path class="gline" d="${line}"/>${dots}</svg>
      <div class="glabels"><span>Start</span><span>Move ${Math.ceil(n / 2)}</span></div>
    </div>`;
}

function finishCard(c) {
  const o = g.over, won = (o.result === '1-0' && g.userColor === 'w') || (o.result === '0-1' && g.userColor === 'b');
  const draw = o.result === '1/2-1/2';
  const js = Object.entries(g.judgments).map(([i, j]) => [+i, j]);
  const bad = js.filter(([, j]) => ['blunder', 'mistake', 'inaccuracy'].includes(eff(j).kind));
  const count = k => bad.filter(([, j]) => eff(j).kind === k).length;
  const fixed = bad.filter(([, j]) => j.firstTry && !j.shown).length;
  const losses = js.map(([, j]) => eff(j).drop || 0);
  const acc = losses.length ? Math.round(losses.map(d => Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * d) - 3.1669))).reduce((a, b) => a + b, 0) / losses.length) : null;
  const explainOf = ([i, j]) => explain(eff(j).fen, eff(j).uci || g.moves[i], eff(j));
  const label = i => `${Math.floor(i / 2) + 1}${i % 2 ? '…' : '.'}`;

  // The three moves that cost the most.
  const key = bad.filter(([, j]) => eff(j).kind !== 'inaccuracy').sort((a, b) => (eff(b[1]).drop || 0) - (eff(a[1]).drop || 0)).slice(0, 3)
    .sort((a, b) => a[0] - b[0]);
  // This game's lesson: the kind of mistake that cost the most (winning chances lost, added up),
  // and the one move of that kind that hurt most.
  const themes = {};
  for (const b of bad) {
    const [i, j] = b;
    if (eff(j).kind === 'inaccuracy') continue;
    const t = themeOf(eff(j).fen, eff(j).uci || g.moves[i], eff(j)), th = themes[t] = themes[t] || { n: 0, cost: 0, items: [] };
    th.n++; th.cost += eff(j).drop || 0; th.items.push(b);
  }
  const top = Object.entries(themes).sort((a, b) => b[1].cost - a[1].cost)[0];
  const worst = top && top[1].items.slice().sort((a, b) => (eff(b[1]).drop || 0) - (eff(a[1]).drop || 0))[0];
  const worstEx = worst && explainOf(worst);
  // A nudge to change level.
  const nudge = won && acc >= 80 && g.level < 9 ? { level: g.level + 1, text: 'That was comfortable — try a stronger opponent.' }
    : !won && !draw && (acc ?? 100) < 60 && g.level > 1 ? { level: g.level - 1, text: 'A slightly easier opponent will let you practise without being overwhelmed.' } : null;

  const row = ([i, j], withReason) => {
    const ex = explainOf([i, j]);
    return `<div class="item rv-item" data-i="${i}">
        <span class="tag ${eff(j).kind}">${eff(j).kind}</span>
        <div class="grow"><b>${label(i)} ${esc(ex.played)}</b> <span class="muted">— better ${esc(ex.best)}</span>
          ${withReason && ex.reasons[0] ? `<div class="small muted rv-reason">${esc(ex.reasons[0])}</div>` : ''}</div>
        ${j.firstTry && !j.shown ? `<span class="fixed" title="You found a better move after this mistake">${ic('check')}</span>` : ''}
        ${withReason ? `<button class="ghost rv-walk" data-i="${i}" title="Walk me through it">${ic('play')}</button>` : ''}
      </div>`;
  };
  const byPhase = {};
  for (const b of bad) (byPhase[phaseOf(eff(b[1]).fen, b[0])] = byPhase[phaseOf(eff(b[1]).fen, b[0])] || []).push(b);

  c.className = 'card coachcard review ' + (won ? 'best' : draw ? 'inaccuracy' : 'blunder');
  c.innerHTML = `<div class="title">${won ? 'You won' : draw ? 'Draw' : 'You lost'} <span class="muted rv-why">${REASONS[o.reason] || esc(o.reason)}</span></div>
    <div class="rv-stats">
      ${acc !== null ? `<div><b>${acc}%</b><span>accuracy</span></div>` : ''}
      <div><b class="q-blunder">${count('blunder')}</b><span>blunders</span></div>
      <div><b class="q-mistake">${count('mistake')}</b><span>mistakes</span></div>
      <div><b class="q-inacc">${count('inaccuracy')}</b><span>inaccuracies</span></div>
      ${fixed ? `<div><b class="q-good">${fixed}</b><span>fixed</span></div>` : ''}
    </div>
    ${evalGraph(bad)}
    ${top ? `<div class="note rv-lesson">
      <p class="rv-lesson-k">This game’s lesson</p>
      <h3>${esc(THEMES[top[0]].name)}</h3>
      <p class="small muted">${top[1].n > 1 ? `It happened ${top[1].n} times and cost you more than anything else.` : 'One move of this kind cost you more than anything else.'}</p>
      <button class="rv-moment" data-i="${worst[0]}" title="See this move on the board">
        <span class="tag ${eff(worst[1]).kind}">${label(worst[0])} ${esc(worstEx.played)}</span>
        <span>${esc(worstEx.reasons[0] || `Better was ${worstEx.best}.`)}</span></button>
      <p class="rule">${ic('hint')}<span><b>Remember:</b> ${esc(worstEx.rule || THEMES[top[0]].tip)}</span></p>
      <div class="row"><button class="primary" id="rv-practise">${ic('target')}Practise this lesson</button>
        ${top[0] === 'hanging' || top[0] === 'tactic' ? `<a class="btn" href="#puzzles/check">${ic('shield')}Is it safe?</a>` : ''}</div></div>` : ''}
    ${key.length ? `<h3 class="rv-h">Key moments</h3><div class="list">${key.map(k => row(k, true)).join('')}</div>` : '<p>No real mistakes — well played!</p>'}
    ${bad.length > key.length ? `<details class="rv-all"><summary>Show all ${bad.length}</summary>
      ${Object.keys(PHASE_NAMES).filter(ph => byPhase[ph]).map(ph => `<h4>${PHASE_NAMES[ph]} <span class="muted">${byPhase[ph].length}</span></h4>
        <div class="list">${byPhase[ph].map(b => row(b, false)).join('')}</div>`).join('')}</details>` : ''}
    ${nudge ? `<p class="small muted" style="margin-top:12px">${esc(nudge.text)}</p>` : ''}
    <div class="row rv-actions">
      ${bad.length ? `<button class="tonal" id="rv-review">${ic('play')}Review key moments</button>` : ''}
      <button id="rv-rematch">${ic('repeat')}Rematch</button>
      ${nudge ? `<button id="rv-level">${ic(nudge.level > g.level ? 'next' : 'prev')}Play level ${nudge.level}</button>` : ''}
    </div>`;
  c.querySelectorAll('.rv-item').forEach(it => it.onclick = e => { if (e.target.closest('.rv-walk')) return; viewPly = +it.dataset.i; render(); });
  c.querySelectorAll('.rv-walk').forEach(b => b.onclick = () => { const i = +b.dataset.i, j = g.judgments[i]; startWalk(eff(j), eff(j).uci || g.moves[i]); });
  const graph = c.querySelector('.evalgraph svg');
  if (graph) graph.onclick = e => {
    const r = graph.getBoundingClientRect();
    const ply = Math.round((e.clientX - r.left) / r.width * g.moves.length) - 1;
    viewPly = Math.max(0, Math.min(g.moves.length - 1, ply)); render();
  };
  const mo = c.querySelector('.rv-moment');
  if (mo) mo.onclick = () => { viewPly = +mo.dataset.i; render(); };
  const pr = c.querySelector('#rv-practise');
  if (pr) pr.onclick = () => {
    // The practice set (puzzles.js, #puzzles/after): this game's mistakes of that kind first, the costliest first.
    const fens = top[1].items.slice().sort((a, b) => (eff(b[1]).drop || 0) - (eff(a[1]).drop || 0)).map(([, j]) => eff(j).fen);
    try { sessionStorage.setItem('cc-after', JSON.stringify({ theme: top[0], fens })); } catch (e) { /* the set falls back to the theme */ }
    location.hash = '#puzzles/after/' + top[0];
  };
  const rv = c.querySelector('#rv-review');
  if (rv) rv.onclick = () => { reviewKeys = key.map(k => k[0]); reviewAt = 0; viewPly = reviewKeys[0] ?? null; render(); };
  c.querySelector('#rv-rematch').onclick = () => rematch(g.level);
  const lv = c.querySelector('#rv-level');
  if (lv) lv.onclick = () => rematch(nudge.level);
}

let reviewKeys = [], reviewAt = 0;   // "Review key moments": the plies to visit, in order

/** A new game at `level`, same colour choice as this one. */
function rematch(level) {
  const side = g.userColor;
  saveSettings({ level });
  epoch++;
  g = { id: Date.now(), startFen: START, moves: [], userColor: side, level, coach: g.coach, judgments: {}, over: null, saved: false };
  save(); rebuild(); viewPly = null; board.setOrientation(side); board.arrows([]); render(); resume();
}

/** Menu commands from the Mac app (Game menu). */
export function command(name) {
  if (!g) { if (name === 'new') return; return; }
  if (name === 'hint') hint();
  else if (name === 'takeback') takeBack();
  else if (name === 'flip') { board.flip(); updateEval(board.chess); }
  else if (name === 'resign') resign();
  else if (name === 'new') {
    if (!g.over && g.moves.length && !confirm('Start a new game? This one will be left unfinished.')) return;
    epoch++; localStorage.removeItem(KEY); g = null; viewPly = null; setup();
  }
}

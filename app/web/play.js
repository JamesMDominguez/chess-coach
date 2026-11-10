// Play against the coach: the computer at your level, with feedback on every move.
import { Chess, START, sqIndex } from './chess.js';
import { Board } from './board.js';
import { api, state, saveSettings, esc, toast } from './app.js';
import { explain, hintText, walk } from './coach.js';

const KEY = 'cc-game';
let g = null;          // the game: {id, startFen, moves, userColor, level, coach, judgments, over, saved}
let epoch = 0;
let walking = null;   // the "Walk me through it" view: {ply, tab: 'bad'|'best', i, steps: {bad, best}}   // bumped whenever earlier async replies should be ignored
let chess, board, el, busy = false, waiting = false, viewPly = null, hintStep = 0, hintMove = null;

const save = () => localStorage.setItem(KEY, JSON.stringify(g));
const userTurn = () => chess.turn === g.userColor;
const levelName = l => { const x = state.settings.levels[l - 1]; return x ? `${x.name} (${x.rating})` : 'Level ' + l; };

export async function show(root) {
  el = root;
  try { g = JSON.parse(localStorage.getItem(KEY)); } catch (e) { g = null; }
  el.innerHTML = `<div class="page"><div class="arena">
      <div>
        <div class="who" id="top" style="margin-bottom:8px"></div>
        <div id="board"></div>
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
  if (!walking || (e.target.closest && e.target.closest('input, select, textarea, .menu'))) return;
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
  el.querySelector('#top').innerHTML = '';
  el.querySelector('#bottom').innerHTML = '';
  const s = state.settings;
  el.querySelector('#panel').innerHTML = `<div class="card">
      <h2>New game</h2>
      <p class="muted">Play the computer at your level. The coach checks every move you make and stops you when you make a mistake, so you can see why and try again.</p>
      <label class="field" style="margin:14px 0">Play as
        <div class="seg" id="color">
          ${['white', 'random', 'black'].map(c => `<button data-c="${c}" class="${s.color === c ? 'on' : ''}">${c[0].toUpperCase() + c.slice(1)}</button>`).join('')}
        </div></label>
      <label class="field" style="margin-bottom:14px">Opponent
        <select id="level">${s.levels.map((l, i) => `<option value="${i + 1}" ${s.level == i + 1 ? 'selected' : ''}>${l.name} · ${l.rating}</option>`).join('')}</select>
        <span class="muted small">Ratings are rough. If you win easily, go up a level.</span></label>
      <label class="row" style="margin-bottom:18px"><input type="checkbox" id="coach" ${s.coach !== false ? 'checked' : ''}> Coach me during the game (pause on mistakes)</label>
      <button class="primary" id="start">Start game</button>
    </div>`;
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
  let j = null;
  try {
    j = await api('judge', { fen: fenBefore, uci: m.uci, san: m.san, fen_after: chess.fen(), mated: chess.isCheckmate() });
  } catch (e) { toast('The coach couldn’t check that move: ' + e.message); }
  if (id !== epoch) return;
  if (j && j.kind !== 'none') { j.fen = fenBefore; g.judgments[ply] = j; save(); }
  busy = false;
  if (out) { g.over = out; save(); finish(); return; }
  if (g.coach && isBad(j)) { waiting = true; render(); return; }
  render();
  engineMove();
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
  if (busy || !g.moves.length) return;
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
  if (hintStep === 1) { board.setMarks({ [from]: 'hint' }); renderCoach({ hint: hintText(chess.fen(), hintMove) }); }
  else { board.arrows([{ from: hintMove.slice(0, 2), to: hintMove.slice(2, 4), kind: 'hint' }]); renderCoach({ hint: 'The coach would play this move.' }); }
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
  const before = viewPly !== null && g.judgments[viewPly] && g.judgments[viewPly].kind !== 'best' && g.judgments[viewPly].kind !== 'good';
  const upto = viewPly === null ? g.moves.length : before ? viewPly : viewPly + 1;
  const c = viewPly === null ? chess : (() => { const x = new Chess(g.startFen); g.moves.slice(0, upto).forEach(u => x.move(u)); return x; })();
  const hist = c.history, last = hist.length ? hist[hist.length - 1].move : null;
  if (before) {
    const j = g.judgments[viewPly], u = g.moves[viewPly];
    board.arrows([{ from: u.slice(0, 2), to: u.slice(2, 4), kind: 'bad' }, { from: j.best_uci.slice(0, 2), to: j.best_uci.slice(2, 4), kind: 'best' }]);
  } else if (viewPly !== null) board.arrows([]);
  const movable = (!busy && !waiting && !g.over && viewPly === null && userTurn()) ? g.userColor : null;
  board.set(c, { lastMove: last, movable });
  const thinking = busy && !userTurn() && !status ? ' <span class="thinking"><i></i><i></i><i></i></span>' : '';
  const you = `<span>You</span><span class="muted">${g.userColor === 'w' ? 'White' : 'Black'}</span>`;
  const them = `<span>Computer</span><span class="muted">${esc(levelName(g.level))}</span>${thinking}`;
  el.querySelector('#top').innerHTML = them;
  el.querySelector('#bottom').innerHTML = you;
  renderPanel(status);
}

function renderPanel(status) {
  const p = el.querySelector('#panel');
  p.innerHTML = `<div class="card coachcard" id="coach"></div>
    <div class="row">
      <button id="hint" ${g.over ? 'disabled' : ''}>Hint</button>
      <button id="back" ${g.moves.length ? '' : 'disabled'}>Take back</button>
      <button id="flip">Flip board</button>
      <span style="flex:1"></span>
      ${g.over ? '<button class="primary" id="new">New game</button>' : '<button id="resign">Resign</button>'}
    </div>
    <div class="moves" id="moves"></div>
    <div class="muted small">${g.coach ? 'Coach is on: it pauses after mistakes.' : 'Coach is off: you’ll see how you did after the game.'} <a href="#" id="toggle">${g.coach ? 'Turn off' : 'Turn on'}</a></div>`;
  p.querySelector('#hint').onclick = hint;
  p.querySelector('#back').onclick = takeBack;
  p.querySelector('#flip').onclick = () => board.flip();
  p.querySelector('#toggle').onclick = e => { e.preventDefault(); g.coach = !g.coach; save(); if (!g.coach && waiting) continueAfterMistake(); else renderPanel(); };
  if (g.over) p.querySelector('#new').onclick = () => { epoch++; localStorage.removeItem(KEY); g = null; viewPly = null; setup(); };
  else p.querySelector('#resign').onclick = resign;
  renderMoves();
  renderCoach({ status });
}

function renderMoves() {
  const box = el.querySelector('#moves');
  const sans = (() => { const c = new Chess(g.startFen); return g.moves.map(u => c.move(u).san); })();
  const cur = viewPly === null ? sans.length - 1 : viewPly;
  let html = '';
  sans.forEach((s, i) => {
    if (i % 2 === 0) html += `<span class="n">${i / 2 + 1}.</span>`;
    const j = g.judgments[i];
    const dot = j && ['blunder', 'mistake', 'inaccuracy'].includes(j.kind) ? `<i class="dot ${j.kind}"></i>` : '';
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

function renderCoach({ status, hint } = {}) {
  const c = el.querySelector('#coach');
  c.className = 'card coachcard';
  if (hint) { c.innerHTML = `<div class="title">Hint</div><p>${esc(hint)}</p>`; return; }
  if (status) { c.innerHTML = `<div class="title"><span class="thinking"><i></i><i></i><i></i></span> ${esc(status)}</div>`; return; }
  if (g.over && viewPly === null) return finishCard(c);
  if (viewPly !== null) {
    if (g.judgments[viewPly]) showJudgment(viewPly, c);
    else c.innerHTML = `<div class="title">Looking back</div><p class="muted">The position after move ${Math.floor(viewPly / 2) + 1}.</p>`;
    const b = document.createElement('div');
    b.className = 'row'; b.style.marginTop = '10px';
    b.innerHTML = `<button id="live">${g.over ? 'Show the final position' : 'Back to the game'}</button>`;
    c.appendChild(b);
    b.querySelector('#live').onclick = () => { viewPly = null; board.arrows([]); render(); };
    return;
  }
  const last = g.moves.length - 1;
  const lastUser = userTurn() ? last - 1 : last;
  const j = g.judgments[lastUser];
  if (waiting && j) return showJudgment(lastUser, c, true);
  if (j) return showJudgment(lastUser, c);
  c.innerHTML = g.moves.length ? `<div class="title">${userTurn() ? 'Your move' : 'Computer’s move'}</div>`
    : `<div class="title">${g.userColor === 'w' ? 'Your move — you’re White' : 'You’re Black'}</div><p class="muted">Tip: develop your knights and bishops, take the centre, and castle early.</p>`;
}

function showJudgment(ply, c = el.querySelector('#coach'), deciding = false) {
  const j = g.judgments[ply];
  if (!j || !j.fen) return;
  const ex = explain(j.fen, g.moves[ply], j);
  c.className = 'card coachcard ' + j.kind;
  const bad = isBad(j) || j.kind === 'inaccuracy';
  c.innerHTML = `<div class="title"><span class="tag ${j.kind}">${esc(ex.title)}</span> ${esc(ex.played)}</div>
    ${bad ? `<p class="headline">${esc(ex.headline)}</p>
      <ul class="reasons">${ex.reasons.map(r => `<li>${esc(r)}</li>`).join('')}</ul>
      <p class="better"><span class="tag best">Better</span> <b>${esc(ex.best)}</b>${ex.bestWhy ? ' — ' + esc(ex.bestWhy) : ''}</p>`
    : `<p>${esc(ex.text)}</p>`}
    ${j.saved ? '<p class="muted small">Saved to your puzzles, so you can practise it later.</p>' : ''}
    <div class="row" style="margin-top:12px">
      ${bad ? '<button class="tonal" id="walk"><svg class="i" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>Walk me through it</button>' : ''}
      ${deciding ? `<button class="primary" id="retry">Take back and try again</button>
        <button class="ghost" id="cont">Keep playing</button>` : ''}
    </div>`;
  if (bad) c.querySelector('#walk').onclick = () => startWalk(ply);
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

// ---------------------------------------------------------------- walk me through it

function startWalk(ply) {
  const j = g.judgments[ply], me = g.userColor;
  walking = {
    ply, tab: 'bad', i: 0,
    steps: {
      bad: walk(j.fen, [g.moves[ply], ...(j.reply_pv || []).slice(0, 5)], me),
      best: walk(j.fen, (j.best_pv || []).slice(0, 6), me),
    },
  };
  // Your move's own note: why it was a problem before the answer even comes.
  const ex = explain(j.fen, g.moves[ply], j), first = walking.steps.bad[0];
  const why = ex.reasons.find(r => /attacked|castling|second time|queen out|edge|nothing defends/.test(r));
  if (first) first.note = `You play ${ex.played}.${why ? ' ' + why : ''}`;
  walkTo(0);
}

function walkTo(i) {
  if (!walking) return;
  const steps = walking.steps[walking.tab];
  walking.i = Math.max(-1, Math.min(steps.length - 1, i));
  const j = g.judgments[walking.ply], ex = explain(j.fen, g.moves[walking.ply], j);
  const step = walking.i >= 0 ? steps[walking.i] : null;
  // The board: the position after this step, the move just played highlighted,
  // and an arrow showing what comes next.
  const c = new Chess(step ? step.fen : j.fen);
  board.set(c, { lastMove: step ? step.move : null, movable: null });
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
    <div class="note walk-note">${esc(note)}</div>
    <div class="steps">
      <button class="step ${walking.i === -1 ? 'cur' : ''}" data-i="-1">Start</button>
      ${steps.map((st, k) => `<button class="step ${k === walking.i ? 'cur' : ''} ${st.mine ? 'mine' : ''}" data-i="${k}">${esc(st.label)}</button>`).join('')}
    </div>
    <div class="row" style="margin-top:12px">
      <button id="wprev" ${walking.i <= -1 ? 'disabled' : ''}>◀ Back</button>
      <button class="primary" id="wnext" ${walking.i >= steps.length - 1 ? 'disabled' : ''}>Next ▶</button>
      <span class="spacer"></span>
      <span class="muted small">← → keys</span>
      <button class="ghost" id="wdone">Done</button>
    </div>`;
  card.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { walking.tab = b.dataset.tab; walkTo(walking.tab === 'bad' ? 0 : -1); });
  card.querySelectorAll('.step').forEach(b => b.onclick = () => walkTo(+b.dataset.i));
  card.querySelector('#wprev').onclick = () => walkTo(walking.i - 1);
  card.querySelector('#wnext').onclick = () => walkTo(walking.i + 1);
  card.querySelector('#wdone').onclick = endWalk;
}

function endWalk() {
  if (!walking) return;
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
  for (const j of Object.values(g.judgments)) { if (counts[j.kind] !== undefined) counts[j.kind]++; losses.push(j.drop || 0); }
  const you = 'You', comp = 'Computer (' + levelName(g.level) + ')';
  try {
    await api('games', {
      white: g.userColor === 'w' ? you : comp, black: g.userColor === 'w' ? comp : you,
      user_color: g.userColor === 'w' ? 'white' : 'black', result: g.over.result, level: g.level,
      pgn: chess.pgn({ Event: 'Chess Coach', White: g.userColor === 'w' ? you : comp, Black: g.userColor === 'w' ? comp : you, Result: g.over.result }),
      start_fen: g.startFen, moves: g.moves, blunders: counts.blunder, mistakes: counts.mistake, inaccuracies: counts.inaccuracy, losses,
    });
    g.saved = true;
    save();
  } catch (e) { toast('Couldn’t save the game: ' + e.message); }
}

function finishCard(c) {
  const o = g.over, won = (o.result === '1-0' && g.userColor === 'w') || (o.result === '0-1' && g.userColor === 'b');
  const draw = o.result === '1/2-1/2';
  const js = Object.entries(g.judgments);
  const bad = js.filter(([, j]) => ['blunder', 'mistake', 'inaccuracy'].includes(j.kind));
  const best = js.filter(([, j]) => j.kind === 'best').length;
  const losses = js.map(([, j]) => j.drop || 0);
  const acc = losses.length ? Math.round(losses.map(d => Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * d) - 3.1669))).reduce((a, b) => a + b, 0) / losses.length) : null;
  c.className = 'card coachcard ' + (won ? 'best' : draw ? 'inaccuracy' : 'blunder');
  c.innerHTML = `<div class="title">${won ? 'You won' : draw ? 'Draw' : 'You lost'} ${REASONS[o.reason] || '— ' + esc(o.reason)}</div>
    <p>${acc !== null ? `Accuracy <b>${acc}%</b> · ` : ''}${best} best moves · ${bad.length ? bad.length + ' to learn from' : 'no mistakes!'}</p>
    ${bad.length ? `<div class="list">${bad.map(([i, j]) => {
      const ex = explain(j.fen, g.moves[i], j);
      return `<div class="item" data-i="${i}" style="cursor:pointer"><span class="tag ${j.kind}">${j.kind}</span>
        <div class="grow"><b>${Math.floor(i / 2) + 1}${i % 2 ? '…' : '.'} ${esc(ex.played)}</b> <span class="muted">— best was ${esc(ex.best)}</span></div></div>`;
    }).join('')}</div>
    <div class="row" style="margin-top:10px"><a class="btn primary" href="#puzzles">Practise these in Puzzles</a></div>` : ''}`;
  c.querySelectorAll('.item').forEach(it => it.onclick = () => { viewPly = +it.dataset.i; render(); });
}

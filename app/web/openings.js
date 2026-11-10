// Openings trainer: learn a line move by move, then drill it from memory.
import { Chess } from './chess.js';
import { Board, miniBoard } from './board.js';
import { api, esc, inTime, topbar, titlePill, showXp, learnSwitch } from './app.js';
import { OPENINGS, ALL_LINES } from './openings-data.js';
import { ic } from './icons.js';

let el, board, progress = {}, line, sans, ply, mode, slips, practice = [], epoch = 0, keyHandler = null;

export async function show(root, args) {
  el = root;
  epoch++;
  progress = (await api('openings')).progress;
  const [id, m] = args;
  if (id === 'practice') { practice = dueLines().map(l => l.id); return nextPractice(); }
  practice = [];
  if (id) return openLine(id, m || 'learn');
  list();
}

export function leave() {
  epoch++;
  if (keyHandler) window.removeEventListener('keydown', keyHandler);
  keyHandler = null;
}

const now = () => Date.now() / 1000;
const isDue = l => progress[l.id] && progress[l.id].due <= now();
const dueLines = () => ALL_LINES.filter(isDue);

function status(l) {
  const p = progress[l.id];
  if (!p) return '<span class="muted small">New</span>';
  if (p.due <= now()) return '<span class="tag mistake">Due</span>';
  return `<span class="muted small">Next ${inTime(p.due)}</span>`;
}

function boxes(l) {
  const b = progress[l.id] ? progress[l.id].box : 0;
  return `<span class="boxes" title="${b} of 5">${[1, 2, 3, 4, 5].map(i => `<i class="${i <= b ? 'on' : ''}"></i>`).join('')}</span>`;
}

// ---------------------------------------------------------------- the list

function list() {
  const due = dueLines();
  topbar({ left: titlePill({ icon: ic('coach'), title: 'Learn', sub: `${due.length} line${due.length === 1 ? '' : 's'} due` }), mid: learnSwitch('openings') });
  const group = color => OPENINGS.filter(o => o.color === color).map(o => `
    <div class="card">
      <h2>${esc(o.name)}</h2>
      <p class="muted">${esc(o.about)}</p>
      <div class="list">${o.lines.map(l => `
        <div class="item">${miniBoard(finalPosition(l), o.color)}<div class="grow"><b>${esc(l.name)}</b><div class="muted small">${esc(l.moves.split(' ').slice(0, 6).join(' '))}…</div>
            <div class="row" style="margin-top:6px">${boxes(l)} ${status(l)}</div></div>
          <div class="line-actions">
            <a class="btn" href="#openings/${l.id}/learn">${ic('book')}Learn</a>
            <a class="btn ${isDue(l) ? 'primary' : ''}" href="#openings/${l.id}/drill">${ic('target')}Drill</a></div></div>`).join('')}
      </div>
    </div>`).join('');
  el.innerHTML = `<div class="page">
    <div class="head"><div class="grow"><h1>Openings</h1>
      <p class="muted">Pick one opening for White and one for Black, learn their lines, then drill them. Lines you know come back less and less often.</p></div>
      ${due.length ? `<a class="btn primary" href="#openings/practice">${ic('target')}Practise ${due.length} due line${due.length > 1 ? 's' : ''}</a>` : ''}</div>
    <h2 style="margin-top:6px">As White</h2>
    <div class="grid two">${group('w')}</div>
    <h2 style="margin-top:22px">As Black</h2>
    <div class="grid two">${group('b')}</div>
  </div>`;
}

// ---------------------------------------------------------------- one line

function openLine(id, m) {
  line = ALL_LINES.find(l => l.id === id);
  if (!line) { location.hash = '#openings'; return; }
  sans = line.moves.split(' ');
  mode = m;
  ply = 0;
  slips = 0;
  // The opening's name, Learn/Drill and progress are in the top bar (lineTopbar).
  el.innerHTML = `<div class="page">
    <div class="arena"><div><div id="board"></div></div><div class="panel" id="side"></div></div></div>`;
  board = new Board(el.querySelector('#board'), { onMove, orientation: line.opening.color });
  if (keyHandler) window.removeEventListener('keydown', keyHandler);
  keyHandler = e => {
    if (mode !== 'learn') return;
    if (e.key === 'ArrowRight') step(1);
    if (e.key === 'ArrowLeft') step(-1);
  };
  window.addEventListener('keydown', keyHandler);
  if (mode === 'learn') renderLearn();
  else startDrill();
}

function position(n) {
  const c = new Chess();
  let last = null;
  for (const s of sans.slice(0, n)) last = c.move(s);
  return { c, last };
}

// Learn: step through with notes.
function step(d) {
  ply = Math.max(0, Math.min(sans.length, ply + d));
  renderLearn();
}

function renderLearn() {
  const { c, last } = position(ply);
  board.set(c, { lastMove: last, movable: null });
  const next = sans[ply];
  const nm = next ? c.find(next) : null;
  board.arrows(nm && ply < sans.length && isYours(ply) ? [{ from: nm.from, to: nm.to, kind: 'line' }] : []);
  const note = ply > 0 ? line.notes[ply - 1] : null;
  const side = el.querySelector('#side');
  side.innerHTML = `<div class="card">
      <div class="note">${ply === 0 ? esc(line.opening.about) : note ? `<b>${moveLabel(ply - 1)}</b> ${esc(note)}` : `<b>${moveLabel(ply - 1)}</b>`}</div>
      <div class="row" style="margin-top:12px">
        <button id="first" title="Back to the start" aria-label="Back to the start">${ic('first')}</button><button id="prev">${ic('prev')}Back</button><button class="primary" id="next" ${ply >= sans.length ? 'disabled' : ''}>Next${ic('next', true)}</button>
        <span class="muted small">${ply} / ${sans.length} · ← → keys work too</span>
      </div>
    </div>
    <div class="card"><h3>The whole line</h3><p class="line">${movesText(ply)}</p></div>
    ${ply >= sans.length ? `<div class="card"><p>That’s the line. Now play it from memory.</p><a class="btn primary" href="#openings/${line.id}/drill">${ic('target')}Drill it</a></div>` : ''}`;
  side.querySelector('#first').onclick = () => { ply = 0; renderLearn(); };
  side.querySelector('#prev').onclick = () => step(-1);
  side.querySelector('#next').onclick = () => step(1);
  lineTopbar();
}

const isYours = i => (i % 2 === 0 ? 'w' : 'b') === line.opening.color;
const moveLabel = i => `${Math.floor(i / 2) + 1}${i % 2 ? '…' : '.'} ${sans[i]}`;

function movesText(upTo) {
  return sans.map((s, i) => {
    const t = (i % 2 === 0 ? `${i / 2 + 1}. ` : '') + s;
    return i < upTo ? `<b>${esc(t)}</b>` : esc(t);
  }).join(' ');
}

// Drill: you play your side, the trainer plays the other.
function startDrill() {
  ply = 0;
  slips = 0;
  board.arrows([]);
  advance();
}

async function advance() {
  const id = epoch;
  const { c, last } = position(ply);
  if (ply >= sans.length) return drillDone();
  if (!isYours(ply)) {
    board.set(c, { lastMove: last, movable: null });
    renderDrill();
    await new Promise(r => setTimeout(r, ply === 0 ? 500 : 380));
    if (id !== epoch) return;
    ply++;
    return advance();
  }
  board.set(c, { lastMove: last, movable: line.opening.color });
  renderDrill();
}

let missed = false;
function onMove(mv) {
  if (mode !== 'drill' || ply >= sans.length || !isYours(ply)) return false;
  const { c } = position(ply);
  const want = c.find(sans[ply]);
  const got = c.find(mv);
  if (!got) return false;
  if (got.from === want.from && got.to === want.to && (got.promotion || '') === (want.promotion || '')) {
    board.arrows([]);
    board.setMarks({});
    missed = false;
    ply++;
    advance();
    return true;
  }
  if (!missed) slips++;
  missed = true;
  board.flash([got.from, got.to], 'bad', 600);
  board.arrows([{ from: want.from, to: want.to, kind: 'best' }]);
  renderDrill(`Not this line — play ${sans[ply]}.`);
  return false;
}

function renderDrill(msg) {
  const side = el.querySelector('#side');
  const note = ply > 0 ? line.notes[ply - 1] : null;
  side.innerHTML = `<div class="card coachcard ${msg ? 'mistake' : ''}">
      <div class="title">${msg ? esc(msg) : isYours(ply) ? 'Your move' : '…'}</div>
      <p class="muted">${ply < sans.length ? `Play the ${line.opening.color === 'w' ? 'White' : 'Black'} moves of this line from memory.` : ''}</p>
      ${msg && line.notes[ply] ? `<div class="note">${esc(line.notes[ply])}</div>` : note && !msg ? `<div class="note"><b>${moveLabel(ply - 1)}</b> ${esc(note)}</div>` : ''}
    </div>
    <div class="card"><div class="bar"><i style="width:${Math.round(100 * ply / sans.length)}%"></i></div>
      <p class="muted small" style="margin-top:6px">${ply} / ${sans.length} moves · ${slips} slip${slips === 1 ? '' : 's'}</p></div>
    ${practice.length ? `<p class="muted small">${practice.length} more due line${practice.length > 1 ? 's' : ''} after this one.</p>` : ''}`;
  lineTopbar();
}

/** Top bar for a line: back to the list, its name, Learn/Drill, and how far you are. */
function lineTopbar(doneText = null) {
  const status = doneText ? [doneText, slips ? 'bad' : 'good']
    : mode === 'learn' ? [`${ply} / ${sans.length}`, 'go']
    : [`Move ${Math.min(ply + 1, sans.length)} of ${sans.length}${slips ? ` · ${slips} slip${slips > 1 ? 's' : ''}` : ''}`, slips ? 'bad' : 'go'];
  topbar({
    left: titlePill({ back: '#openings', icon: ic('book'), title: esc(line.opening.name), sub: esc(line.name) }),
    mid: `<div class="pillgroup">
        <button class="tb-btn ${mode === 'learn' ? 'on' : ''}" id="tb-learn" title="Step through the line with notes">${ic('book')}<span class="label">Learn</span></button>
        <button class="tb-btn ${mode === 'drill' ? 'on' : ''}" id="tb-drill" title="Play your side from memory">${ic('target')}<span class="label">Drill</span></button>
        <span class="sep"></span>
        <span class="status-pill" data-tone="${status[1]}">${esc(status[0])}</span>
      </div>`,
    right: mode === 'drill' ? `<div class="pillgroup"><button class="tb-btn" id="tb-again" title="Start this line again">${ic('repeat')}<span class="label">Restart</span></button></div>` : '',
  });
  const go = m => { if (practice.length) practice = []; location.hash = `#openings/${line.id}/${m}`; };
  document.getElementById('tb-learn').onclick = () => go('learn');
  document.getElementById('tb-drill').onclick = () => go('drill');
  const again = document.getElementById('tb-again');
  if (again) again.onclick = () => startDrill();
}

async function drillDone() {
  const { c, last } = position(ply);
  board.set(c, { lastMove: last, movable: null });
  const ok = slips === 0;
  const res = await api('openings', { line_id: line.id, correct: ok });
  progress = res.progress;
  showXp(res);
  const p = progress[line.id];
  const side = el.querySelector('#side');
  side.innerHTML = `<div class="card coachcard ${ok ? 'best' : 'mistake'}">
      <div class="title">${ok ? 'Perfect!' : `Done, with ${slips} slip${slips > 1 ? 's' : ''}`}</div>
      <p>${ok ? `You know this line. It comes back ${inTime(p.due)}.` : 'It comes back tomorrow so you can lock it in.'}</p>
      <div class="row" style="margin-top:10px">
        ${practice.length ? '<button class="primary" id="nextline">Next due line' + ic('next', true) + '</button>' : '<a class="btn primary" href="#openings">' + ic('book') + 'All openings</a>'}
        <button id="again">${ic('repeat')}Drill again</button><a class="btn" href="#openings/${line.id}/learn">${ic('book')}Review it</a>
      </div>
    </div>`;
  side.querySelector('#again').onclick = () => startDrill();
  const n = side.querySelector('#nextline');
  if (n) n.onclick = nextPractice;
  lineTopbar(ok ? 'Perfect' : `Done · ${slips} slip${slips > 1 ? 's' : ''}`);
}

function nextPractice() {
  const id = practice.shift();
  if (!id) { location.hash = '#openings'; return; }
  openLine(id, 'drill');
}

/** Where a line ends (for the list's small board pictures). */
const finals = new Map();   // line id → its final position (they never change)
function finalPosition(l) {
  if (!finals.has(l.id)) {
    const c = new Chess();
    for (const m of l.moves.split(' ')) c.move(m);
    finals.set(l.id, c.fen());
  }
  return new Chess(finals.get(l.id));
}

/** Work out the list's board pictures in the background, so Openings opens instantly. */
export function warm() {
  const todo = ALL_LINES.slice();
  const idle = window.requestIdleCallback || (f => setTimeout(() => f(null), 30));
  const step = d => { while (todo.length && (!d || d.timeRemaining() > 4)) finalPosition(todo.shift()); if (todo.length) idle(step); };
  idle(step);
}

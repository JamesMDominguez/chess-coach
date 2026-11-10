// Openings trainer: learn a line move by move, then drill it from memory.
import { Chess, NAME, sqName, sqIndex } from './chess.js';
import { NOTES } from './openings-notes.js';
import { openingIcon, openingBanner } from './opening-art.js';
import { autoSay, prefetch } from './speech.js';
import { Board } from './board.js';
import { api, esc, sqText, inTime, topbar, titlePill, showXp, learnSwitch } from './app.js';
import { OPENINGS, ALL_LINES } from './openings-data.js';
import { ic } from './icons.js';
import { medal, snakeHTML, STAR } from './snake.js';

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

// ---------------------------------------------------------------- the list
//
// Like Puzzles: stat cards, then your repertoire as a snake road (snake.js):
// one row per opening (its medallion), then a coin per line. New lines are
// silver, lines you're learning amber, known ones (remembered a week later)
// gold, and due ones have a play button. A coin opens the line: Learn when
// it's new, Drill after that.

const known = l => progress[l.id] && progress[l.id].box >= 3 && !isDue(l);
const started = l => !!progress[l.id];
const shortName = l => l.name.split(':')[0];

function list() {
  const due = dueLines();
  topbar({ left: titlePill({ icon: ic('coach'), title: 'Learn', sub: `${due.length} line${due.length === 1 ? '' : 's'} due` }), mid: learnSwitch('openings') });
  const total = ALL_LINES.length, learned = ALL_LINES.filter(known).length;
  const learning = ALL_LINES.filter(l => started(l) && !known(l)).length, fresh = total - learned - learning;
  const next = ALL_LINES.filter(l => !isDue(l) && started(l)).map(l => progress[l.id].due).sort((a, b) => a - b)[0];
  const firstNew = ALL_LINES.find(l => !started(l));
  el.innerHTML = `<div class="page">
    <div class="head"><div class="grow"><h1>Openings</h1>
      <p>Learn a few solid openings for White and Black, then drill them. Lines you know come back less and less often (1, 3, 7, 14 days…); slip up and they come back tomorrow.</p></div></div>
    <div class="grid three hub-top">
      <div class="card">
        <h3>Due today</h3>
        <div class="stat">${due.length}</div>
        <p class="muted">${due.length ? `line${due.length > 1 ? 's' : ''} to review` : learned || learning ? (next ? 'all caught up — next ' + inTime(next) : 'all caught up') : 'nothing yet: learn your first line'}</p>
        ${due.length ? `<a class="btn primary" href="#openings/practice">${ic('target')}Review them</a>`
          : firstNew ? `<a class="btn" href="#openings/${firstNew.id}/learn">${ic('book')}Learn a new line</a>` : ''}
      </div>
      <div class="card">
        <h3>Your repertoire</h3>
        <div class="stat">${learned}<span class="small"> / ${total}</span></div>
        <p class="muted">lines known · ${learning} learning · ${fresh} new</p>
        ${firstNew ? `<a class="btn" href="#openings/${firstNew.id}/learn">${ic('play')}Next: ${esc(shortName(firstNew))}</a>` : ''}
      </div>
      <div class="card">
        <h2>Learn, then drill</h2>
        <p class="muted small">Learn walks you through a line move by move, with why each move is played. Drill asks you to play it from memory. A line counts as known once you still remember it after a few days.</p>
      </div>
    </div>
    <h2 class="hub-h">Your openings</h2>
    <div class="op-grid">${OPENINGS.map(o => {
      const k = o.lines.filter(known).length, d = o.lines.filter(isDue).length, first = o.lines.find(l => !started(l)) || o.lines[0];
      return `<a class="op-card" href="#openings/${first.id}/${started(first) ? 'drill' : 'learn'}" title="${esc(o.about)}">
        ${openingBanner(o, `${k} of ${o.lines.length} lines known`, `<span class="bar op-bar"><i style="width:${Math.round(100 * k / o.lines.length)}%"></i></span>${d ? `<span class="op-due">${d} due</span>` : ''}`)}</a>`;
    }).join('')}</div>
    <h2 class="hub-h">Your repertoire</h2>
    <p class="muted" style="margin:-4px 0 14px">One row per opening, one coin per line. New lines open in Learn; after that, a coin drills the line.</p>
    <div class="card path-progress">
      <span class="tb-tile">${ic('book')}</span>
      <div class="grow"><b>Repertoire progress</b> <span class="muted small">· ${learned} of ${total} lines known${learning ? ` · ${learning} learning` : ''}</span>
        <div class="bar"><i style="width:${Math.round(100 * learned / total)}%"></i></div></div>
      <span class="level-pill"><svg viewBox="-1.2 -1.2 2.4 2.4"><path d="${STAR}"/></svg>${learned} / ${total}</span>
    </div>
    <div id="rep-area"></div>
  </div>`;
  renderRepertoire();
}

function renderRepertoire() {
  const box = el.querySelector('#rep-area');
  if (!box) return;
  const flags = [];   // started or not, for each point on the road (heads, coins, the reward)
  const firstDue = ALL_LINES.find(isDue), firstNew = ALL_LINES.find(l => !started(l));
  const flagged = firstDue || firstNew;   // the one coin with a bubble: what to do next
  const rows = OPENINGS.map(o => {
    const any = o.lines.some(started), all = o.lines.every(known);
    flags.push(any);
    const head = { href: `#openings/${o.lines[0].id}/${started(o.lines[0]) ? 'drill' : 'learn'}`, title: `${o.name} — ${o.about}`,
      html: `${medal(all ? 'green' : any ? 'amber' : 'silver', openingIcon(o), all ? `<span class="node-badge good">${ic('check')}</span>` : '')}
        <span class="snake-name">${esc(o.name)}</span><span class="snake-sub">as ${o.color === 'w' ? 'White' : 'Black'}</span>`,
      cls: o.color === 'b' ? 'as-black' : '' };
    const coins = o.lines.map((l, k) => {
      flags.push(started(l));
      const d = isDue(l), kn = known(l), st = started(l);
      const state = d ? 'Due for review' : kn ? `Known · next ${inTime(progress[l.id].due)}` : st ? `Learning · next ${inTime(progress[l.id].due)}` : 'New: learn it';
      return { href: `#openings/${l.id}/${st ? 'drill' : 'learn'}`, cls: d ? 'here' : kn ? 'done' : 'ahead', title: `${l.name} — ${state}\n${l.moves.split(' ').slice(0, 8).join(' ')}…`,
        html: `${flagged && l.id === flagged.id ? `<span class="coin-bubble">${d ? 'Review' : 'Next'}</span>` : ''}
          ${medal(d ? 'amber' : kn ? 'gold' : st ? 'amber' : 'silver', d ? ic('play') : kn ? ic('check') : `<b>${k + 1}</b>`)}
          <span class="coin-label">${esc(shortName(l))}</span>` };
    });
    return { head, coins };
  });
  const all = ALL_LINES.every(known);
  flags.push(all);
  const reward = { href: due() ? '#openings/practice' : '#openings', title: all ? 'Every line known: your repertoire is complete' : 'Know every line to complete your repertoire',
    html: `${medal(all ? 'gold' : 'bronze', ic('crown'))}<span class="snake-name">Repertoire</span>` };
  box.innerHTML = snakeHTML({ width: Math.max(440, Math.min(900, box.clientWidth)), rows, reward, done: i => flags[i] && flags[i + 1] });
}
const due = () => dueLines().length;
let repTimer;
window.addEventListener('resize', () => { clearTimeout(repTimer); repTimer = setTimeout(() => { if (el && el.querySelector('#rep-area')) renderRepertoire(); }, 150); });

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

/**
 * The move just played, in words: "You · bishop to c4", "Black · knight takes on d5".
 */
function moveWords(m, i) {
  const who = isYours(i) ? 'You' : i % 2 ? 'Black' : 'White';
  if (m.castle) return `${who} · castle${isYours(i) ? '' : 's'} ${m.castle === 'k' ? 'kingside' : 'queenside'}`;
  return `${who} · ${NAME[m.piece.toLowerCase()]} ${m.captured ? 'takes on' : 'to'} ${sqName(m.to)}`;
}

/** A note's board marks ("c4>f7 !f7", see openings-notes.js) as arrows and coloured squares. */
const ARROW = { '>': 'bad', '+': 'best', '-': 'hint' }, MARK = { '!': 'bad', '=': 'good', '*': 'hint' };
function visuals(show) {
  const arrows = [], marks = {};
  for (const t of (show || '').split(' ').filter(Boolean)) {
    const a = t.match(/^([a-h][1-8])([>+-])([a-h][1-8])$/), m = t.match(/^([!=*])([a-h][1-8])$/);
    if (a) arrows.push({ from: a[1], to: a[3], kind: ARROW[a[2]] });
    else if (m) marks[sqIndex(m[2])] = MARK[m[1]];   // the board keys marks by square number
  }
  return { arrows, marks };
}
const KEY = { bad: 'attacks / aims at', best: 'defends / supports', hint: 'controls / plans' };

function renderLearn() {
  const { c, last } = position(ply);
  board.set(c, { lastMove: last, movable: null });
  const next = sans[ply];
  const nm = next ? c.find(next) : null;
  // What the move just played does, drawn on the board; and, when it's your turn, your next move.
  const [text, show] = ply > 0 ? ((NOTES[line.id] || [])[ply - 1] || ['', '']) : [line.opening.about, ''];
  const v = visuals(show);
  board.arrows([...v.arrows, ...(nm && isYours(ply) ? [{ from: nm.from, to: nm.to, kind: 'line' }] : [])]);
  board.setMarks(v.marks);
  const kinds = [...new Set(v.arrows.map(a => a.kind))];
  const side = el.querySelector('#side');
  side.innerHTML = `${openingBanner(line.opening, line.name)}
    <div class="card">
      <div class="note learn-note">
        ${ply > 0 ? `<div class="learn-move">${esc(moveWords(last, ply - 1))}</div>` : `<div class="learn-move">About this opening</div>`}
        <p>${sqText(text)}</p>
        ${kinds.length ? `<div class="learn-key">${kinds.map(k => `<span><i class="k-${k}"></i>${KEY[k]}</span>`).join('')}</div>` : ''}
        ${nm && isYours(ply) ? `<div class="learn-next"><i class="k-line"></i>Your next move: ${esc(NAME[nm.piece.toLowerCase()])} ${nm.captured ? 'takes on' : 'to'} ${sqName(nm.to)}</div>` : ''}
      </div>
      <div class="row" style="margin-top:12px">
        <button id="first" title="Back to the start" aria-label="Back to the start">${ic('first')}</button><button id="prev">${ic('prev')}Back</button><button class="primary" id="next" ${ply >= sans.length ? 'disabled' : ''}>Next${ic('next', true)}</button>
        <span class="muted small">${ply} / ${sans.length} · ← → keys work too</span>
      </div>
    </div>
    <div class="card"><h3>The whole line</h3><p class="line">${movesText(ply)}</p></div>
    ${ply >= sans.length ? `<div class="card"><p>That’s the line. Now play it from memory.</p><a class="btn primary" href="#openings/${line.id}/drill">${ic('target')}Drill it</a></div>` : ''}`;
  const spoken = ply > 0 ? ((NOTES[line.id] || [])[ply - 1] || [])[2] : `Let’s learn the ${line.opening.name}. Press Next to begin.`;
  if (spoken) side.querySelector('.learn-note').dataset.say = spoken;
  autoSay(side.querySelector('.learn-note'));
  prefetch(((NOTES[line.id] || [])[ply] || [])[2]);   // the next move's line, ready for Next
  side.querySelector('#first').onclick = () => { ply = 0; renderLearn(); };
  side.querySelector('#prev').onclick = () => step(-1);
  side.querySelector('#next').onclick = () => step(1);
  lineTopbar();
}

const isYours = i => (i % 2 === 0 ? 'w' : 'b') === line.opening.color;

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
  renderDrill(`Not this line. Play the ${NAME[want.piece.toLowerCase()]} ${want.captured ? 'takes on' : 'to'} ${sqName(want.to)} (the green arrow).`);
  return false;
}

function renderDrill(msg) {
  const side = el.querySelector('#side');
  const noteOf = i => ((NOTES[line.id] || [])[i] || [''])[0];
  const spokenOf = i => ((NOTES[line.id] || [])[i] || [])[2] || '';
  const note = ply > 0 ? noteOf(ply - 1) : null;
  const { last } = ply > 0 ? position(ply) : { last: null };
  side.innerHTML = `${openingBanner(line.opening, line.name)}
    <div class="card coachcard ${msg ? 'mistake' : ''}">
      <div class="title">${msg ? esc(msg) : isYours(ply) ? 'Your move' : '…'}</div>
      <p class="muted">${ply < sans.length ? `Play the ${line.opening.color === 'w' ? 'White' : 'Black'} moves of this line from memory.` : ''}</p>
      ${msg && noteOf(ply) ? `<div class="note learn-note" data-say="${esc(spokenOf(ply))}"><div class="learn-move">Why</div><p>${sqText(noteOf(ply))}</p></div>`
        : note && !msg ? `<div class="note learn-note" data-say="${esc(spokenOf(ply - 1))}"><div class="learn-move">${esc(moveWords(last, ply - 1))}</div><p>${sqText(note)}</p></div>` : ''}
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
    left: titlePill({ back: '#openings', icon: openingIcon(line.opening), title: esc(line.opening.name), sub: esc(line.name) }),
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

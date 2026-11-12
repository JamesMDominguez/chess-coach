// Openings trainer: learn a line move by move, then drill it from memory.
import { Chess, NAME, sqName, sqIndex } from './chess.js';
import { NOTES } from './openings-notes.js';
import { openingIcon, openingBanner } from './opening-art.js';
import { GUIDES, LINE_INTRO } from './opening-guides.js';
import { autoSay, prefetch, narrate, stop as stopSpeech } from './speech.js';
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
  learnRun++;
  intro = null;
  if (keyHandler) window.removeEventListener('keydown', keyHandler);
  keyHandler = null;
}

const now = () => Date.now() / 1000;
const isDue = l => progress[l.id] && progress[l.id].due <= now();
const dueLines = () => ALL_LINES.filter(isDue);

// ---------------------------------------------------------------- the list
//
// Like Puzzles: a card for today, then your repertoire as a snake road (snake.js):
// one row per opening (its medallion), then a coin per line. New lines are
// silver, lines you're learning amber, known ones (remembered a week later)
// gold, and due ones have a play button. A coin opens the line: Learn when
// it's new, Drill after that.

const known = l => progress[l.id] && progress[l.id].box >= 3 && !isDue(l);
const started = l => !!progress[l.id];
const shortName = l => l.name.split(':')[0];

function list() {
  const due = dueLines();
  topbar({ left: titlePill({ icon: ic('coach'), title: 'Learn' }), mid: learnSwitch('openings') });
  const total = ALL_LINES.length, learned = ALL_LINES.filter(known).length;
  const learning = ALL_LINES.filter(l => started(l) && !known(l)).length;
  const next = ALL_LINES.filter(l => !isDue(l) && started(l)).map(l => progress[l.id].due).sort((a, b) => a - b)[0];
  const firstNew = ALL_LINES.find(l => !started(l));
  el.innerHTML = `<div class="page">
    <div class="page-title"><span class="title-tile">${ic('book')}</span><h1 title="Learn walks you through a line move by move, with why each move is played. Drill asks you to play it from memory. Lines you know come back less and less often (1, 3, 7, 14 days…); slip up and they come back tomorrow.">Openings</h1></div>
    ${openingsBanner(due, firstNew, learned, total, next)}
    <div class="path-head">
      <h2 title="One row per opening, one coin per line. New lines open in Learn; after that, a coin drills the line.">Your repertoire</h2>
      <div class="bar" title="${learned} of ${total} lines known"><i style="width:${Math.round(100 * learned / total)}%"></i></div>
      <span class="level-pill"><svg viewBox="-1.2 -1.2 2.4 2.4"><path d="${STAR}"/></svg>${learned} / ${total}</span>
    </div>
    <div id="rep-area"></div>
  </div>`;
  renderRepertoire();
}

/**
 * The banner at the top (like Puzzles'): what to do next with your openings.
 * Lines due → review them; otherwise the next new line to learn, with its
 * opening's medallion; once every line is known, the repertoire is complete.
 */
function openingsBanner(due, firstNew, learned, total, next) {
  const tally = `${learned} of ${total} lines known`;
  const learnLink = l => `<a class="see-all" href="#openings/${l.id}/learn">Learn next: ${esc(shortName(l))} ${ic('chev', true)}</a>`;
  let icon, kind, kicker, title, sub, go, also = '';
  if (due.length) {
    const o = due[0].opening;
    [icon, kind, kicker] = [openingIcon(o), 'amber', `Review · ${o.name}`];
    title = `Review ${due.length} line${due.length > 1 ? 's' : ''}`;
    sub = `Play ${due.length > 1 ? 'them' : 'it'} from memory · ${tally}`;
    go = `<a class="btn primary" href="#openings/practice">${ic('play')}Review</a>`;
    if (firstNew) also = learnLink(firstNew);
  } else if (firstNew) {
    const o = firstNew.opening, k = o.lines.findIndex(l => l.id === firstNew.id);
    [icon, kind, kicker] = [openingIcon(o), learned ? 'amber' : 'silver', `As ${o.color === 'w' ? 'White' : 'Black'} · ${o.name} · line ${k + 1} of ${o.lines.length}`];
    title = `Next up: ${shortName(firstNew)}`;
    sub = learned ? `${tally}${next ? ` · next review ${inTime(next)}` : ''}` : 'Learn it move by move, then drill it from memory';
    go = `<a class="btn primary" href="#openings/${firstNew.id}/learn">${ic('book')}Learn</a>`;
  } else {
    [icon, kind, kicker] = [ic('crown'), 'gold', 'Repertoire'];
    title = 'Every line known';
    sub = next ? `Next review ${inTime(next)}` : 'Keep them fresh with reviews';
    go = '';
  }
  return `<div class="card attention path-banner"><div class="attention-head">
      ${medal(kind, icon)}
      <div class="grow">
        <p class="path-banner-kicker">${esc(kicker)}</p>
        <h2>${esc(title)}</h2>
        <p>${esc(sub)}</p>
      </div>
      <div class="path-banner-go">${go}${also}</div>
    </div></div>`;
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
    if (intro) { if (e.key === 'Enter') { e.preventDefault(); endIntro(); } return; }
    if (e.key === 'ArrowLeft') learnBack();
  };
  window.addEventListener('keydown', keyHandler);
  intro = null;
  if (mode === 'learn') startIntro();
  else startDrill();
}

function position(n) {
  const c = new Chess();
  let last = null;
  for (const s of sans.slice(0, n)) last = c.move(s);
  return { c, last };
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

// Learn starts with the opening's guide (opening-guides.js): what it is, its
// three big ideas set up on the board one by one, and the plan afterwards. The
// coach narrates it and the board follows; any idea can be clicked to see it
// again, and Start playing (or Enter) goes on to the moves.

let intro = null;   // {at: -1 overview, then an index into introStops(); done} while the guide is showing

/** The guide's stops, in order: the three ideas, the key square (when the opening has one), the plan afterwards. */
function introStops(g) {
  return [
    ...g.ideas.map((x, k) => ({ ...x, icon: `<b>${k + 1}</b>` })),
    ...(g.key ? [{ ...g.key, icon: ic('target') }] : []),
    { title: 'After the moves', text: g.plan, more: ` Watch out: ${g.watch}`, say: `After the moves: ${g.plan}`, icon: ic('flag'), end: true,
      moves: g.planAt ? g.planAt.moves : null, show: g.planAt ? g.planAt.show : '' },   // the plan, played out on the board
  ];
}

function startIntro() {
  if (!GUIDES[line.opening.id]) return startLearn();
  intro = { at: -1, done: false };
  introShown = [];
  board.set(new Chess(), { lastMove: null, movable: null });   // the pieces are there from the start, not after the overview
  renderIntro();
  tourIntro();
}

/** The narrated tour: the overview, each stop on the board, then what to watch for. */
async function tourIntro() {
  const run = ++learnRun, id = epoch, g = GUIDES[line.opening.id], stops = introStops(g);
  const live = () => run === learnRun && id === epoch && intro;
  const steps = [[-1, g.say], ...stops.map((x, k) => [k, x.sayWhy ? `${x.say} ${x.sayWhy}` : x.say])];
  for (const [k, words] of steps) {
    if (!live()) return;
    intro.at = k;
    renderIntro();
    await Promise.all([narrate(words), introMoving]);   // the line said, and the pieces in place
  }
  if (live() && g.branches) {   // the "If Black…" row lights up while it's talked about
    intro.chips = true;
    renderIntro();
    await narrate(`Watch what ${line.opening.color === 'w' ? 'Black' : 'White'} does: ${g.branches.map(b => b.when).join(', or ')}. Each has its own line.`);
    if (intro) intro.chips = false;
  }
  if (live()) { intro.done = true; renderIntro(); }
}

/** One stop, chosen from the list: show it and say it (the tour stops). */
function showIdea(k) {
  learnRun++;
  stopSpeech();
  intro.at = k;
  renderIntro();
  const x = introStops(GUIDES[line.opening.id])[k];
  narrate(x.end ? x.say + x.more : x.sayWhy ? `${x.say} ${x.sayWhy}` : x.say);
}

function endIntro() {
  intro = null;
  introAnim++;
  stopSpeech();
  startLearn();
}

/**
 * Bring the guide's board to the position after `target` (moves from the start),
 * playing the moves one by one so the pieces slide there, then draw `show`. It
 * carries on from what's on the board when it can; otherwise it jumps close and
 * plays the last few. A newer call takes over.
 */
let introShown = [], introAnim = 0, introMoving = Promise.resolve();   // the board's moves in progress (the tour waits for them)
async function showMoves(target, show) {
  const id = ++introAnim;
  const same = introShown.length === target.length && introShown.every((m, i) => m === target[i]);
  const v = visuals(show);
  if (same) { board.arrows(v.arrows); board.setMarks(v.marks); return; }
  const follows = introShown.length < target.length && introShown.every((m, i) => m === target[i]);
  let from = follows ? introShown.length : 0;
  if (!follows || target.length - from > 6) from = Math.max(from, target.length - 6);   // at most six moves played out
  const c = new Chess();
  for (const m of target.slice(0, from)) c.move(m);
  board.arrows([]);
  board.setMarks({});
  if (!follows || from !== introShown.length) board.set(new Chess(c.fen()), { lastMove: null, movable: null });
  for (let i = from; i < target.length; i++) {
    await new Promise(r => setTimeout(r, i === from ? 250 : 520));
    if (id !== introAnim) return;
    const m = c.move(target[i]);
    board.set(new Chess(c.fen()), { lastMove: m, movable: null });
  }
  introShown = target.slice();
  await new Promise(r => setTimeout(r, target.length > from ? 300 : 0));
  if (id !== introAnim) return;
  board.arrows(v.arrows);
  board.setMarks(v.marks);
}

function renderIntro() {
  const g = GUIDES[line.opening.id], stops = introStops(g), at = intro.at, stop = stops[at];
  // The board: the start, a stop's position with its arrows, or where the line ends up,
  // reached by playing the moves (the pieces slide there), then the arrows.
  introMoving = showMoves(stop ? (stop.moves ? stop.moves.split(' ') : sans) : [], stop ? stop.show || '' : '');
  const row = (k, x) => `<button class="row-card intro-row ${k === at ? 'next' : k < at || intro.done ? 'done' : ''}" data-k="${k}">
      <span class="row-icon">${x.icon}</span>
      <span class="row-text"><b>${esc(x.title)}</b><span>${sqText(x.text + (k === at && x.more ? x.more : ''))}</span>${k === at && x.why ? `<span class="intro-why"><b>Why it works:</b> ${sqText(x.why)}</span>` : ''}</span>
    </button>`;
  // What Black might do, and the line for each (this one marked).
  const branches = g.branches ? `<div class="intro-watch ${intro.chips ? 'speaking' : ''}"><span class="intro-watch-label">If ${line.opening.color === 'w' ? 'Black' : 'White'}…</span>${g.branches.map(b =>
    b.line === line.id ? `<span class="intro-chip on" title="The line you’re learning">${esc(b.when)}</span>`
      : `<a class="intro-chip" href="#openings/${b.line}/learn" title="Learn this line">${esc(b.when)}</a>`).join('')}</div>` : '';
  // No banner here: the top bar already names the opening, and the guide needs the room.
  const side = el.querySelector('#side');
  // Once the tour is past the overview, its description gives way to the idea and why it works.
  side.innerHTML = `<div class="card learn-card intro-card ${at >= 0 ? 'touring' : ''}">
      <p class="learn-move" ${at >= 0 ? `title="${esc(g.what)}"` : ''}>As ${line.opening.color === 'w' ? 'White' : 'Black'} · ${esc(shortName(line))}</p>
      <p class="intro-what">${sqText(g.what)}</p>
      ${branches || `<p class="intro-line">${sqText(LINE_INTRO[line.id] || '')}</p>`}
      <h3 class="intro-h">The big ideas</h3>
      <div class="rows intro-ideas">${stops.map((x, k) => row(k, x)).join('')}</div>
      <div class="row intro-go-row">
        <button class="primary" id="intro-go">${ic('play')}Start playing<kbd>Enter</kbd></button>
        ${intro.done ? `<button class="ghost" id="intro-again">${ic('repeat')}Hear it again</button>` : ''}
      </div>
    </div>`;
  side.querySelectorAll('.intro-row').forEach(b => b.onclick = () => showIdea(+b.dataset.k));
  side.querySelector('.intro-row.next')?.scrollIntoView({ block: 'nearest' });   // when the list scrolls (short windows), keep the idea being told in view
  side.querySelector('#intro-go').onclick = endIntro;
  const again = side.querySelector('#intro-again');
  if (again) again.onclick = () => { stopSpeech(); intro.done = false; tourIntro(); };
  if (stops[at + 1]) prefetch(stops[at + 1].say);   // the next stop's line, ready in time
  lineTopbar();
}

// Learn: you play your side of the line yourself, guided by an arrow; the
// computer plays the other side. After each move the coach explains it (read
// aloud when voice is on; narrate() waits for the line to end, or for reading
// time), then the reply comes. Back takes you to your previous move.

let learnRun = 0;   // bumped to cancel a reply that's waiting (Back, Restart, leaving)
const noteOf = i => (NOTES[line.id] || [])[i] || ['', '', ''];

function startLearn() {
  learnRun++;
  ply = 0;
  renderLearn();
  const intro = `Let’s learn the ${line.opening.name}. You play ${line.opening.color === 'w' ? 'White' : 'Black'}: follow the arrows.`;
  const card = el.querySelector('.learn-note');
  if (card) { card.dataset.say = intro; autoSay(card); }
  learnReply();
}

/** The computer's moves, one at a time, each after the last explanation has had its moment. */
async function learnReply() {
  const run = ++learnRun, id = epoch;
  while (ply < sans.length && !isYours(ply)) {
    await (ply ? narrate(noteOf(ply - 1)[2]) : new Promise(r => setTimeout(r, 900)));
    if (run !== learnRun || id !== epoch) return;
    ply++;
    renderLearn();
  }
  if (ply > 0 && run === learnRun) {   // their move's explanation (or yours, at the end of the line)
    const card = el.querySelector('.learn-note.latest');
    if (card) autoSay(card);
  }
}

/** Your move in Learn: the line's move goes on (then the reply comes); anything else flashes, and the arrow stays. */
function learnMove(mv) {
  if (ply >= sans.length || !isYours(ply)) return false;
  const { c } = position(ply), want = c.find(sans[ply]), got = c.find(mv);
  if (!got) return false;
  if (got.from !== want.from || got.to !== want.to || (got.promotion || '') !== (want.promotion || '')) {
    board.flash([got.from, got.to], 'bad', 600);
    renderLearn(`Not that one: in this line you play ${NAME[want.piece.toLowerCase()]} ${want.captured ? 'takes on' : 'to'} ${sqName(want.to)}. Follow the arrow.`);
    return false;
  }
  ply++;
  renderLearn();
  const run = ++learnRun;
  // Your move's explanation, then their reply.
  narrate(noteOf(ply - 1)[2]).then(() => {
    if (run !== learnRun) return;
    if (ply < sans.length && !isYours(ply)) {
      ply++;
      renderLearn();
      learnReply();   // says the reply's note (and plays on if the line has more of their moves)
    }
  });
  return true;
}

/** Back: to your previous move, so you can play it again. */
function learnBack() {
  learnRun++;
  stopSpeech();
  let p = Math.max(0, ply - 1);
  while (p > 0 && !isYours(p)) p--;
  ply = isYours(p) ? p : 0;
  renderLearn();
  if (!isYours(ply)) learnReply();
}

function renderLearn(miss = '') {
  const { c, last } = position(ply);
  const yours = ply < sans.length && isYours(ply);
  board.set(c, { lastMove: last, movable: yours ? line.opening.color : null });
  const next = sans[ply], nm = next ? c.find(next) : null;
  // The last move's note drawn on the board, and the arrow for your next move.
  const [, show] = ply > 0 ? noteOf(ply - 1) : ['', ''];
  const v = visuals(show);
  board.arrows([...v.arrows, ...(nm && yours ? [{ from: nm.from, to: nm.to, kind: 'line' }] : [])]);
  board.setMarks(v.marks);
  const kinds = [...new Set(v.arrows.map(a => a.kind))];
  // The last two moves' notes (yours and their reply), newest last.
  const shown = [ply - 2, ply - 1].filter(i => i >= 0);
  const notes = shown.map(i => {
    const m = position(i + 1).last, [text, , say] = noteOf(i);
    return `<div class="note learn-note ${i === ply - 1 ? 'latest' : 'earlier'}" data-say="${esc(say || '')}">
      <div class="learn-move">${esc(moveWords(m, i))}</div><p>${sqText(text)}</p></div>`;
  }).join('');
  const done = ply >= sans.length;
  const side = el.querySelector('#side');
  side.innerHTML = `${openingBanner(line.opening, line.name)}
    <div class="card learn-card">
      ${ply === 0 ? `<div class="note learn-note latest"><div class="learn-move">About this opening</div><p>${sqText(line.opening.about)}</p></div>` : notes}
      ${kinds.length ? `<div class="learn-key">${kinds.map(k => `<span><i class="k-${k}"></i>${KEY[k]}</span>`).join('')}</div>` : ''}
      ${miss ? `<p class="learn-miss">${esc(miss)}</p>` : ''}
      ${done ? `<div class="learn-next done">${ic('check')}That’s the whole line. Now play it from memory.</div>`
        : yours ? `<div class="learn-next"><i class="k-line"></i><b>Your move:</b> ${esc(NAME[nm.piece.toLowerCase()])} ${nm.captured ? 'takes on' : 'to'} ${sqName(nm.to)}. Play it on the board.</div>`
        : `<div class="learn-next waiting">${line.opening.color === 'w' ? 'Black' : 'White'} is replying…</div>`}
      <div class="row" style="margin-top:12px">
        ${done ? `<a class="btn primary" href="#openings/${line.id}/drill">${ic('target')}Drill it</a>` : ''}
        <button id="back" ${ply === 0 ? 'disabled' : ''}>${ic('prev')}Back</button>
        <button class="ghost" id="restart">${ic('repeat')}Restart</button>
        <span class="muted small">${ply} / ${sans.length}</span>
      </div>
    </div>
    <div class="card"><h3>The whole line</h3><p class="line">${movesText(ply)}</p></div>`;
  prefetch(noteOf(ply)[2]);   // the next move's line, ready when it's played
  side.querySelector('#back').onclick = learnBack;
  side.querySelector('#restart').onclick = () => { stopSpeech(); startLearn(); };
  if (miss) autoSay(Object.assign(document.createElement('div'), { textContent: 'Not that one. Follow the arrow.' }));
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
  if (mode === 'learn') return intro ? false : learnMove(mv);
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
    : mode === 'learn' ? [intro ? 'Intro' : `${ply} / ${sans.length}`, 'go']
    : [`Move ${Math.min(ply + 1, sans.length)} of ${sans.length}${slips ? ` · ${slips} slip${slips > 1 ? 's' : ''}` : ''}`, slips ? 'bad' : 'go'];
  topbar({
    left: titlePill({ back: '#openings', icon: openingIcon(line.opening), title: esc(line.opening.name), sub: esc(line.name) }),
    mid: `<div class="pillgroup">
        <button class="tb-btn ${mode === 'learn' ? 'on' : ''}" id="tb-learn" title="Play the line with arrows and notes">${ic('book')}<span class="label">Learn</span></button>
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

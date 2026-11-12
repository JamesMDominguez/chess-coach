// "Is it safe?": you're shown a move and decide whether it's safe to play, the
// check that stops most blunders at club level. About half the moves are safe
// (some look risky but aren't), half throw something away; a few are blunders
// from your own games. Positions come from tools/make_checks.mjs.
import { Chess, sqIndex, sqName, NAME, VALUE } from './chess.js';
import { Board } from './board.js';
import { api, esc, sqText, toast, topbar, titlePill, showXp, refreshBadge } from './app.js';
import { pick, whyNot } from './coach.js';
import { ic } from './icons.js';
import { autoSay, prefetch } from './speech.js';

const SITTING = 10;
let el, board, queue = [], cur = null, result = null, session = null, epoch = 0, busy = false;

export async function show(root) {
  el = root;
  const id = ++epoch;
  window.removeEventListener('keydown', keys);
  window.addEventListener('keydown', keys);
  el.innerHTML = `<div class="page"><div id="body"></div></div>`;
  bar();
  const r = await api(`checks/pick?n=${SITTING}`);
  if (id !== epoch) return;
  queue = r.checks;
  session = { n: queue.length, done: 0, right: 0, caught: 0, unsafe: 0, trusted: 0, safe: 0, xp: 0 };
  if (!queue.length) {
    el.querySelector('#body').innerHTML = `<div class="card" style="max-width:560px"><h2>Nothing to check yet</h2>
      <p class="muted">The positions for this drill haven’t been made on this Mac.</p>
      <div class="row"><a class="btn primary" href="#puzzles">${ic('prev')}Back to Puzzles</a></div></div>`;
    return;
  }
  next();
}

export function leave() { epoch++; window.removeEventListener('keydown', keys); }

/** S: safe · N: not safe · Space / Enter: next. */
function keys(e) {
  if (e.metaKey || e.ctrlKey || e.altKey || !cur) return;
  if (e.target.closest && e.target.closest('input, select, textarea, .menu')) return;
  const k = e.key.toLowerCase();
  if (!result && (k === 's' || k === 'n')) { e.preventDefault(); decide(k === 's'); }
  else if (result && (k === ' ' || k === 'enter')) { e.preventDefault(); next(); }
}

function bar() {
  topbar({
    left: titlePill({ back: '#puzzles', icon: ic('shield'), title: 'Is it safe?', sub: 'practice' }),
    mid: session && cur ? `<div class="pillgroup"><span class="status-pill" data-tone="go" title="Moves checked this sitting">${session.done} of ${session.n}</span></div>` : '',
  });
}

function layout() {
  const body = el.querySelector('#body');
  if (body.querySelector('#board')) return;
  body.innerHTML = `<div class="arena"><div><div id="board"></div></div><div class="panel" id="side"></div></div>`;
  board = new Board(body.querySelector('#board'), { onMove: () => false });
}

function next() {
  cur = queue.shift() || null;
  result = null;
  if (!cur) { done(); return; }
  layout();
  const c = new Chess(cur.fen), m = c.find(cur.uci);
  board.setOrientation(c.turn);
  board.set(c, { lastMove: null, movable: null });
  board.setMarks({ [m.from]: 'hint' });
  board.arrows([{ from: m.from, to: m.to, kind: 'hint' }]);
  // The engine looks at both positions now, so the answer is instant.
  const after = c.clone(); after.move(cur.uci);
  api('prefetch', { fen: cur.fen }).catch(() => {});
  api('prefetch', { fen: after.fen() }).catch(() => {});
  render();
  bar();
}

/** "knight takes the pawn on e5", "pawn to d4", "castle kingside". */
export function moveWords(fen, uci) {
  const c = new Chess(fen), m = c.find(uci);
  if (!m) return uci;
  if (m.castle) return m.castle === 'k' ? 'castle kingside' : 'castle queenside';
  const t = NAME[m.piece.toLowerCase()], to = sqName(m.to);
  const promo = m.promotion ? ` and make a ${NAME[m.promotion]}` : '';
  return m.captured ? `${t} takes the ${NAME[m.captured.toLowerCase()]} on ${to}${promo}` : `${t} to ${to}${promo}`;
}

/**
 * Why a safe move is safe, by simple counting: nothing can take it; or it's
 * defended and only cheaper-or-equal trades are on; or it already won enough.
 */
function safeWhy(fen, uci) {
  const c = new Chess(fen), m = c.find(uci), me = c.turn, them = me === 'w' ? 'b' : 'w';
  const after = c.clone(); after.move(uci);
  const piece = after.board[m.to].toLowerCase(), name = NAME[piece], to = sqName(m.to);
  const hitters = after.attackers(m.to, them), guards = after.attackers(m.to, me);
  const took = m.captured ? m.captured.toLowerCase() : null;
  const out = [];
  if (!hitters.length) out.push(took ? `It wins their ${NAME[took]}, and nothing of theirs can take back on ${to}.` : `Nothing of theirs can reach ${to}.`);
  else {
    const h = hitters.map(s => after.board[s].toLowerCase()).sort((a, b) => VALUE[a] - VALUE[b])[0];
    const g = guards.map(s => after.board[s].toLowerCase()).sort((a, b) => VALUE[a] - VALUE[b])[0];
    if (took && VALUE[took] >= VALUE[piece]) out.push(`Their ${NAME[h]} can take back on ${to}, but you’ve already won a ${NAME[took]} for your ${name}.`);
    else out.push(`Their ${NAME[h]} can take your ${name} on ${to}, but your ${NAME[g]} takes back. ${VALUE[h] > VALUE[piece] ? 'That trade is good for you.' : 'At worst it’s an even trade.'}`);
  }
  // What else it might have left loose: nothing, or the engine wouldn't call it safe.
  out.push('It doesn’t leave anything else hanging either.');
  return out;
}

/**
 * The biggest piece of yours the opponent takes in their answer (pv: their move first), within
 * their first three moves: {name, sq (where it stands now), at (which of their moves)}; or {mate} for a mate.
 */
function lostIn(fen, pv) {
  const c = new Chess(fen), start = new Chess(fen);
  let best = null;
  const where = {};   // where each of your pieces started, by the square it's on now
  for (let i = 0; i < Math.min(pv.length, 6); i++) {
    const m = c.find(pv[i]);
    if (!m) break;
    if (i % 2 === 0 && m.captured) {
      const from = where[m.to] ?? m.to, t = m.captured.toLowerCase();
      if (start.board[from] && (!best || VALUE[t] > VALUE[best.t])) best = { t, name: NAME[t], sq: sqName(from), at: i / 2 };
    }
    if (i % 2 === 1) { where[m.to] = where[m.from] ?? m.from; delete where[m.from]; }
    c.make(m);
    if (c.isCheckmate() && i % 2 === 0) { const k = start.kingSquare(start.turn === 'w' ? 'b' : 'w'); return { mate: true, name: 'king', sq: sqName(k) }; }
  }
  return best;
}

async function decide(saysSafe) {
  if (result || busy) return;
  busy = true;
  const id = epoch, c = new Chess(cur.fen), after = c.clone(), m = after.move(cur.uci);
  let r;
  try {
    r = await api(`checks/${cur.id}/answer`, { safe: saysSafe, fen_after: after.fen(), mated: after.isCheckmate() });
  } catch (e) {
    busy = false;
    toast('Couldn’t check that — the coach isn’t responding. Try again in a moment.');
    return;
  }
  busy = false;
  if (id !== epoch) return;
  showXp(r);
  session.done++;
  if (r.right) { session.right++; session.xp += r.xp || 0; }
  if (cur.safe) { session.safe++; if (r.right) session.trusted++; }
  else { session.unsafe++; if (r.right) session.caught++; }
  result = { right: r.right, saysSafe, j: r.judge };
  // Play the move, then (if it isn't safe) their answer in red.
  board.set(after, { lastMove: m, movable: null });
  board.arrows([]);
  const reply = r.judge && r.judge.reply_pv && r.judge.reply_pv[0];
  if (cur.safe) board.setMarks({ [m.to]: 'good' });
  else {
    const why = r.judge ? whyNot({ fen: cur.fen, uci: cur.uci, best: r.judge.before, bestPv: r.judge.best_pv, after: r.judge.after, replyPv: r.judge.reply_pv }) : null;
    result.why = why;
    // What it really costs: the biggest piece of yours they take in their answer. The words and the mark must agree,
    // so if the reason doesn't already name that square, a sentence is added that does.
    const lost = lostIn(after.fen(), (r.judge && r.judge.reply_pv) || []);
    result.reasons = why ? why.reasons.slice(0, 2) : ['It lets your opponent win something.'];
    if (lost && !result.reasons.join(' ').includes(lost.sq)) {
      result.reasons = [result.reasons[0], lost.mate ? 'It ends in checkmate.' : lost.at === 0 ? `They simply take your ${lost.name} on ${lost.sq}.` : `It ends with them winning your ${lost.name} on ${lost.sq}.`];
    }
    // No capture in sight, but the coach marks a piece: say which one, so the mark isn't a riddle.
    const tg = !lost && why && why.target != null && after.board[why.target] ? why.target : null;
    if (tg !== null && !result.reasons.join(' ').includes(sqName(tg))) {
      result.reasons = [result.reasons[0], `Your ${NAME[after.board[tg].toLowerCase()]} on ${sqName(tg)} is the piece in trouble.`];
    }
    if (reply) board.arrows([{ from: reply.slice(0, 2), to: reply.slice(2, 4), kind: 'bad' }]);
    board.setMarks(lost ? { [sqIndex(lost.sq)]: 'bad' } : why && why.target != null ? { [why.target]: 'bad' } : { [m.to]: 'bad' });
  }
  flash(r.right ? 'good' : 'bad');
  render();
  bar();
}

function flash(kind) {
  const b = el.querySelector('.board');
  if (!b) return;
  b.classList.remove('flash-good', 'flash-bad');
  void b.offsetWidth;
  b.classList.add('flash-' + kind);
}

function render() {
  const s = el.querySelector('#side');
  if (!s) return;
  const c = new Chess(cur.fen), words = moveWords(cur.fen, cur.uci), side = c.turn === 'w' ? 'White' : 'Black';
  const chip = `<span class="concept-chip">${ic('shield')} Safety check</span>`;
  let body;
  if (!result) {
    body = `<div class="card coachcard concept">
        <div class="title">${chip}<span class="muted small" style="font-style:normal;font-family:var(--sans)">${side} to move</span></div>
        <p class="prompt">${cur.mine ? 'In one of your games you played' : 'You’re about to play'} <b>${sqText(words)}</b>. Is it safe?</p>
        <p class="small muted">Where it lands, can it be taken? And what did it stop guarding?</p>
        <div class="row check-buttons">
          <button class="primary" id="safe">${ic('check')}Safe<kbd>S</kbd></button>
          <button class="danger" id="unsafe">${ic('flag')}Not safe<kbd>N</kbd></button>
        </div>
      </div>`;
  } else {
    const { right, why } = result;
    const title = cur.safe ? (right ? pick(['Right, it’s safe.', 'Yes, that one’s fine.', 'Correct: safe to play.'], cur.id) : 'It’s actually safe.')
      : (right ? pick(['Well spotted: it’s not safe.', 'Right, that one’s a blunder.', 'Good catch.'], cur.id) : 'Careful: it isn’t safe.');
    const reasons = cur.safe ? safeWhy(cur.fen, cur.uci) : result.reasons;
    const lesson = cur.safe
      ? (right ? '' : 'Being careful is good, but a move that looks risky can be fine. Count who can take it, and who takes back.')
      : (right ? '' : 'Before every move, ask what can take the piece where it lands, and what it stops guarding when it leaves.');
    body = `<div class="card coachcard ${right ? 'best' : 'blunder'}">
        <div class="title">${esc(title)} ${chip}</div>
        <ul class="reasons open">${reasons.map(t => `<li>${sqText(t)}</li>`).join('')}</ul>
        ${lesson ? `<p class="idea">${esc(lesson)}</p>` : ''}
        ${cur.mine ? '<p class="small muted no-say">From one of your games.</p>' : ''}
      </div>
      <div class="row"><button class="primary" id="next">${queue.length ? 'Next' + ic('next', true) : ic('check') + 'Finish'}<kbd>Space</kbd></button>
        ${!cur.safe && result.j && result.j.reply_pv.length ? `<button id="show-what">${ic('play')}Show what happens</button>` : ''}</div>`;
  }
  s.innerHTML = body + `<div class="muted small">${queue.length} to go</div>`;
  const card = s.querySelector('.coachcard');
  card.dataset.say = !result ? `Is ${words} safe?` : (result.right ? 'Right. ' : '') + (cur.safe ? 'It’s safe.' : (result.why ? result.why.say : 'It isn’t safe.'));
  autoSay(card);
  if (!result) {
    s.querySelector('#safe').onclick = () => decide(true);
    s.querySelector('#unsafe').onclick = () => decide(false);
    prefetch('Right. It’s safe.');
  } else {
    s.querySelector('#next').onclick = () => { refreshBadge(); next(); };
    const w = s.querySelector('#show-what');
    if (w) w.onclick = showWhat;
  }
}

/** Their punishing answer, played out a move at a time. */
async function showWhat() {
  const id = epoch, c = new Chess(cur.fen);
  c.move(cur.uci);
  board.arrows([]); board.setMarks({});
  for (const u of result.j.reply_pv.slice(0, 4)) {
    await new Promise(r => setTimeout(r, 750));
    if (id !== epoch || !cur) return;
    const m = c.move(u);
    if (!m) break;
    board.set(c, { lastMove: m, movable: null });
  }
}

function done() {
  const S = session;
  const tip = S.unsafe && S.caught < S.unsafe && (S.caught / S.unsafe) <= (S.safe ? S.trusted / S.safe : 1)
    ? 'Some blunders got past you. Before each move, look at every piece of theirs that could reach the square you’re moving to.'
    : S.safe && S.trusted < S.safe
    ? 'You called some safe moves unsafe. Count who can take the piece and who takes back: an even trade is fine.'
    : 'Make this check a habit in your games: before every move, is it safe?';
  el.querySelector('#body').innerHTML = `<div class="card daily-done">
      <span class="tb-tile lesson-icon" style="width:64px;height:64px;font-size:32px">${ic('shield')}</span>
      <h2>${S.right === S.done ? 'Perfect!' : 'Sitting done'}</h2>
      <div class="rv-stats" style="justify-content:center">
        <div><b>${S.right}/${S.done}</b><span>right</span></div>
        <div><b>${S.caught}/${S.unsafe}</b><span>blunders caught</span></div>
        <div><b>${S.trusted}/${S.safe}</b><span>safe moves trusted</span></div>
        <div><b>+${S.xp}</b><span>XP</span></div>
      </div>
      <p class="muted">${esc(tip)}</p>
      <div class="row" style="justify-content:center;margin-top:12px">
        <button class="primary" id="again">${ic('repeat')}Another 10</button>
        <a class="btn" href="#puzzles">${ic('prev')}Back to Puzzles</a>
      </div>
    </div>`;
  el.querySelector('#again').onclick = () => show(el);
  bar();
}

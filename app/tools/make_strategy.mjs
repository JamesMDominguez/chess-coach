// Makes app/data/strategy_library.jsonl: the positions for the Strategy part of
// the skill path, found with Stockfish instead of picked by hand.
//   node app/tools/make_strategy.mjs [--per 60] [--endgames 40] [--workers 6] [--minutes 20] [--only quiet|endgames]
// --minutes: stop looking for quiet positions after this long and keep what was found.
// --only remakes one half and keeps the other half of the existing file.
//
// Quiet positions (develop, centre, activate, files, trade) come from engine
// games that start from the app's opening lines and continue with a little
// randomness. A position is kept when a deeper look finds a move that follows an
// idea (web/strategy.js's ideaOf) among the best, at least half the moves about as
// good follow it too, and the strongest move that doesn't (kept as the "tempting" alternative, for the explanation)
// is clearly worse. Every move within a few points of the best counts as right.
// Endgames (basicmate, kpawn) are random positions the engine confirms are won
// and, for king and pawn, where at least one natural move throws the win away.
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Chess } from '../web/chess.js';
import { ALL_LINES } from '../web/openings-data.js';
import { ideaOf, ahead } from '../web/strategy.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const ENGINE = join(HERE, '..', 'engine', 'stockfish');
const OUT = join(HERE, '..', 'data', 'strategy_library.jsonl');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? +process.argv[i + 1] : d; };
const PER = arg('per', 60), WORKERS = arg('workers', 6), ENDGAMES = arg('endgames', 40), MINUTES = arg('minutes', 20);
const DEADLINE = Date.now() + MINUTES * 60000;
const ONLY = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : '';
const QUIET = ['develop', 'centre', 'activate', 'files', 'trade'];

// ---------------------------------------------------------------- Stockfish
class Engine {
  constructor() {
    this.p = spawn(ENGINE, [], { stdio: ['pipe', 'pipe', 'ignore'] });
    this.buf = ''; this.wait = null;
    this.p.stdout.on('data', d => {
      this.buf += d;
      let i;
      while ((i = this.buf.indexOf('\n')) >= 0) { const line = this.buf.slice(0, i).trim(); this.buf = this.buf.slice(i + 1); if (this.wait) this.wait(line); }
    });
    this.send('uci'); this.send('setoption name Threads value 1'); this.send('setoption name Hash value 32');
  }
  send(s) { this.p.stdin.write(s + '\n'); }
  /** Lines: [{uci, score: {cp}|{mate}, pv}] best first, scores for the side to move. */
  analyse(fen, depth, multipv = 1) {
    return new Promise(res => {
      const lines = {};
      this.wait = line => {
        if (line.startsWith('info') && line.includes(' pv ') && line.includes(' score ')) {
          const k = +(line.match(/ multipv (\d+)/) || [0, 1])[1];
          const s = line.match(/ score (cp|mate) (-?\d+)/);
          const pv = line.split(' pv ')[1].split(' ');
          lines[k] = { uci: pv[0], score: { [s[1]]: +s[2] }, pv };
        } else if (line.startsWith('bestmove')) { this.wait = null; res(Object.keys(lines).sort((a, b) => a - b).map(k => lines[k])); }
      };
      this.send(`setoption name MultiPV value ${multipv}`);
      this.send(`position fen ${fen}`);
      this.send(`go depth ${depth}`);
    });
  }
  quit() { this.send('quit'); }
}
const winChance = s => s.mate !== undefined ? (s.mate > 0 ? 100 : 0) : 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * s.cp)) - 1);

let seed = 20261111;
const rand = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = a => a[Math.floor(rand() * a.length)];

// ---------------------------------------------------------------- quiet positions
const found = Object.fromEntries(QUIET.map(k => [k, []]));
const seen = new Set();
const full = () => QUIET.every(k => found[k].length >= PER) || Date.now() > DEADLINE;

/** Is this position a good strategy puzzle? Adds it to `found` if so. */
async function consider(eng, c, ply, lineId, game) {
  const key = c.key();
  if (seen.has(key) || c.inCheck()) return;
  seen.add(key);
  const legal = c.moves();
  const ideas = new Set(legal.map(m => ideaOf(c, m, ply)).filter(Boolean));
  // Ideas this position could still add (not full, and not already taken from this game).
  const open = [...ideas].filter(k => found[k].length < PER && !found[k].some(r => r.game === game));
  if (!open.length) return;
  const lines = await eng.analyse(c.fen(), 14, 7);
  if (lines.length < 5 || lines.some(l => l.score.mate !== undefined)) return;
  const best = lines[0], cp = best.score.cp, wb = winChance(best.score);
  const bm = c.find(best.uci), tb = c.clone(); tb.make(bm);
  if (tb.inCheck()) return;                                // a checking move is tactics, not strategy
  // The idea move: the best move if it follows an idea, otherwise a move about as good that does.
  const good = lines.filter(l => winChance(l.score) >= wb - 4);
  let k = ideaOf(c, bm, ply), idea = best;
  if (!k || !open.includes(k)) {
    k = null;
    for (const l of good.slice(1)) { const t = ideaOf(c, c.find(l.uci), ply); if (t && open.includes(t)) { k = t; idea = l; break; } }
  }
  if (!k) return;
  if (k !== 'trade' && bm.captured) return;                // a capture as the best move: probably tactics
  if (k === 'trade' ? (cp < 150 || cp > 800 || ahead(c, c.turn) < 2) : (cp < -120 || cp > 250)) return;
  // The idea has to matter: at least half the moves about as good as the best follow
  // it, and the strongest move that doesn't follow it and isn't about as good (the
  // tempting alternative, for the explanation) is clearly worse.
  const onIdea = l => ideaOf(c, c.find(l.uci), ply) === k;
  if (good.filter(onIdea).length * 2 < good.length) return;
  const tempt = lines.find(l => !onIdea(l) && winChance(l.score) <= wb - 5);
  if (!tempt) return;
  const gap = wb - winChance(tempt.score);
  // Keep it varied: one position per game for each idea, a few per opening line,
  // and no single answer (castling, say) for more than about one in seven.
  if (found[k].some(r => r.game === game)) return;
  if (found[k].filter(r => r.line === lineId).length >= Math.ceil(PER / 8)) return;
  const san = c.san(c.find(idea.uci));
  if (found[k].filter(r => r.san === san).length >= Math.max(2, Math.ceil(PER / 7))) return;
  const rating = Math.round(Math.max(700, Math.min(1500,
    800 + { develop: 0, centre: 60, files: 160, trade: 120, activate: 260 }[k] + (4 - good.length) * 50 + (gap < 9 ? 60 : 0) + (idea === best ? 0 : 40))));
  found[k].push({ fen: c.fen(), good: good.map(l => l.uci), idea: idea.uci, tempt: tempt.uci, drop: cp - tempt.score.cp, rating, line: lineId, cp, game, san });
  process.stdout.write(`\r${QUIET.map(q => `${q} ${found[q].length}`).join(' · ')}   `);
}

/** One engine game from an opening line: a few opening moves, then near-best moves with some randomness. */
let games = 0;
async function engineGame(eng, line) {
  const game = ++games;
  const c = new Chess(), sans = line.moves.split(' ');
  // Half the games leave the book early, so there are positions to practise developing and the centre.
  const cut = rand() < 0.5 ? 2 + Math.floor(rand() * 5) : 4 + Math.floor(rand() * Math.max(1, sans.length - 3));
  let ply = 0;
  for (const s of sans.slice(0, cut)) { if (!c.move(s)) break; ply++; }
  // Some games start a piece up for one side, so there are positions to practise trading when ahead.
  let decided = 90;
  if (found.trade.length < PER && rand() < 0.4) {
    const side = rand() < 0.5 ? 'w' : 'b', want = side === 'w' ? 'nb' : 'NB';
    const minors = c.board.map((p, s) => (p && want.includes(p) ? s : -1)).filter(s => s >= 0);
    if (minors.length) {
      const x = c.clone(); x.board[pick(minors)] = null;
      const y = new Chess(x.fen());
      if (!y.inCheck(y.turn === 'w' ? 'b' : 'w')) { c.load(y.fen()); decided = 97; }
    }
  }
  while (ply < 90 && !full() && !c.outcome()) {
    await consider(eng, c, ply, line.id, game);
    const lines = await eng.analyse(c.fen(), 8, 3);
    if (!lines.length) break;
    const wb = winChance(lines[0].score);
    if (wb > decided || wb < 100 - decided) break;         // decided: no more strategy here
    const ok = lines.filter(l => winChance(l.score) >= wb - 5);
    if (!c.move(pick(ok).uci)) break;
    ply++;
  }
}

// ---------------------------------------------------------------- endgames
const SQ = n => 'abcdefgh'[n % 8] + (8 - Math.floor(n / 8));
const near = (a, b) => Math.max(Math.abs(a % 8 - b % 8), Math.abs(Math.floor(a / 8) - Math.floor(b / 8)));
function fenOf(pieces, turn) {
  const rows = [];
  for (let r = 0; r < 8; r++) {
    let s = '', e = 0;
    for (let f = 0; f < 8; f++) { const p = pieces[r * 8 + f]; if (p) { if (e) s += e; e = 0; s += p; } else e++; }
    rows.push(s + (e || ''));
  }
  return `${rows.join('/')} ${turn} - - 0 1`;
}
/** The same position with the colours swapped (and the board turned round), so you play both sides. */
function swapColours(fen) {
  const [b, t] = fen.split(' ');
  const swapped = b.split('/').reverse().map(r => [...r].map(ch => /[a-z]/.test(ch) ? ch.toUpperCase() : /[A-Z]/.test(ch) ? ch.toLowerCase() : ch).join('')).join('/');
  return `${swapped} ${t === 'w' ? 'b' : 'w'} - - 0 1`;
}
function randomPosition(extra) {
  for (;;) {
    // Place each piece on a random square that suits it (start again if there's none).
    const sq = new Set(), take = ok => { for (let i = 0; i < 300; i++) { const s = Math.floor(rand() * 64); if (!sq.has(s) && ok(s)) { sq.add(s); return s; } } return -1; };
    const K = take(() => true), k = take(s => near(s, K) > 1);
    const pieces = { [K]: 'K', [k]: 'k' };
    let placed = k >= 0;
    for (const [p, ok] of extra) { const s = placed ? take(x => ok(x, K, k)) : -1; if (s < 0) placed = false; else pieces[s] = p; }
    if (!placed) continue;
    const fen = fenOf(pieces, 'w'), c = new Chess(fen);
    const black = new Chess(fenOf(pieces, 'b'));
    if (black.inCheck()) continue;                          // the side not to move can't be in check
    if (!c.moves().length) continue;
    return fen;
  }
}

/** Endgame positions, found by every engine at once (they share the counts and the list). */
async function endgames() {
  const rows = [], want = { q: ENDGAMES * 0.5, r: ENDGAMES * 0.5, p: ENDGAMES }, got = { q: 0, r: 0, p: 0 };
  await Promise.all(engines.map(eng => endgameWorker(eng, rows, want, got)));
  return rows;
}

async function endgameWorker(eng, rows, want, got) {
  let tries = 0;
  while ((got.q < want.q || got.r < want.r || got.p < want.p) && tries++ < 20000) {
    const kind = got.q < want.q ? 'q' : got.r < want.r ? 'r' : 'p';
    if (kind !== 'p') {
      const fen = randomPosition([[kind.toUpperCase(), () => true]]);
      const [l] = await eng.analyse(fen, 18);
      const m = l && l.score.mate;
      const [lo, hi] = kind === 'q' ? [6, 10] : [11, 17];
      if (!m || m < lo || m > hi || got[kind] >= want[kind]) continue;
      got[kind]++;
      rows.push({ fen: got[kind] % 2 ? fen : swapColours(fen), concept: 'basicmate', idea: null, good: [], playout: true, mate: m,
        rating: kind === 'q' ? 760 + (m - lo) * 30 : 980 + (m - lo) * 25 });
    } else {
      const fen = randomPosition([['P', (s, K, k) => s >= 24 && s < 48 && near(s, k) <= 3 && near(s, K) <= 3]]);
      const c = new Chess(fen);
      // Their king must be able to catch the pawn, or it's only a race: then your king has to lead.
      const ps = c.board.indexOf('P'), ks = c.board.indexOf('k'), row = Math.floor(ps / 8);
      if (near(ks, ps % 8) > row - (row === 6 ? 1 : 0)) continue;
      const [l] = await eng.analyse(fen, 16);
      if (!l || !(l.score.mate > 0 || l.score.cp >= 500)) continue;
      // How many moves keep the win? A lesson needs at least one that throws it away.
      let wins = 0, losesWithKing = false;
      for (const m of c.moves()) {
        const x = c.clone(); x.make(m);
        const [r] = await eng.analyse(x.fen(), 12);
        const mine = r ? { cp: r.score.cp !== undefined ? -r.score.cp : undefined, mate: r.score.mate !== undefined ? -r.score.mate : undefined } : { cp: 0 };
        const won = mine.mate > 0 || mine.cp >= 500;
        if (won) wins++; else if (m.piece === 'K') losesWithKing = true;
      }
      if (!losesWithKing || wins > 3 || got.p >= want.p) continue;
      got.p++;
      rows.push({ fen: got.p % 2 ? fen : swapColours(fen), concept: 'kpawn', idea: null, good: [], playout: true,
        rating: 900 + (3 - wins) * 110 });
    }
    process.stdout.write(`\rendgames: queen ${got.q} · rook ${got.r} · pawn ${got.p}   `);
  }
}

// ---------------------------------------------------------------- run
const engines = Array.from({ length: WORKERS }, () => new Engine());
const lines = ALL_LINES.slice();
let next = 0;
await Promise.all(engines.map(async eng => {
  while (ONLY !== 'endgames' && !full() && next < lines.length * 40) {
    const line = lines[next++ % lines.length];
    await engineGame(eng, line);
  }
}));
console.log();
const eg = ONLY === 'quiet' ? [] : await endgames();
console.log();
engines.forEach(e => e.quit());

const id = s => { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return 'S' + (h >>> 0).toString(36); };
const out = [];
for (const k of QUIET) for (const r of found[k]) out.push({ id: id(r.fen), fen: r.fen, moves: [], good: r.good, idea: r.idea, tempt: r.tempt, drop: r.drop, rating: r.rating, popularity: 0, themes: 'strategy ' + k, concept: k });
for (const r of eg) out.push({ id: id(r.fen), fen: r.fen, moves: [], good: r.good, idea: r.idea, rating: r.rating, popularity: 0, themes: 'strategy ' + r.concept, concept: r.concept, playout: true, ...(r.mate ? { mate: r.mate } : {}) });
if (ONLY && existsSync(OUT)) {   // keep the other half of what's there
  const keep = readFileSync(OUT, 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l)).filter(r => (ONLY === 'endgames') !== !!r.playout);
  out.unshift(...keep);
}
writeFileSync(OUT, out.map(r => JSON.stringify(r)).join('\n') + '\n');
console.log(`Wrote ${out.length} positions to ${OUT}`);

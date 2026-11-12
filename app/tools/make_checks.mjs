// Makes app/data/safety_checks.jsonl: the positions for "Is it safe?", a drill
// where you're shown a move and decide whether it's safe to play.
//   node app/tools/make_checks.mjs [--per 150] [--workers 6]
//
// Every position is the one just before a Lichess puzzle (data/lichess_library.jsonl):
// the side to move is about to blunder. Half the positions keep that blunder as an
// unsafe move (the engine confirms it throws away at least 20 points of winning
// chances). The other half get a safe move instead: one the engine rates within a
// few points of the best, chosen to look risky (a capture, or a piece landing where
// it can be taken) but safe by simple counting, so you can see why it's fine.
// Bare king-and-pawn endings are left out: there, safety is about the race.
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Chess, VALUE } from '../web/chess.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const ENGINE = join(HERE, '..', 'engine', 'stockfish');
const SRC = join(HERE, '..', 'data', 'lichess_library.jsonl');
const OUT = join(HERE, '..', 'data', 'safety_checks.jsonl');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? +process.argv[i + 1] : d; };
const PER = arg('per', 150), WORKERS = arg('workers', 6);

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
/** Winning chances for the side that just moved, from the engine's look at the position after. */
const afterChance = lines => lines.length ? 100 - winChance(lines[0].score) : 50;

let seed = 20261112;
const rand = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/**
 * Is the moved piece safe on its square by simple counting? Not attacked; or
 * defended and only attacked by pieces worth at least as much; or the capture
 * it made is worth at least what it could lose. Returns how risky it looks (0
 * plain, 1 a capture, 2 standing where it can be taken), or -1 if counting says unsafe.
 */
function looks(c, uci) {
  const m = c.find(uci);
  if (!m || m.promotion || m.castle) return -1;
  const after = c.clone(); after.move(uci);
  const me = c.turn, them = me === 'w' ? 'b' : 'w', piece = after.board[m.to].toLowerCase();
  if (piece === 'k') return -1;
  const took = m.captured ? VALUE[m.captured.toLowerCase()] : 0;
  const hitters = after.attackers(m.to, them);
  if (!hitters.length) return m.captured ? 1 : 0;
  const defended = after.attackers(m.to, me).length > 0;
  const cheapest = Math.min(...hitters.map(s => VALUE[after.board[s].toLowerCase()] || 0));
  const fair = defended && (cheapest >= VALUE[piece] || took >= VALUE[piece]);
  return fair ? 2 : -1;
}

const rows = readFileSync(SRC, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l));
for (let i = rows.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [rows[i], rows[j]] = [rows[j], rows[i]]; }

const out = { unsafe: [], safe: [] };
let next = 0, tried = 0;
const done = () => out.unsafe.length >= PER && out.safe.length >= PER;

async function worker() {
  const eng = new Engine();
  while (!done() && next < rows.length) {
    const r = rows[next++], n = tried++;
    const c = new Chess(r.fen), blunder = r.moves[0];
    if (c.inCheck() || c.moves().length < 6 || !c.find(blunder)) continue;
    if (c.board.filter(x => x && !'pPkK'.includes(x)).length < 2) continue;   // bare pawn endings are about the race, not safety
    const want = out.unsafe.length >= PER ? 'safe' : out.safe.length >= PER ? 'unsafe' : n % 2 ? 'safe' : 'unsafe';
    const lines = await eng.analyse(r.fen, 14, 5);
    if (!lines.length) continue;
    const wb = winChance(lines[0].score);
    if (wb < 30 || wb > 90) continue;   // already lost, or winning anyway: nothing to keep safe
    if (want === 'unsafe') {
      if (lines.some(l => l.uci === blunder && winChance(l.score) >= wb - 5)) continue;
      const a = c.clone(); a.move(blunder);
      const wa = afterChance(await eng.analyse(a.fen(), 14));
      if (wb - wa < 20) continue;
      out.unsafe.push({ id: r.id + 'u', fen: r.fen, uci: blunder, safe: false, line: r.moves.slice(1), theme: r.concept, rating: r.rating });
    } else {
      const ok = lines.filter(l => l.uci !== blunder && winChance(l.score) >= wb - 3)
        .map(l => ({ uci: l.uci, look: looks(c, l.uci) })).filter(x => x.look > 0)
        .sort((x, y) => y.look - x.look);
      if (!ok.length) continue;
      const u = ok[0].uci, a = c.clone(); a.move(u);
      const wa = afterChance(await eng.analyse(a.fen(), 16));   // a deeper second look
      if (wa < wb - 5) continue;
      out.safe.push({ id: r.id + 's', fen: r.fen, uci: u, safe: true, line: [], theme: ok[0].look === 2 ? 'defended' : 'capture', rating: r.rating });
    }
    if ((out.safe.length + out.unsafe.length) % 20 === 0) console.log(`${out.unsafe.length} unsafe, ${out.safe.length} safe (${tried} looked at)`);
  }
  eng.quit();
}

await Promise.all(Array.from({ length: WORKERS }, worker));
const all = [...out.unsafe.slice(0, PER), ...out.safe.slice(0, PER)];
writeFileSync(OUT, all.map(x => JSON.stringify(x)).join('\n') + '\n');
console.log(`Wrote ${all.length} positions to ${OUT}`);
process.exit(0);

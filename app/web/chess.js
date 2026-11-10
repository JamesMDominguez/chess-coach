// The rules of chess: positions, legal moves, SAN, FEN and PGN.
// Squares are 0..63 in FEN order: 0 = a8, 7 = h8, 56 = a1, 63 = h1.
// Pieces are FEN letters: uppercase white, lowercase black; null is empty.

export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const FILES = 'abcdefgh';
export const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
export const NAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

export const sqName = s => FILES[s % 8] + (8 - Math.floor(s / 8));
export const sqIndex = n => FILES.indexOf(n[0]) + (8 - Number(n[1])) * 8;
const file = s => s % 8, rank = s => 7 - Math.floor(s / 8);   // rank 0 = first rank
const colorOf = p => p && (p === p.toUpperCase() ? 'w' : 'b');
const at = (f, r) => (f < 0 || f > 7 || r < 0 || r > 7) ? -1 : (7 - r) * 8 + f;

const KNIGHT = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
const KING = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
const ROOK = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const BISHOP = [[1, 1], [1, -1], [-1, 1], [-1, -1]];

export class Chess {
  constructor(fen = START) { this.load(fen); }

  load(fen) {
    const [placement, turn, castling, ep, half, full] = fen.trim().split(/\s+/);
    this.board = [];
    for (const ch of placement.replace(/\//g, '')) {
      if (/\d/.test(ch)) for (let i = 0; i < +ch; i++) this.board.push(null);
      else this.board.push(ch);
    }
    if (this.board.length !== 64) throw new Error('Bad FEN: ' + fen);
    this.turn = turn || 'w';
    this.castling = castling && castling !== '-' ? castling : '';
    this.ep = ep && ep !== '-' ? sqIndex(ep) : -1;
    this.half = +(half || 0);
    this.full = +(full || 1);
    this.history = [];          // {move, state} for undo
    this.seen = [this.key()];   // position keys, for threefold repetition
    this.startFen = this.fen();
    return this;
  }

  clone() {
    const c = new Chess(this.startFen);
    for (const h of this.history) c.make(h.move);
    return c;
  }

  fen() {
    let rows = [];
    for (let r = 0; r < 8; r++) {
      let row = '', empty = 0;
      for (let f = 0; f < 8; f++) {
        const p = this.board[r * 8 + f];
        if (!p) { empty++; continue; }
        if (empty) { row += empty; empty = 0; }
        row += p;
      }
      rows.push(row + (empty || ''));
    }
    return `${rows.join('/')} ${this.turn} ${this.castling || '-'} ${this.ep >= 0 ? sqName(this.ep) : '-'} ${this.half} ${this.full}`;
  }

  key() { return this.fen().split(' ').slice(0, 4).join(' '); }

  get(sq) { return this.board[typeof sq === 'string' ? sqIndex(sq) : sq]; }
  kingSquare(color) { return this.board.indexOf(color === 'w' ? 'K' : 'k'); }

  /** Is square `s` attacked by any piece of colour `by`? */
  attacked(s, by) {
    const f = file(s), r = rank(s), B = this.board;
    const is = (sq, type) => sq >= 0 && B[sq] && colorOf(B[sq]) === by && B[sq].toLowerCase() === type;
    const dir = by === 'w' ? -1 : 1;   // a white pawn attacking s sits one rank below
    if (is(at(f - 1, r + dir), 'p') || is(at(f + 1, r + dir), 'p')) return true;
    for (const [df, dr] of KNIGHT) if (is(at(f + df, r + dr), 'n')) return true;
    for (const [df, dr] of KING) if (is(at(f + df, r + dr), 'k')) return true;
    const slide = (dirs, types) => {
      for (const [df, dr] of dirs) {
        for (let i = 1; ; i++) {
          const t = at(f + df * i, r + dr * i);
          if (t < 0) break;
          if (B[t]) { if (colorOf(B[t]) === by && types.includes(B[t].toLowerCase())) return true; break; }
        }
      }
      return false;
    };
    return slide(ROOK, 'rq') || slide(BISHOP, 'bq');
  }

  /** Squares of `by` pieces attacking `s` (used by the coach's explanations). */
  attackers(s, by) {
    const out = [];
    for (let i = 0; i < 64; i++) {
      const p = this.board[i];
      if (!p || colorOf(p) !== by) continue;
      if (this.pseudo(i, true).some(m => m.to === s)) out.push(i);
    }
    return out;
  }

  inCheck(color = this.turn) {
    const k = this.kingSquare(color);
    return k >= 0 && this.attacked(k, color === 'w' ? 'b' : 'w');
  }

  /** Pseudo-legal moves of the piece on `from` (attacksOnly: pawn captures to any square, no castling). */
  pseudo(from, attacksOnly = false) {
    const B = this.board, p = B[from];
    if (!p) return [];
    const us = colorOf(p), them = us === 'w' ? 'b' : 'w', type = p.toLowerCase();
    const f = file(from), r = rank(from), moves = [];
    const add = (to, extra = {}) => moves.push({ from, to, piece: p, captured: B[to] || null, ...extra });
    if (type === 'p') {
      const dir = us === 'w' ? 1 : -1, startRank = us === 'w' ? 1 : 6, lastRank = us === 'w' ? 7 : 0;
      const pushPromo = (to, extra) => {
        if (rank(to) === lastRank) for (const promo of 'qrbn') add(to, { ...extra, promotion: promo });
        else add(to, extra);
      };
      for (const df of [-1, 1]) {
        const t = at(f + df, r + dir);
        if (t < 0) continue;
        if (attacksOnly) { add(t); continue; }
        if (B[t] && colorOf(B[t]) === them) pushPromo(t);
        else if (t === this.ep) add(t, { ep: true, captured: us === 'w' ? 'p' : 'P' });
      }
      if (attacksOnly) return moves;
      const one = at(f, r + dir);
      if (one >= 0 && !B[one]) {
        pushPromo(one);
        const two = at(f, r + 2 * dir);
        if (r === startRank && !B[two]) add(two, { double: true });
      }
      return moves;
    }
    const steps = type === 'n' ? KNIGHT : type === 'k' ? KING : null;
    if (steps) {
      for (const [df, dr] of steps) {
        const t = at(f + df, r + dr);
        if (t >= 0 && colorOf(B[t]) !== us) add(t);
      }
    } else {
      const dirs = type === 'r' ? ROOK : type === 'b' ? BISHOP : [...ROOK, ...BISHOP];
      for (const [df, dr] of dirs) {
        for (let i = 1; ; i++) {
          const t = at(f + df * i, r + dr * i);
          if (t < 0) break;
          if (!B[t]) { add(t); continue; }
          if (colorOf(B[t]) === them) add(t);
          break;
        }
      }
    }
    if (type === 'k' && !attacksOnly) {
      const rights = us === 'w' ? ['K', 'Q'] : ['k', 'q'];
      const home = us === 'w' ? 60 : 4;
      if (from === home && !this.attacked(home, them)) {
        if (this.castling.includes(rights[0]) && !B[home + 1] && !B[home + 2] && B[home + 3] === (us === 'w' ? 'R' : 'r')
          && !this.attacked(home + 1, them) && !this.attacked(home + 2, them)) add(home + 2, { castle: 'k' });
        if (this.castling.includes(rights[1]) && !B[home - 1] && !B[home - 2] && !B[home - 3] && B[home - 4] === (us === 'w' ? 'R' : 'r')
          && !this.attacked(home - 1, them) && !this.attacked(home - 2, them)) add(home - 2, { castle: 'q' });
      }
    }
    return moves;
  }

  /** All legal moves (optionally only from one square). */
  moves(from = null) {
    const out = [];
    const squares = from === null ? [...Array(64).keys()] : [typeof from === 'string' ? sqIndex(from) : from];
    for (const s of squares) {
      if (colorOf(this.board[s]) !== this.turn) continue;
      for (const m of this.pseudo(s)) {
        this.make(m);
        const ok = !this.inCheck(colorOf(m.piece));
        this.undo();
        if (ok) out.push(m);
      }
    }
    return out;
  }

  /** Play a move object (from moves()) without checking it. */
  make(m) {
    const state = { castling: this.castling, ep: this.ep, half: this.half, full: this.full };
    this.history.push({ move: m, state });
    const B = this.board, us = colorOf(m.piece);
    B[m.to] = m.promotion ? (us === 'w' ? m.promotion.toUpperCase() : m.promotion) : m.piece;
    B[m.from] = null;
    if (m.ep) B[m.to + (us === 'w' ? 8 : -8)] = null;
    if (m.castle === 'k') { B[m.to - 1] = B[m.to + 1]; B[m.to + 1] = null; }
    if (m.castle === 'q') { B[m.to + 1] = B[m.to - 2]; B[m.to - 2] = null; }
    // Castling rights: a king or rook moving, or a rook being captured.
    const lose = { 60: 'KQ', 4: 'kq', 63: 'K', 56: 'Q', 7: 'k', 0: 'q' };
    for (const s of [m.from, m.to]) if (lose[s]) this.castling = this.castling.replace(new RegExp(`[${lose[s]}]`, 'g'), '');
    this.ep = m.double ? (m.from + m.to) / 2 : -1;
    this.half = (m.piece.toLowerCase() === 'p' || m.captured) ? 0 : this.half + 1;
    if (us === 'b') this.full++;
    this.turn = us === 'w' ? 'b' : 'w';
    this.seen.push(this.key());
    return m;
  }

  undo() {
    const h = this.history.pop();
    if (!h) return null;
    const m = h.move, B = this.board, us = colorOf(m.piece);
    B[m.from] = m.piece;
    B[m.to] = m.ep ? null : m.captured;
    if (m.ep) B[m.to + (us === 'w' ? 8 : -8)] = m.captured;
    if (m.castle === 'k') { B[m.to + 1] = B[m.to - 1]; B[m.to - 1] = null; }
    if (m.castle === 'q') { B[m.to - 2] = B[m.to + 1]; B[m.to + 1] = null; }
    Object.assign(this, h.state);
    this.turn = us;
    this.seen.pop();
    return m;
  }

  /** SAN for a legal move in the current position. */
  san(m) {
    let s;
    const type = m.piece.toLowerCase();
    if (m.castle) s = m.castle === 'k' ? 'O-O' : 'O-O-O';
    else if (type === 'p') {
      s = (m.captured ? FILES[file(m.from)] + 'x' : '') + sqName(m.to) + (m.promotion ? '=' + m.promotion.toUpperCase() : '');
    } else {
      const rivals = this.moves().filter(o => o.piece === m.piece && o.to === m.to && o.from !== m.from);
      let dis = '';
      if (rivals.length) {
        const sameFile = rivals.some(o => file(o.from) === file(m.from));
        const sameRank = rivals.some(o => rank(o.from) === rank(m.from));
        if (!sameFile) dis = FILES[file(m.from)];
        else if (!sameRank) dis = String(rank(m.from) + 1);
        else dis = sqName(m.from);
      }
      s = type.toUpperCase() + dis + (m.captured ? 'x' : '') + sqName(m.to);
    }
    this.make(m);
    if (this.inCheck()) s += this.moves().length ? '+' : '#';
    this.undo();
    return s;
  }

  uci(m) { return sqName(m.from) + sqName(m.to) + (m.promotion || ''); }

  /** Find a legal move from SAN ("Nf3"), UCI ("g1f3") or {from, to, promotion}. */
  find(x) {
    const legal = this.moves();
    if (typeof x === 'object') {
      const from = typeof x.from === 'string' ? sqIndex(x.from) : x.from;
      const to = typeof x.to === 'string' ? sqIndex(x.to) : x.to;
      return legal.find(m => m.from === from && m.to === to && (m.promotion || null) === (m.promotion ? (x.promotion || 'q') : null)) || null;
    }
    const str = x.trim();
    if (/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(str)) {
      return legal.find(m => this.uci(m) === str) || null;
    }
    const clean = str.replace(/[+#!?]+$/g, '').replace(/^0-0-0$/, 'O-O-O').replace(/^0-0$/, 'O-O').replace(/e\.p\.$/, '').replace(/=?([QRBN])$/, '=$1');
    return legal.find(m => this.san(m).replace(/[+#]$/, '') === clean)
      // Over-specified SAN like "Ngf3" when no rival exists, or a pawn capture written "exd6" etc.
      || legal.find(m => {
        const s = this.san(m).replace(/[+#]$/, '');
        const type = m.piece.toLowerCase();
        if (type === 'p' || m.castle) return false;
        const mm = clean.match(/^([KQRBN])([a-h])?([1-8])?x?([a-h][1-8])$/);
        return mm && mm[1] === type.toUpperCase() && mm[4] === sqName(m.to)
          && (!mm[2] || FILES[file(m.from)] === mm[2]) && (!mm[3] || String(rank(m.from) + 1) === mm[3]) && s;
      }) || null;
  }

  /** Play a move given as SAN, UCI or {from,to,promotion}. Returns the move (with .san) or null. */
  move(x) {
    const m = this.find(x);
    if (!m) return null;
    m.san = this.san(m);
    m.uci = this.uci(m);
    return this.make(m);
  }

  isCheckmate() { return this.inCheck() && this.moves().length === 0; }
  isStalemate() { return !this.inCheck() && this.moves().length === 0; }
  insufficient() {
    const rest = this.board.filter(p => p && p.toLowerCase() !== 'k');
    if (rest.length === 0) return true;
    if (rest.length === 1 && 'nb'.includes(rest[0].toLowerCase())) return true;
    if (rest.every(p => p.toLowerCase() === 'b')) {
      const shades = new Set(this.board.map((p, i) => p && p.toLowerCase() === 'b' ? (file(i) + rank(i)) % 2 : null).filter(x => x !== null));
      return shades.size === 1;
    }
    return false;
  }
  repetition() { const k = this.key(); return this.seen.filter(x => x === k).length >= 3; }

  /** null while the game goes on, else {result: '1-0'|'0-1'|'1/2-1/2', reason}. */
  outcome() {
    if (this.moves().length === 0) {
      if (this.inCheck()) return { result: this.turn === 'w' ? '0-1' : '1-0', reason: 'checkmate' };
      return { result: '1/2-1/2', reason: 'stalemate' };
    }
    if (this.insufficient()) return { result: '1/2-1/2', reason: 'not enough pieces to checkmate' };
    if (this.repetition()) return { result: '1/2-1/2', reason: 'threefold repetition' };
    if (this.half >= 100) return { result: '1/2-1/2', reason: 'the 50-move rule' };
    return null;
  }

  /** Material from white's point of view (pawns = 1). */
  material() {
    let n = 0;
    for (const p of this.board) if (p) n += (colorOf(p) === 'w' ? 1 : -1) * VALUE[p.toLowerCase()];
    return n;
  }

  sanHistory() {
    const c = new Chess(this.startFen), out = [];
    for (const h of this.history) { out.push(c.san(h.move)); c.make(h.move); }
    return out;
  }

  pgn(headers = {}) {
    const sans = this.sanHistory();
    const start = new Chess(this.startFen);
    let n = start.full, white = start.turn === 'w', text = '';
    sans.forEach((s, i) => {
      if (white) text += `${n}. ${s} `;
      else { if (i === 0) text += `${n}... `; text += `${s} `; n++; }
      white = !white;
    });
    if (this.startFen !== START) headers = { ...headers, SetUp: '1', FEN: this.startFen };
    const head = Object.entries(headers).map(([k, v]) => `[${k} "${String(v).replace(/"/g, "'")}"]`).join('\n');
    return (head ? head + '\n\n' : '') + text + (headers.Result || '*');
  }
}

export const colorOfPiece = colorOf;

/** Split a file of PGN games into [{headers, moves: [san...]}]. */
export function parsePGN(text) {
  const games = [];
  const chunks = text.replace(/\r/g, '').split(/\n\s*\n(?=\[)/);
  for (const chunk of chunks) {
    if (!chunk.trim()) continue;
    const headers = {};
    let body = chunk.replace(/^\s*\[(\w+)\s+"((?:[^"\\]|\\.)*)"\]\s*$/gm, (_, k, v) => { headers[k] = v; return ''; });
    body = body.replace(/\{[^}]*\}/g, ' ').replace(/;[^\n]*/g, ' ');
    while (/\([^()]*\)/.test(body)) body = body.replace(/\([^()]*\)/g, ' ');   // side lines
    body = body.replace(/\$\d+/g, ' ').replace(/\d+\.(\.\.)?/g, ' ').replace(/(1-0|0-1|1\/2-1\/2|\*)\s*$/, ' ');
    const moves = body.split(/\s+/).filter(t => t && !/^\.+$/.test(t));
    games.push({ headers, moves });
  }
  return games;
}

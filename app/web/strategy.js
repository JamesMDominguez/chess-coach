// Strategy: the second part of the skill path, for positions with no tactic.
// What each idea is (STRATEGY), how to recognise a move that follows it
// (classify), and the words for a puzzle about it (strategyConcept).
// tools/make_strategy.mjs uses the same rules to pick the positions, so a
// puzzle's idea and its explanation always agree.
import { Chess, NAME, VALUE, sqName } from './chess.js';
import { ic } from './icons.js';

// "Find a good plan" (quiet-move mistakes from your own games) comes after the ideas it mixes.
export const STRATEGY_STEPS = ['develop', 'centre', 'activate', 'files', 'trade', 'plan', 'basicmate', 'kpawn'];
/** Steps you play out against the computer instead of finding one move. */
export const PLAYOUT = { basicmate: true, kpawn: true };

export const STRATEGY = {
  develop: { name: 'Develop your pieces', icon: ic('c-develop'),
    lesson: 'In the opening, every move should bring a new piece into the game. Knights and bishops first, then castle, then connect your rooks. A piece still at home can’t help.',
    example: { fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3', move: 'f1c4', caption: 'Bc4 brings a new piece out and gets White ready to castle.' } },
  centre: { name: 'Take the centre', icon: ic('c-centre'),
    lesson: 'The four middle squares (d4, e4, d5, e5) matter most. Pawns there control key squares, give your pieces room, and squeeze your opponent’s.',
    example: { fen: 'rnbqkb1r/pppppppp/5n2/8/4P3/2N5/PPPP1PPP/R1BQKBNR b KQkq - 2 2', move: 'e7e5', caption: '…e5 puts a pawn in the centre and frees Black’s bishop.' } },
  activate: { name: 'Improve your worst piece', icon: ic('c-activate'),
    lesson: 'No tactic and no clear plan? Find the piece doing the least, the one that reaches the fewest squares, and give it a better job.',
    example: { fen: 'r4rk1/pp3ppp/2p5/3p4/3P4/2N1P3/PP3PPP/R4RK1 w - - 0 15', move: 'c3e2', caption: 'The knight heads for f4, a better square than c3.' } },
  files: { name: 'Rooks on open files', icon: ic('c-files'),
    lesson: 'Rooks need open lines. Put them on files with none of your own pawns, where they can push into your opponent’s position, often all the way to the 7th rank.',
    example: { fen: '3r2k1/pp3ppp/8/8/8/8/PP3PPP/R5K1 w - - 0 20', move: 'a1d1', caption: 'Rd1 contests the only open file.' } },
  trade: { name: 'Trade when ahead', icon: ic('c-trade'),
    lesson: 'When you’re ahead in material, trade pieces (not pawns). Each trade makes your extra material count for more, and leaves your opponent less to attack you with.',
    example: { fen: '3r2k1/5ppp/8/8/8/8/1R3PPP/3R2K1 w - - 0 30', move: 'd1d8', caption: 'A rook up, White trades the other pair: Rxd8+ leaves an easy win.' } },
  basicmate: { name: 'Basic checkmates', icon: ic('c-basicmate'),
    lesson: 'With a queen or a rook against a lone king, push the king to the edge, bring your own king up to help, then mate. Careful: if the king has no moves but isn’t in check, it’s stalemate, a draw.',
    example: { fen: '7k/8/6K1/8/8/8/8/Q7 w - - 0 1', move: 'a1a8', caption: 'Qa8# — the white king covers the escape squares.' } },
  kpawn: { name: 'King and pawn endings', icon: ic('c-kpawn'),
    lesson: 'With one pawn, your king leads the way: get it in front of the pawn. When the kings face each other with one square between, the side NOT to move usually wins that standoff. That’s the opposition.',
    example: { fen: '4k3/8/4K3/4P3/8/8/8/8 w - - 0 1', move: 'e6d6', caption: 'Kd6 keeps the king in front; e6 too early would only draw.' } },
};

const HOME = { w: { 57: 'n', 62: 'n', 58: 'b', 61: 'b' }, b: { 1: 'n', 6: 'n', 2: 'b', 5: 'b' } };
const CENTRE = new Set([27, 28, 35, 36]);   // d5 e5 d4 e4
const colorOf = p => (p === p.toUpperCase() ? 'w' : 'b');
const typeOf = p => p.toLowerCase();
const fileOf = s => s % 8;

/** How many squares the piece on sq can reach (its pseudo-legal moves). */
export function reach(c, sq) { return c.board[sq] ? c.pseudo(sq).length : 0; }

/** Knights and bishops still on their starting squares. */
export function homeMinors(c, color) {
  return Object.entries(HOME[color]).filter(([s, t]) => c.board[s] && c.board[s] === (color === 'w' ? t.toUpperCase() : t)).map(([s]) => +s);
}

/** Material from `color`'s side, in pawns. */
export const ahead = (c, color) => c.material() * (color === 'w' ? 1 : -1);

const ownPawnOnFile = (c, color, f) => c.board.some((p, s) => p === (color === 'w' ? 'P' : 'p') && fileOf(s) === f);
const anyPawnOnFile = (c, f) => c.board.some((p, s) => p && typeOf(p) === 'p' && fileOf(s) === f);

/**
 * Which idea does move m (a move object of c) follow? One of develop, centre,
 * activate, files, trade, or null. ply: how far into the game (for develop).
 */
export function ideaOf(c, m, ply = 99) {
  const me = c.turn, t = typeOf(m.piece);
  // Trade when ahead: an even capture of a piece (not a pawn) while 2+ pawns up.
  if (m.captured && t !== 'p' && typeOf(m.captured) !== 'p' && VALUE[typeOf(m.captured)] === VALUE[t] && ahead(c, me) >= 2) return 'trade';
  if (m.captured) return null;
  if (m.castle || (HOME[me][m.from] === t && ply <= 24)) return 'develop';
  if (t === 'p' && CENTRE.has(m.to)) return 'centre';
  // A rook moving across to a file with none of its own pawns (from one that's less open).
  if (t === 'r' && fileOf(m.to) !== fileOf(m.from) && !ownPawnOnFile(c, me, fileOf(m.to))
      && (ownPawnOnFile(c, me, fileOf(m.from)) || anyPawnOnFile(c, fileOf(m.from)) && !anyPawnOnFile(c, fileOf(m.to)))) return 'files';
  if (t === 'n' || t === 'b' || t === 'r') {
    const before = reach(c, m.from);
    const mine = c.board.map((p, s) => (p && colorOf(p) === me && 'nbr'.includes(typeOf(p)) ? s : -1)).filter(s => s >= 0);
    const worst = Math.min(...mine.map(s => reach(c, s)));
    const x = c.clone(); x.make(m);
    const after = reach(x, m.to);
    if (before <= worst + 1 && before <= 4 && after - before >= 3) return 'activate';
  }
  return null;
}

const FILE = 'abcdefgh';
const name = p => NAME[typeOf(p)];

/**
 * The words for a strategy puzzle (same shape as coach.js's puzzle concepts).
 * fen: the position; uci: the move that shows the idea; key: the step;
 * tempt/drop: the best move that doesn't follow the idea, and how much worse it
 * is (centipawns), for "X looks natural too, but…".
 */
export function strategyConcept(fen, uci, key, tempt = null, drop = 0) {
  const c = new Chess(fen), me = c.turn, m = uci ? c.find(uci) : null;
  const san = m ? c.san(m) : '';
  const out = { key, steps: 1, bestSan: san, prompt: '', hint: '', idea: '' };
  if (key === 'develop') {
    const left = homeMinors(c, me).length;
    Object.assign(out, {
      prompt: left ? `${left > 1 ? `${left} of your pieces are` : 'One of your pieces is'} still at home. Get your army into the game.`
        : 'Your knights and bishops are out, but your king is still in the middle. Finish your development.',
      hint: 'Knights and bishops first, then castle. Which piece hasn’t moved yet?',
      idea: m && m.castle ? `${san} tucks your king away and brings a rook toward the middle. Castle early, then get the rest of your pieces out.`
        : m ? `${san} brings your ${name(m.piece)} out to ${sqName(m.to)}, where it controls more of the board. ${c.full <= 12 ? 'In the opening, every move should bring a new piece into play.' : 'A piece still on its starting square can’t help you.'}` : '' });
  } else if (key === 'centre') {
    Object.assign(out, {
      prompt: 'The middle four squares matter most. How can you claim them?',
      hint: 'A pawn on d4, e4, d5 or e5 controls key squares and gives your pieces room.',
      idea: m ? `${san} puts a pawn on ${sqName(m.to)}, right in the centre. Central pawns control the most important squares and open lines for your pieces.` : '' });
  } else if (key === 'activate') {
    let before = 0, after = 0;
    if (m) { before = reach(c, m.from); const x = c.clone(); x.make(m); after = reach(x, m.to); }
    Object.assign(out, {
      prompt: 'No tactic here. Which of your pieces is doing the least? Give it a better job.',
      hint: 'Count how many squares each of your pieces can reach. Improve the one with the fewest.',
      idea: m ? `Your ${name(m.piece)} on ${sqName(m.from)} could only reach ${before} square${before === 1 ? '' : 's'}. From ${sqName(m.to)} it reaches ${after}. When there’s no tactic, improve your worst piece.` : '' });
  } else if (key === 'files') {
    const f = m ? FILE[fileOf(m.to)] : '', open = m && !anyPawnOnFile(c, fileOf(m.to));
    Object.assign(out, {
      prompt: 'Rooks love open lines. Where would one of your rooks be strongest?',
      hint: 'Look for a file with none of your own pawns on it.',
      idea: m ? `${san} puts your rook on the ${open ? 'open' : 'half-open'} ${f}-file, where none of your pawns block it. From there it can push into their position.` : '' });
  } else if (key === 'trade') {
    const n = ahead(c, me);
    Object.assign(out, {
      prompt: `You’re ahead in material. How can you make the game simpler?`,
      hint: 'Trading pieces when you’re ahead makes your extra material count for more.',
      idea: m ? `You’re ${n} point${n === 1 ? '' : 's'} up, so ${san} swaps your ${name(m.piece)} for their ${name(m.captured)}. Every even trade brings you closer to a simple winning endgame.` : '' });
  } else if (key === 'basicmate') {
    const heavy = c.board.find(p => p && colorOf(p) === me && 'qr'.includes(typeOf(p)));
    const piece = heavy ? name(heavy) : 'queen';
    Object.assign(out, {
      prompt: `Checkmate the lone king with your ${piece}. Push it to the edge, then bring your king to help.`,
      hint: piece === 'rook' ? 'Use the rook to cut the king off, one row or column at a time. Your king has to help.' : 'Use the queen to shrink the king’s box, a knight’s move away. Then bring your king. Watch out for stalemate.',
      idea: `That’s the method: box the king in with the ${piece}, march your own king up, and only then go for mate. Always check the king has a move, or it’s stalemate.` });
  } else if (key === 'kpawn') {
    Object.assign(out, {
      prompt: 'Win this ending: walk your pawn through to make a new queen.',
      hint: 'Your king leads the way, in front of the pawn. Face their king with one square between you, and make them move first.',
      idea: 'That’s how it’s won: when their king can catch the pawn, your king leads the way in front of it, and wins the standoff between the kings (the opposition). Then the pawn walks through.' });
  }
  const t = tempt && m ? c.find(tempt) : null;
  if (t) {
    const left = homeMinors(c, me).length;
    const why = {
      develop: m.castle ? 'your king stays in the middle' : `it leaves ${left > 1 ? `${left} pieces` : 'a piece'} at home`,
      centre: 'it leaves the centre to your opponent',
      activate: `your ${name(m.piece)} stays stuck on ${sqName(m.from)}`,
      files: 'your rook stays behind its own pawns',
      trade: 'it keeps more pieces on the board, and more chances for your opponent',
    }[key];
    if (why) {
      const worse = drop >= 150 ? 'well over a pawn' : drop >= 80 ? 'about a pawn' : 'about half a pawn';
      out.contrast = `${c.san(t)} looks natural too, but ${why}. The engine rates it ${worse} worse.`;
    }
  }
  return Object.assign(out, STRATEGY[key] || {});
}

/**
 * What to show on the board when a strategy puzzle starts, so the idea has a
 * picture without giving the answer away: your pieces still at home, the
 * centre squares, the files with none of your pawns.
 * Returns {arrows, marks, legend, tone} (tone: the legend swatch's colour).
 */
export function strategyVisuals(fen, key) {
  const c = new Chess(fen), me = c.turn, marks = {};
  let legend = '';
  if (key === 'develop') {
    for (const s of homeMinors(c, me)) marks[s] = 'hint';
    if (Object.keys(marks).length) legend = 'marked: your pieces still at home';
    else { marks[c.kingSquare(me)] = 'hint'; legend = 'marked: your king, still in the middle'; }
  } else if (key === 'centre') {
    for (const s of CENTRE) marks[s] = 'area';
    legend = 'shaded: the four centre squares';
  } else if (key === 'files') {
    const rooks = c.board.map((p, s) => (p === (me === 'w' ? 'R' : 'r') ? s : -1)).filter(s => s >= 0);
    for (let f = 0; f < 8; f++) {
      if (ownPawnOnFile(c, me, f) || rooks.some(r => fileOf(r) === f)) continue;
      for (let r = 0; r < 8; r++) marks[r * 8 + f] = 'area';
    }
    if (Object.keys(marks).length) legend = 'shaded: files with none of your pawns';
  }
  return { arrows: [], marks, legend, tone: 'hint' };
}

/**
 * After a strategy puzzle: what your move changed. Green dots on every square
 * the moved piece now reaches (or the squares a centre pawn controls).
 * Returns {marks, legend}.
 */
export function strategyAfter(fen, uci, key) {
  const c = new Chess(fen), m = uci ? c.find(uci) : null;
  if (!m || m.castle || key === 'trade') return { marks: m ? { [m.to]: 'good' } : {}, legend: '' };
  const x = c.clone(); x.make(m);
  const marks = {};
  const t = typeOf(m.piece);
  const squares = t === 'p' ? x.pseudo(m.to, true).map(v => v.to) : x.pseudo(m.to).map(v => v.to);
  for (const s of squares) marks[s] = 'reach';
  if (key === 'centre') for (const s of CENTRE) if (!marks[s]) marks[s] = 'area';
  marks[m.to] = 'good';
  const before = t === 'p' ? 0 : reach(c, m.from);
  const legend = t === 'p' ? `green dots: the squares your pawn on ${sqName(m.to)} controls`
    : `green dots: where your ${NAME[t]} reaches now (${squares.length} squares${before ? `, up from ${before}` : ''})`;
  return { marks, legend };
}

/** The voice's first line for a strategy puzzle. */
export const STRATEGY_SAY = {
  develop: ['Get your pieces out.', 'Some pieces are still at home. Bring one out.'],
  centre: ['Claim the centre.', 'The middle squares matter most.'],
  activate: ['Find your worst piece and improve it.', 'Which piece is doing the least?'],
  files: ['Find an open file for your rook.', 'Rooks love open lines.'],
  trade: ['You’re ahead. Trade pieces.', 'Make it simple: trade.'],
  basicmate: ['Checkmate the lone king. Box it in first.'],
  kpawn: ['Win the ending. King in front of the pawn.'],
};

/**
 * A word of praise when a good move in your game follows one of the ideas
 * ("Good: that develops your knight."). key: the idea (from ideaOf). Returns text.
 */
export function strategyPraise(fen, uci, key) {
  const c = new Chess(fen), me = c.turn, m = uci ? c.find(uci) : null;
  if (!m) return '';
  if (key === 'develop') return m.castle ? 'Good: castling gets your king safe and brings a rook toward the middle.'
    : `Good: that develops your ${name(m.piece)}. One more piece in the game.`;
  if (key === 'centre') return `Good: a pawn on ${sqName(m.to)} claims the centre.`;
  if (key === 'activate') {
    const x = c.clone(); x.make(m);
    return `Good: your ${name(m.piece)} could reach ${reach(c, m.from)} squares, and now it reaches ${reach(x, m.to)}. That’s improving your worst piece.`;
  }
  if (key === 'files') return `Good: your rook takes the ${anyPawnOnFile(c, fileOf(m.to)) ? 'half-open' : 'open'} ${FILE[fileOf(m.to)]}-file.`;
  if (key === 'trade') return `Good: you’re ${ahead(c, me)} points up, so trading pieces keeps it simple.`;
  return '';
}

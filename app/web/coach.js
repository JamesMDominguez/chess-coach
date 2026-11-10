// Turning engine numbers into plain-English coaching.
import { Chess, NAME, VALUE, sqName, colorOfPiece } from './chess.js';

const SIDE = { w: 'White', b: 'Black' };

/** "+1.4", "−0.3", "Mate in 3" from the mover's point of view. */
export function fmtScore(score) {
  if (!score) return '—';
  if ('mate' in score) return score.mate > 0 ? `Mate in ${score.mate}` : score.mate < 0 ? `Mated in ${-score.mate}` : 'Mate';
  const v = score.cp / 100;
  return (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1);
}

/** 0..100 share of the eval bar for white, from a score for the side to move. */
export function whiteShare(score, turn) {
  if (!score) return 50;
  let w;
  if ('mate' in score) w = score.mate > 0 ? 100 : 0;
  else w = 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * score.cp)) - 1);
  return turn === 'w' ? w : 100 - w;
}

/** Play UCI moves from a FEN; returns {sans, chess, moves}. Stops at an illegal move. */
export function playLine(fen, ucis, max = 99) {
  const c = new Chess(fen), sans = [], moves = [];
  for (const u of (ucis || []).slice(0, max)) {
    const m = c.move(u);
    if (!m) break;
    sans.push(m.san);
    moves.push(m);
  }
  return { sans, chess: c, moves };
}

/** "12. Nf3 Nc6 13. d4" style text for a line starting at fen. */
export function lineText(fen, ucis, max = 6) {
  const c = new Chess(fen);
  let n = c.full, white = c.turn === 'w', out = [];
  const { sans } = playLine(fen, ucis, max);
  sans.forEach((s, i) => {
    if (white) out.push(`${n}. ${s}`);
    else { out.push(i === 0 ? `${n}… ${s}` : s); n++; }
    white = !white;
  });
  return out.join(' ');
}

const article = w => /^[aeiou]/.test(w) ? 'an' : 'a';

/** What the player of `color` gains (+) or loses (−) in material along moves. */
function swing(moves, color) {
  let n = 0;
  for (const m of moves) {
    if (m.captured) n += (colorOfPiece(m.piece) === color ? 1 : -1) * VALUE[m.captured.toLowerCase()];
    if (m.promotion) n += (colorOfPiece(m.piece) === color ? 1 : -1) * (VALUE[m.promotion] - 1);
  }
  return n;
}

/** Biggest piece of `color` lost along moves: {type, square, by (SAN)}. */
function biggestLoss(moves, sans, color) {
  let best = null;
  moves.forEach((m, i) => {
    if (m.captured && colorOfPiece(m.captured) === color) {
      const t = m.captured.toLowerCase();
      if (!best || VALUE[t] > VALUE[best.type]) best = { type: t, square: sqName(m.to), by: sans[i], index: i };
    }
  });
  return best;
}

/**
 * Explain a judged move. j comes from /api/judge: {kind, before, after, best_uci, best_pv, reply_pv, ...}.
 * Returns {title, text, best, bestLine}.
 */
export function explain(fen, playedUci, j) {
  const start = new Chess(fen), me = start.turn, them = me === 'w' ? 'b' : 'w';
  const played = start.clone().move(playedUci);
  const playedSan = played ? played.san : playedUci;
  const best = playLine(fen, j.best_pv, 6);
  const bestSan = best.sans[0] || j.best_uci;
  const afterFen = (() => { const c = new Chess(fen); c.move(playedUci); return c.fen(); })();
  const reply = playLine(afterFen, j.reply_pv, 5);
  const titles = { best: 'Best move!', good: 'Good move', inaccuracy: 'Inaccuracy', mistake: 'Mistake', blunder: 'Blunder' };
  const out = { title: titles[j.kind] || '', kind: j.kind, played: playedSan, best: bestSan,
    bestLine: lineText(fen, j.best_pv, 6), replyLine: lineText(afterFen, j.reply_pv, 5) };

  if (j.kind === 'best') { out.text = praise(fen, playedUci); return out; }
  if (j.kind === 'good') { out.text = `Solid. ${bestSan} was a touch more precise.`; return out; }

  const reasons = [];
  // 1. Walking into mate.
  if (j.after && j.after.mate < 0) {
    reasons.push(-j.after.mate === 1
      ? `${playedSan} allows checkmate: ${reply.sans[0]}.`
      : `${playedSan} lets ${SIDE[them]} force checkmate in ${-j.after.mate}: ${out.replyLine}.`);
  }
  // 2. Missing a mate.
  if (j.before && j.before.mate > 0 && !(j.after && j.after.mate > 0)) {
    reasons.push(j.before.mate === 1 ? `You had checkmate in one: ${bestSan}!` : `You had a forced checkmate in ${j.before.mate}, starting with ${bestSan}.`);
  }
  // 3. Material: what the reply wins, what the best move would have won.
  if (!reasons.length) {
    const lost = played ? biggestLoss(reply.moves.slice(0, 4), reply.sans, me) : null;
    const net = swing(reply.moves.slice(0, 4), me);
    if (lost && net <= -2) {
      const sameSquare = played && sqName(played.to) === lost.square;
      reasons.push(sameSquare
        ? `${playedSan} puts your ${NAME[lost.type]} where it can be taken: ${lost.by}${lost.index ? ' (after ' + reply.sans.slice(0, lost.index).join(' ') + ')' : ''}.`
        : `After ${playedSan}, your ${NAME[lost.type]} on ${lost.square} is lost to ${lost.by}${lost.index ? ' after ' + reply.sans.slice(0, lost.index).join(' ') : ''}.`);
    }
    const gained = biggestLoss(best.moves.slice(0, 4), best.sans, them);
    const bestNet = swing(best.moves.slice(0, 4), me);
    if (gained && bestNet >= 2) {
      reasons.push(`${bestSan} wins ${article(NAME[gained.type])} ${NAME[gained.type]}: ${out.bestLine}.`);
    }
  }
  // 4. Hanging the piece that just moved, even if the engine prefers another reply.
  if (!reasons.length && played) {
    const after = new Chess(afterFen), to = played.to;
    const attackers = after.attackers(to, them), defenders = (() => {
      // Defenders: our pieces that would recapture on that square.
      const c = new Chess(afterFen); c.board[to] = c.board[to] === c.board[to].toUpperCase() ? 'p' : 'P';
      return c.attackers(to, me);
    })();
    if (attackers.length && !defenders.length && VALUE[played.piece.toLowerCase()] >= 3) {
      reasons.push(`Your ${NAME[played.piece.toLowerCase()]} on ${sqName(to)} is attacked and not defended.`);
    }
  }
  if (!reasons.length) {
    reasons.push(`This gives away part of your advantage. ${bestSan} keeps things better (${fmtScore(j.before)} instead of ${fmtScore(j.after)}).`);
  } else if (!reasons.some(r => r.includes(bestSan))) {
    reasons.push(`Better was ${bestSan}.`);
  }
  out.text = reasons.join(' ');
  return out;
}

function praise(fen, uci) {
  const c = new Chess(fen), m = c.move(uci);
  if (!m) return 'The engine agrees.';
  if (c.isCheckmate()) return 'Checkmate!';
  if (m.san.includes('+')) return 'Strong check — the engine’s top choice.';
  if (m.captured) return `Good capture — the engine’s top choice.`;
  if (m.castle) return 'Castling to safety — exactly right.';
  return ['The engine’s top choice.', 'Exactly what the engine would play.', 'Spot on.'][Math.floor(Math.random() * 3)];
}

/** A first hint: which piece to look at. */
export function hintText(fen, uci) {
  const c = new Chess(fen), m = c.find(uci);
  if (!m) return '';
  const t = NAME[m.piece.toLowerCase()];
  const s = c.san(m);
  if (s.includes('#')) return `There’s a checkmate. Look at your ${t}.`;
  if (m.captured) return `Look for a capture with your ${t}.`;
  if (s.includes('+')) return `A check with your ${t} is strong here.`;
  return `Look at your ${t} on ${sqName(m.from)}.`;
}

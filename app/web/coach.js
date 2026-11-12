// Turning engine numbers into plain-English coaching.
//
// explain() says why a move was good or bad in words a club player uses:
// what it loses (pawns too), how many pieces attack and defend the square,
// forks, pins and checks in the opponent's answer, opening principles, and
// what the better move does. walk() gives a note for every move of a line, for
// the "Walk me through it" view.
import { Chess, NAME, VALUE, sqName, sqIndex, colorOfPiece } from './chess.js';
import { ic } from './icons.js';
import { STRATEGY, strategyConcept, strategyVisuals, ideaOf } from './strategy.js';

const SIDE = { w: 'White', b: 'Black' };
const other = c => (c === 'w' ? 'b' : 'w');
const typeOf = p => p.toLowerCase();
const fileOf = s => s % 8, rankOf = s => 7 - Math.floor(s / 8);
const HOME_MINORS = { w: { 57: 'n', 62: 'n', 58: 'b', 61: 'b' }, b: { 1: 'n', 6: 'n', 2: 'b', 5: 'b' } };

/** "+1.4", "−0.3", "Mate in 3" from the mover's point of view. */
/** One of several phrasings, chosen by `seed` (a FEN, a move) so the same position always reads the same. */
export function pick(options, seed = '') {
  let h = 0;
  for (const ch of String(seed)) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return options[Math.abs(h) % options.length];
}

export function fmtScore(score) {
  if (!score) return '—';
  if ('mate' in score) return score.mate > 0 ? `Mate in ${score.mate}` : score.mate < 0 ? `Mated in ${-score.mate}` : 'Mate';
  const v = score.cp / 100;
  return (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1);
}

/** Winning chances 0..100 for the side the score belongs to. */
export function winChance(score) {
  if (!score) return 50;
  if ('mate' in score) return score.mate > 0 ? 100 : 0;
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * score.cp)) - 1);
}

/** 0..100 share of the eval bar for white, from a score for the side to move. */
export function whiteShare(score, turn) {
  const w = winChance(score);
  return turn === 'w' ? w : 100 - w;
}

/** How the game stands for you, in words: ['you were', 'clearly better'] style parts. */
export function standing(score) {
  if (score && 'mate' in score) return score.mate > 0 ? 'can force checkmate' : 'are getting checkmated';
  const w = winChance(score);
  if (w >= 90) return 'are winning';
  if (w >= 70) return 'are clearly better';
  if (w >= 57) return 'are a bit better';
  if (w > 43) return 'equal';
  if (w > 30) return 'are a bit worse';
  if (w > 10) return 'are clearly worse';
  return 'are losing';
}

function headline(before, after) {
  const b = standing(before), a = standing(after);
  const was = b === 'equal' ? 'It was about equal' : `You ${b.replace(/^are/, 'were').replace(/^can/, 'could')}`;
  const now = a === 'equal' ? 'now it’s level' : `now ${a.startsWith('are') ? 'you’re' + a.slice(3) : 'you ' + a}`;
  if (a === b) return a === 'equal' ? 'Still about equal, but that gave something away.' : `You’re still ${a.replace(/^are /, '')}, but that let some of it slip.`;
  return `${was}, and ${now}.`;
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
const times = n => ['no times', 'once', 'twice', 'three times', 'four times'][n] || `${n} times`;
function list(items) {
  if (items.length <= 1) return items.join('');
  return items.slice(0, -1).join(', ') + ' and ' + items[items.length - 1];
}

/** "your bishop on d3" / "the knight on f6" (whose = 'your' | 'the' | "Black's"...). */
function pieceName(c, sq, me) {
  const p = c.board[sq];
  if (!p) return sqName(sq);
  return `${colorOfPiece(p) === me ? 'your' : 'the'} ${NAME[typeOf(p)]} on ${sqName(sq)}`;
}

/** Pieces of `color` that defend square sq (as if an enemy piece stood there). */
function defenders(c, sq, color) {
  const x = new Chess(c.fen());
  x.board[sq] = color === 'w' ? 'p' : 'P';
  return x.attackers(sq, color).filter(s => s !== sq);
}

/** Enemy pieces worth attacking that the piece on `from` now hits: undefended, or worth more than it. */
function threatsFrom(c, from) {
  const p = c.board[from];
  if (!p) return [];
  const us = colorOfPiece(p), them = other(us), v = VALUE[typeOf(p)] || 0;
  return c.pseudo(from, true).map(m => m.to).filter(to => {
    const q = c.board[to];
    if (!q || colorOfPiece(q) !== them) return false;
    const t = typeOf(q);
    if (t === 'k') return true;
    if (t === 'p') return defenders(c, to, them).length === 0;
    return VALUE[t] > v || defenders(c, to, them).length === 0;
  });
}

/** A slider on `from` pinning an enemy piece to a bigger one behind it: {pinned, behind}. */
function pinFrom(c, from) {
  const p = c.board[from];
  if (!p || !'brq'.includes(typeOf(p))) return null;
  const us = colorOfPiece(p), t = typeOf(p);
  const dirs = [...(t !== 'b' ? [[1, 0], [-1, 0], [0, 1], [0, -1]] : []), ...(t !== 'r' ? [[1, 1], [1, -1], [-1, 1], [-1, -1]] : [])];
  for (const [df, dr] of dirs) {
    let f = fileOf(from), r = rankOf(from), first = null;
    for (;;) {
      f += df; r += dr;
      if (f < 0 || f > 7 || r < 0 || r > 7) break;
      const s = (7 - r) * 8 + f, q = c.board[s];
      if (!q) continue;
      if (colorOfPiece(q) === us) break;
      if (first === null) { first = s; continue; }
      const a = typeOf(c.board[first]), b = typeOf(q);
      if (b === 'k' || VALUE[b] > VALUE[a]) return { pinned: first, behind: s };
      break;
    }
  }
  return null;
}

/** What one move does, as a short note. `me` is the player being coached. */
function describe(before, m, me) {
  const after = new Chess(before.fen());
  const mv = after.move(m.uci || m);
  if (!mv) return '';
  const mine = colorOfPiece(mv.piece) === me;
  const who = mine ? 'You' : SIDE[colorOfPiece(mv.piece)];
  const s = mine ? '' : 's';
  const t = typeOf(mv.piece);
  const bits = [];
  if (mv.castle) bits.push(`${who} castle${s}${mine ? ', tucking your king away' : ''}`);
  else if (mv.captured) bits.push(`${who} take${s} ${mine ? 'the' : 'your'} ${NAME[typeOf(mv.captured)]} on ${sqName(mv.to)}`);
  else if (HOME_MINORS[colorOfPiece(mv.piece)][mv.from] === t) bits.push(`${who} develop${s} ${mine ? 'your' : 'their'} ${NAME[t]}`);
  else if (t === 'p' && [3, 4].includes(fileOf(mv.to))) bits.push(`${who} push${mine ? '' : 'es'} a centre pawn to ${sqName(mv.to)}`);
  else bits.push(`${who} play${s} ${mv.san}`);
  if (mv.promotion) bits.push(`and make${s} a new ${NAME[mv.promotion]}`);
  if (after.isCheckmate()) { bits.push('— checkmate'); return bits.join(' ') + '.'; }
  const hits = threatsFrom(after, mv.to).filter(sq => typeOf(after.board[sq]) !== 'k');
  if (after.inCheck()) bits.push(hits.length ? `with check, also hitting ${pieceName(after, hits[0], me)}` : 'with check');
  else if (hits.filter(sq => typeOf(after.board[sq]) !== 'p').length >= 2) bits.push(`— a fork of ${list(hits.filter(sq => typeOf(after.board[sq]) !== 'p').map(sq => pieceName(after, sq, me)))}`);
  else if (hits.length) bits.push(`attacking ${pieceName(after, hits.sort((x, y) => VALUE[typeOf(after.board[y])] - VALUE[typeOf(after.board[x])])[0], me)}`);
  else {
    const pin = pinFrom(after, mv.to);
    if (pin) bits.push(`pinning ${pieceName(after, pin.pinned, me)} to ${pieceName(after, pin.behind, me).replace(/ on \w\d$/, '')}`);
  }
  return bits[0] + bits.slice(1).map(b => (/^(—|and)/.test(b) ? ' ' : ', ') + b).join('') + '.';
}

/** One move of a walk-through as the coach says it: short, "you" and "they", what it does. */
function sayMove(before, uci, me, prev) {
  const after = new Chess(before.fen()), inCheck = before.inCheck(), mv = after.move(uci);
  if (!mv) return '';
  const mine = colorOfPiece(mv.piece) === me, t = typeOf(mv.piece);
  const who = mine ? 'You' : 'They', whose = mine ? 'Your' : 'Their', foe = mine ? 'their' : 'your';
  const to = sqName(mv.to);
  let line;
  if (mv.castle) line = `${who} castle.`;
  else if (mv.captured && prev && prev.captured && prev.to === mv.to) line = `${who} take back${t === 'p' ? '' : ` with the ${NAME[t]}`}.`;
  else if (mv.captured) line = `${who} take ${foe} ${NAME[typeOf(mv.captured)]}.`;
  else if (mv.promotion) line = `${whose} pawn becomes a ${NAME[mv.promotion]}.`;
  else if (inCheck && t === 'k') line = `${whose} king has to step to ${to}.`;
  else if (inCheck) line = `${who} block with the ${NAME[t]}.`;
  else line = `${whose} ${NAME[t]} ${pick(mine ? ['goes to', 'moves to', 'heads to'] : ['comes to', 'moves to', 'goes to'], uci)} ${to}.`;
  if (after.isCheckmate()) return `${line} Checkmate!`;
  const names = threatsFrom(after, mv.to).map(s => typeOf(after.board[s])).filter(x => x !== 'k' && x !== 'p');
  names.sort((a, b) => VALUE[b] - VALUE[a]);
  if (after.inCheck()) return `${line} Check${names.length ? `, and it hits ${foe} ${NAME[names[0]]} too` : ''}.`;
  if (names.length >= 2) return `${line} That hits ${foe} ${NAME[names[0]]} and ${NAME[names[1]]} at once.`;
  if (names.length) return `${line} It attacks ${foe} ${NAME[names[0]]}.`;
  const pin = pinFrom(after, mv.to);
  return pin && 'kq'.includes(typeOf(after.board[pin.behind])) ? `${line} Now ${foe} ${NAME[typeOf(after.board[pin.pinned])]} is pinned.` : line;
}

/** Where the story of a line ends: its last capture, check or threat (engine lines drift after that). */
function storyEnd(steps) {
  for (let i = steps.length - 1; i >= 0; i--) if (steps[i].move.captured || /[+#]/.test(steps[i].san) || / (hits|attacks|pinned)/.test(steps[i].say)) return i;
  return Math.min(2, steps.length - 1);
}

/** "You come out a rook ahead.", or '' for an even line, a mate, or one that stops mid-exchange. */
function sayResult(steps, me, end, good) {
  const last = steps[end];
  if (!last || last.san.includes('#') || !(last.move.captured || last.san.includes('+'))) return '';   // ending on a threat: nothing's settled yet
  if (last.move.captured && new Chess(last.fen).attacked(last.move.to, other(colorOfPiece(last.move.piece)))) return '';
  const net = swing(steps.slice(0, end + 1).map(s => s.move), me), n = Math.abs(net);
  if (!n || (good && net < 0)) return '';   // a good line that's behind for now is a sacrifice, not a loss
  const size = { 1: 'a pawn', 2: 'two pawns', 3: 'a piece', 4: 'a piece and a pawn', 5: 'a rook', 6: 'a rook and a pawn', 9: 'a queen' }[n];
  if (!size) return net > 0 ? 'You come out with a lot more material.' : 'You lose a lot of material.';
  return net > 0 ? `You come out ${size} ahead.` : `You end up ${size} down.`;
}

/**
 * The steps of a line from fen, each with the position after it, a note to read
 * and a line to hear: [{fen, move, san, note, say, mine}]. The array also carries
 * storyEnd (the step a narration stops at) and result (said at that step).
 * good: this is the right line, so being behind at the end isn't called a loss.
 */
export function walk(fen, ucis, me, max = 8, good = false) {
  const c = new Chess(fen), steps = [];
  let prev = null;
  for (const u of (ucis || []).slice(0, max)) {
    const note = describe(c, u, me), say = sayMove(c, u, me, prev);
    const n = c.full, white = c.turn === 'w';
    const m = c.move(u);
    if (!m) break;
    prev = m;
    steps.push({ fen: c.fen(), move: m, san: m.san, label: `${n}${white ? '.' : '…'} ${m.san}`, note, say, mine: colorOfPiece(m.piece) === me });
  }
  steps.storyEnd = storyEnd(steps);
  steps.result = sayResult(steps, me, steps.storyEnd, good);
  if (steps.result) steps[steps.storyEnd].say += ' ' + steps.result;
  return steps;
}

/** What you gain (+) or lose (−) along moves, counting pawns as 1. */
function swing(moves, color) {
  let n = 0;
  for (const m of moves) {
    if (m.captured) n += (colorOfPiece(m.piece) === color ? 1 : -1) * VALUE[typeOf(m.captured)];
    if (m.promotion) n += (colorOfPiece(m.piece) === color ? 1 : -1) * (VALUE[m.promotion] - 1);
  }
  return n;
}

/** The biggest thing of `color` captured along moves: {type, square, by, index}. */
function biggestLoss(moves, sans, color) {
  let best = null;
  moves.forEach((m, i) => {
    if (m.captured && colorOfPiece(m.captured) === color) {
      const t = typeOf(m.captured);
      if (!best || VALUE[t] > VALUE[best.type]) best = { type: t, square: m.to, by: sans[i], index: i };
    }
  });
  return best;
}

/** Opening habits worth pointing out (first 12 moves). */
function principles(start, played, me) {
  if (start.full > 12 || !played) return [];
  const out = [], t = typeOf(played.piece);
  const rights = me === 'w' ? /[KQ]/ : /[kq]/;
  const home = HOME_MINORS[me];
  const undeveloped = Object.entries(home).filter(([sq, ty]) => start.board[sq] === (me === 'w' ? ty.toUpperCase() : ty) && +sq !== played.from)
    .map(([sq, ty]) => `${NAME[ty]} on ${sqName(+sq)}`);
  if (t === 'k' && !played.castle && rights.test(start.castling)) {
    out.kind = 'king';
    out.push('Moving your king gives up castling for good and leaves it stuck in the centre, where it’s easy to attack.');
  } else if ('nb'.includes(t) && home[played.from] !== t && !played.captured && undeveloped.length >= 2) {
    out.kind = 'opening';
    out.push(`You moved your ${NAME[t]} a second time while your ${list(undeveloped)} ${undeveloped.length > 1 ? 'are' : 'is'} still at home${rights.test(start.castling) ? ' and your king isn’t castled' : ''}. In the opening, bring out new pieces first.`);
  } else if (t === 'q' && start.full <= 8 && !played.captured) {
    out.kind = 'opening';
    out.push('Bringing the queen out early lets your opponent develop with tempo by attacking it.');
  } else if (t === 'p' && [0, 7].includes(fileOf(played.from)) && start.full <= 10 && !played.captured) {
    out.kind = 'opening';
    out.push('Pawn moves on the edge of the board don’t help you develop or fight for the centre.');
  }
  return out;
}

/** Why the better move is good, in a few words. */
function whyBest(fen, best, lossSquare, me) {
  const c = new Chess(fen), m = best.moves[0];
  if (!m) return '';
  const bits = [];
  const t = typeOf(m.piece);
  const after = new Chess(fen); after.move(m.uci);
  const gain = biggestLoss(best.moves.slice(0, 4), best.sans, other(me));
  const net = swing(best.moves.slice(0, 4), me);
  if (after.isCheckmate()) return 'it’s checkmate';
  if (gain && net >= 1) bits.push(`it wins ${article(NAME[gain.type])} ${NAME[gain.type]}`);
  const hunted = lossSquare !== null && c.board[lossSquare] ? NAME[typeOf(c.board[lossSquare])] : 'piece';
  if (lossSquare !== null && m.from === lossSquare) bits.push(m.captured ? `it trades off the ${hunted} that was under attack` : `it moves the attacked ${hunted} to safety`);
  else if (lossSquare !== null && defenders(after, lossSquare, me).length > defenders(c, lossSquare, me).length) bits.push(`it adds a defender to ${sqName(lossSquare)}`);
  if (m.castle) bits.push('it gets your king safe');
  else if (HOME_MINORS[me][m.from] === t) bits.push(`it develops your ${NAME[t]}`);
  else if (t === 'p' && [3, 4].includes(fileOf(m.from)) && !m.captured) bits.push('it grabs space in the centre');
  const hits = threatsFrom(after, m.to).filter(sq => typeOf(after.board[sq]) !== 'k');
  if (after.inCheck() && !bits.length) bits.push('it’s a check that keeps the initiative');
  if (hits.length && !gain) bits.push(`it attacks ${pieceName(after, hits[0], me)}`);
  return list([...new Set(bits)].slice(0, 2));
}

/**
 * Explain a judged move. j comes from /api/judge: {kind, before, after, best_uci, best_pv, reply_pv, ...}.
 * Returns {title, kind, played, best, headline, reasons[], bestWhy, text, bestLine, replyLine,
 *          threat: {from,to}|null, target: square|null}.
 */
export function explain(fen, playedUci, j) {
  const start = new Chess(fen), me = start.turn, them = other(me);
  const played = start.clone().move(playedUci);
  const playedSan = played ? played.san : playedUci;
  const best = playLine(fen, j.best_pv, 6);
  const bestSan = best.sans[0] || j.best_uci;
  const afterC = new Chess(fen); afterC.move(playedUci);
  const afterFen = afterC.fen();
  const reply = playLine(afterFen, j.reply_pv, 6);
  const titles = { best: 'Best move!', good: 'Good move', inaccuracy: 'Inaccuracy', mistake: 'Mistake', blunder: 'Blunder' };
  const out = {
    title: titles[j.kind] || '', kind: j.kind, played: playedSan, best: bestSan, reasons: [], bestWhy: '',
    bestLine: lineText(fen, j.best_pv, 6), replyLine: lineText(afterFen, j.reply_pv, 6),
    threat: reply.moves[0] ? { from: reply.moves[0].from, to: reply.moves[0].to } : null, target: null, headline: '',
    theme: null,
  };
  const flags = {};

  if (j.kind === 'best') { out.text = out.say = praise(fen, playedUci); return out; }
  if (j.kind === 'good') { out.say = pick(['Good move.', 'Nice, that works.', 'Solid.'], fen + playedUci); out.text = pick([`Good move. ${bestSan} was a touch sharper, but this works.`, `Solid. ${bestSan} was slightly more precise.`, `That’s fine. The engine liked ${bestSan} a little more.`], fen + playedUci); return out; }

  out.headline = headline(j.before, j.after);
  const R = out.reasons;
  const replySan = reply.sans[0];
  const replyNote = reply.moves[0] ? describe(new Chess(afterFen), reply.moves[0].uci, me) : '';

  // 1. Walking into mate, or missing one.
  if (j.after && j.after.mate < 0) {
    flags.mate = true;
    R.push(-j.after.mate === 1 ? `Careful: this walks into checkmate. ${SIDE[them]} plays ${replySan} and it’s over.` : `This lets ${SIDE[them]} force checkmate in ${-j.after.mate} moves, starting with ${replySan}.`);
  }
  if (j.before && j.before.mate > 0 && !(j.after && j.after.mate > 0)) {
    flags.mate = true;
    R.push(j.before.mate === 1 ? `You had checkmate in one! ${bestSan} ends the game.` : `You had a forced checkmate in ${j.before.mate}, starting with ${bestSan}. Always check every check.`);
  }

  // 2. Material: what the answer wins, and why that square was weak.
  if (!R.length && played) {
    const lost = biggestLoss(reply.moves.slice(0, 4), reply.sans, me);
    const net = swing(reply.moves.slice(0, 4), me);
    if (lost && net <= -1) {
      out.target = lost.square;
      flags.lost = true;
      flags.piece = NAME[lost.type];
      const what = `your ${NAME[lost.type]} on ${sqName(lost.square)}`;
      const lead = lost.index ? ` after ${reply.sans.slice(0, lost.index).join(' ')}` : '';
      R.push(sqName(played.to) === sqName(lost.square)
        ? pick([`Your ${NAME[lost.type]} can just be taken: ${SIDE[them]} takes it with ${lost.by}${lead}.`, `That leaves your ${NAME[lost.type]} where ${SIDE[them]} can take it, with ${lost.by}${lead}.`], fen)
        : pick([`After this, ${SIDE[them]} wins ${what} with ${lost.by}${lead}.`, `This lets ${SIDE[them]} grab ${what}: ${lost.by}${lead}.`], fen));
      // Count attackers and defenders of that square right after your move.
      const hereNow = afterC.board[lost.square];
      if (hereNow && colorOfPiece(hereNow) === me && lost.index === 0) {
        const att = afterC.attackers(lost.square, them), def = defenders(afterC, lost.square, me);
        if (att.length > def.length) {
          R.push(`Count them: ${sqName(lost.square)} is attacked ${times(att.length)} but defended ${def.length ? `only ${times(def.length)}` : 'by nothing'}`
            + ` (attackers: ${list(att.map(s => `the ${NAME[typeOf(afterC.board[s])]} on ${sqName(s)}`))})`
            + `${played.to !== lost.square ? `, and your move didn’t help` : ''}.`);
        } else if (att.length && VALUE[typeOf(afterC.board[att[0]])] < VALUE[lost.type]) {
          R.push(`It’s attacked by a cheaper piece, so guarding it isn’t enough: it needed to move.`);
        }
      }
      // What else the capture does (e.g. dxe4 also hits your bishop).
      const afterReply = new Chess(afterFen); afterReply.move(reply.moves[0].uci);
      const also = lost.index === 0 ? threatsFrom(afterReply, reply.moves[0].to).filter(s => typeOf(afterReply.board[s]) !== 'k') : [];
      if (also.length) R.push(`${lost.by} also attacks ${list(also.map(s => pieceName(afterReply, s, me)))}.`);
    }
  }

  // 3. A tactic in the answer even when the material comes later: fork, pin, check.
  if (!R.length && reply.moves[0] && /fork|pinning|attacking|check/.test(replyNote)) {
    flags.tactic = true;
    R.push(`See the problem? ${replyNote}`);
  }

  // 4. Leaving the moved piece hanging, even if the engine prefers another reply.
  if (!R.length && played) {
    const to = played.to, att = afterC.attackers(to, them), def = defenders(afterC, to, me);
    if (att.length && !def.length && VALUE[typeOf(played.piece)] >= 1 && typeOf(played.piece) !== 'k') {
      R.push(`Your ${NAME[typeOf(played.piece)]} on ${sqName(to)} is attacked, and nothing guards it.`);
      out.target = to;
      flags.lost = true;
      flags.piece = NAME[typeOf(played.piece)];
    }
  }

  // 5. Opening habits.
  const habits = principles(start, played, me);
  R.push(...habits);

  // 6. Nothing concrete: say what the answer does.
  if (!R.length) {
    R.push(reply.moves[0]
      ? `That gives ${SIDE[them]} a good answer. ${replyNote} The real damage shows a few moves later, so step through it to see.`
      : `It weakens your position.`);
  }

  out.bestWhy = whyBest(fen, best, out.target, me);
  out.theme = flags.mate ? 'mate' : flags.lost ? 'hanging' : flags.tactic ? 'tactic'
    : /^it wins/.test(out.bestWhy) ? 'missed' : habits.kind || 'position';
  out.rule = RULES[out.theme] || '';
  // What the voice says: a quick heads-up, not the card read out.
  out.say = j.after && j.after.mate < 0 ? 'Whoa, that walks into checkmate.'
    : flags.mate ? 'You had checkmate there!'
    : flags.lost && flags.piece ? pick([`Oops, that hangs your ${flags.piece}.`, `Careful, your ${flags.piece} can be taken.`], fen)
    : flags.tactic ? pick(['Careful, that gives them a strong reply.', 'Watch out, they have a shot here.'], fen)
    : habits.kind === 'king' ? 'Careful with your king.'
    : habits.kind === 'opening' ? 'That’s an opening slip.'
    : pick(['That one’s a bit slow.', 'Hmm, there was something better.'], fen);
  out.text = `${out.headline} ${R.join(' ')} Instead, ${bestSan}${out.bestWhy ? ': ' + out.bestWhy : ''}.`;
  return out;
}

function praise(fen, uci) {
  const c = new Chess(fen), m = c.move(uci);
  if (!m) return 'The engine agrees.';
  if (c.isCheckmate()) return 'Checkmate! Beautiful.';
  if (m.san.includes('+')) return pick(['Strong check, and exactly what the engine wanted.', 'Great check. Top move.'], fen);
  if (m.captured) return pick(['Good capture: the best move here.', 'Nice, you took the right thing.'], fen);
  if (m.castle) return pick(['Castling to safety. Exactly right.', 'King tucked away. Perfect timing.'], fen);
  return pick(['That’s the best move. Nice.', 'Spot on: the engine’s top choice.', 'Exactly right.', 'Great move. That’s what a strong player plays.'], fen);
}

/** One rule to remember for each kind of mistake (the coach ends on it). */
const RULES = {
  hanging: 'Before every move, ask: is the piece I’m moving safe where it lands, and did I leave anything unguarded?',
  tactic: 'Before you move, ask what your opponent wants: their checks, captures and attacks.',
  missed: 'On your turn, look for your own checks, captures and attacks first.',
  mate: 'Watch your king’s escape squares, and look at every check, for both sides.',
  opening: 'In the opening: bring out a new piece, fight for the centre, and castle.',
  king: 'Keep your king safe: castle early and don’t walk it into the middle.',
  position: 'No tactic? Improve your worst piece, or stop your opponent’s plan.',
};

/** A first hint: which piece to look at. */
export function hintText(fen, uci) {
  const c = new Chess(fen), m = c.find(uci);
  if (!m) return '';
  const t = NAME[typeOf(m.piece)];
  const s = c.san(m);
  if (s.includes('#')) return `There’s a checkmate, and your ${t} delivers it.`;
  if (m.captured) return `Your ${t} has a capture. What can it take?`;
  if (s.includes('+')) return `Try a check with your ${t}.`;
  return `Your ${t} on ${sqName(m.from)} is the piece to move.`;
}

/** The squares the king of the side not to move can step to (the king isn't in check here). */
function kingEscapes(c) {
  const me = c.turn, them = me === 'w' ? 'b' : 'w', k = c.board.findIndex(p => p === (them === 'w' ? 'K' : 'k'));
  const out = [];
  if (k < 0) return out;
  for (let dr = -1; dr <= 1; dr++) for (let df = -1; df <= 1; df++) {
    const f = k % 8 + df, r = Math.floor(k / 8) + dr, s = r * 8 + f;
    if ((!df && !dr) || f < 0 || f > 7 || r < 0 || r > 7) continue;
    if (c.board[s] && colorOfPiece(c.board[s]) === them) continue;
    if (!c.attacked(s, me)) out.push(s);
  }
  return out;
}
const kingRoom = c => kingEscapes(c).length;

/**
 * Where the fork in a line really is. pv: your moves and their answers from fen.
 * Returns {at: 0, hits} when your first move forks (hits: squares after it, biggest first),
 * {at: 2, piece, names} when the first move only sets it up and your next one forks,
 * or null when there's no real fork (two targets, pawns not counted).
 */
function forkIn(fen, pv) {
  const c = new Chess(fen), me = c.turn, them = other(me);
  const rank = t => (t === 'k' ? 100 : VALUE[t]);
  let loose = null;
  for (let i = 0; i < Math.min(pv.length, 3); i++) {
    const m = c.move(pv[i]);
    if (!m) break;
    if (i % 2) continue;
    const sort = sqs => sqs.sort((a, b) => rank(typeOf(c.board[b])) - rank(typeOf(c.board[a])));
    const real = sort(threatsFrom(c, m.to).filter(s => typeOf(c.board[s]) !== 'p'));
    if (real.length >= 2) return i === 0 ? { at: 0, hits: real } : { at: 2, piece: NAME[typeOf(c.board[m.to])], names: real.map(s => NAME[typeOf(c.board[s])]) };
    if (i === 0) {   // two pieces attacked, even if they're guarded: still a double attack
      const any = sort(c.pseudo(m.to, true).map(x => x.to).filter(s => c.board[s] && colorOfPiece(c.board[s]) === them && typeOf(c.board[s]) !== 'p'));
      if (any.length >= 2) loose = { at: 0, hits: any };
    }
  }
  return loose;
}

/**
 * The first rung of a hint: a question that points you at the right part of the
 * board without naming the piece or the move. key is the puzzle's concept; in a
 * game there isn't one, so it's worked out from the best move.
 */
export function hintQuestion(fen, uci, prevUci, key = null, target = null, pv = null) {
  const c = new Chess(fen), m = c.find(uci);
  if (!m) return 'What changed with their last move?';
  const san = c.san(m), after = new Chess(fen);
  after.move(uci);
  const file = m.to % 8, where = file <= 2 ? 'on the queenside' : file >= 5 ? 'on the kingside' : 'in the centre';
  const lastTo = prevUci ? sqIndex(prevUci.slice(2, 4)) : null, last = lastTo !== null ? c.board[lastTo] : null;
  const lastHits = last ? threatsFrom(c, lastTo).filter(s => typeOf(c.board[s]) !== 'k') : [];
  const kind = key || (san.includes('#') ? 'mate' : lastHits.length ? 'threat' : m.captured ? 'hanging' : san.includes('+') ? 'win' : 'plan');
  if (kind === 'mate') {
    if (!san.includes('+')) return 'Which squares can their king still run to, and which of your pieces could take them away?';
    const n = kingRoom(c);
    return n === 0 ? 'Their king has nowhere to step right now. What happens if you give a check it can’t block or capture?'
      : n === 1 ? 'Their king has only one square to step to. Can you give check and cover that square too?'
      : 'Which squares can their king still run to? Which check takes them away?';
  }
  if (kind === 'fork') {
    const fk = forkIn(fen, pv && pv.length ? pv : [uci]);
    if (fk && fk.at === 0) {
      const [a, b] = fk.hits.map(s => NAME[typeOf(after.board[s])]);
      return `${a === b ? `Their two ${a}s` : `Their ${a} and ${b}`} are within reach. Is there one square that attacks both?`;
    }
    if (fk) return 'The fork isn’t on the board yet. Which forcing move would set it up?';
    return `What checks and captures do you have ${where}? Which one forces a reply?`;   // a double attack of another kind
  }
  if (kind === 'pin') return `Look ${where}. Follow the line to their king or queen: which piece is stuck in the way?`;
  if (kind === 'hanging') return `Look ${where}. Which of their pieces has nobody guarding it?`;
  if (kind === 'save') {
    if (target === null || target === undefined || !c.board[target]) return 'Which of your pieces is in danger, and what are your ways to keep it?';
    return `What’s attacking your ${NAME[typeOf(c.board[target])]}? If it moves, which squares are actually safe?`;
  }
  if (kind === 'threat') return last ? `Their ${NAME[typeOf(last)]} just went to ${sqName(lastTo)}. If they could move again, what would it do?` : 'If it were their move right now, what would they play?';
  if (kind === 'win') return `What checks and captures do you have ${where}? Which one forces a reply?`;
  // The strategy part of the path (strategy.js).
  if (kind === 'develop') return 'Which of your knights and bishops haven’t moved yet? Where would one be useful?';
  if (kind === 'centre') return 'Which of the four middle squares could one of your pawns claim?';
  if (kind === 'files') return 'Which file has none of your own pawns on it? Which rook could get there?';
  if (kind === 'trade') return 'Which of their pieces could you swap off for one of yours of the same value?';
  if (kind === 'basicmate') return 'Which squares can their king still reach? Which move takes some away, without leaving it none at all?';
  if (kind === 'kpawn') return 'Where does your king belong: in front of your pawn, or next to it? Whose move is it in the standoff between the kings?';
  return 'Which of your pieces is doing the least right now? Where would it be happier?';
}

/**
 * The whole hint ladder for a move, each rung with its own picture on the board:
 *  1. a question (hintQuestion), with what it asks about marked;
 *  2. the idea in this position (not a general tip), narrowed to a square or a piece of theirs;
 *  3. the piece to move (hintText), ringed.
 * fallback: the step's general tip, used when the position gives nothing more specific.
 * Returns [{text, marks: {square: kind}, arrows: [{from, to, kind}]}] × 3.
 */
export function hintLadder(fen, uci, prevUci, key = null, target = null, fallback = '', pv = null) {
  const q = hintQuestion(fen, uci, prevUci, key, target, pv);
  const c = new Chess(fen), m = uci ? c.find(uci) : null;
  const rung = (text, marks = {}, arrows = []) => ({ text, marks, arrows });
  if (!m) return [rung(q), rung(fallback || q), rung(fallback || q)];
  const me = c.turn, them = other(me), san = c.san(m), after = new Chess(fen);
  after.move(uci);
  const to = sqName(m.to), mover = NAME[typeOf(m.piece)];
  const lastTo = prevUci ? sqIndex(prevUci.slice(2, 4)) : null, last = lastTo !== null ? c.board[lastTo] : null;
  const lastHits = last && colorOfPiece(last) === them ? threatsFrom(c, lastTo).filter(s => typeOf(c.board[s]) !== 'k') : [];
  const kind = key || (san.includes('#') ? 'mate' : lastHits.length ? 'threat' : m.captured ? 'hanging' : san.includes('+') ? 'win' : 'plan');
  // The side of the board the question points at, lightly shaded.
  const f = m.to % 8, files = f <= 2 ? [0, 1, 2] : f >= 5 ? [5, 6, 7] : [3, 4];
  const wing = {};
  for (let s = 0; s < 64; s++) if (files.includes(s % 8)) wing[s] = 'area';
  const pieces = sqs => list([...new Set(sqs.map(s => NAME[typeOf(c.board[s])]))]);
  let one = rung(q), two = rung(fallback || q);

  if (kind === 'mate' || kind === 'basicmate') {
    const marks = { [c.kingSquare(them)]: 'bad' };
    for (const s of kingEscapes(c)) marks[s] = 'area';
    one = rung(q, marks);
    if (kind === 'basicmate') two = rung(fallback || q, marks);
    else {
      const checks = c.moves().filter(x => { const y = c.clone(); y.make(x); return y.inCheck(); });
      const m2 = { ...marks };
      for (const x of checks) m2[x.to] = 'hint';
      two = !san.includes('+') ? rung('The first move isn’t a check. It quietly takes away the king’s last way out, and mate comes next.', marks)
        : checks.length === 1 ? rung('You have just one check here. Look at where the king can go after it.', m2)
        : rung(`You have ${checks.length} checks, with your ${list([...new Set(checks.map(x => NAME[typeOf(x.piece)]))])}. Which one leaves the king no way out?`, m2);
    }
  } else if (kind === 'fork') {
    const fk = forkIn(fen, pv && pv.length ? pv : [uci]);
    if (fk && fk.at === 0) {
      const marks = Object.fromEntries(fk.hits.map(s => [s, 'bad']));
      one = rung(q, marks);
      two = rung(`A ${mover} can attack ${fk.hits.length === 2 ? 'both' : 'all of them'} at once. Which square does it, and is that square safe?`, marks);
    } else if (fk) {
      const [a, b] = fk.names;
      two = rung(`After your first move, your ${fk.piece} can attack ${a === b ? `two ${a}s` : `their ${a} and ${b}`} at once. ${san.includes('+') ? 'Start with the check that drags them into it.' : m.captured ? 'Start with the capture they have to answer.' : 'Start with the move they have to answer.'}`);
    } else {
      one = rung(q, wing);
      two = san.includes('+') ? rung('It starts with a check. Their king has to answer it, and that’s when you win something.', wing)
        : m.captured ? rung(`It starts with a capture on ${to}. Work out what happens if they take back.`, { [m.to]: 'bad' })
        : rung(fallback || q, wing);
    }
  } else if (kind === 'pin') {
    let pin = pinFrom(after, m.to), ready = false;
    for (let s = 0; s < 64 && !ready; s++) {
      if (!c.board[s] || colorOfPiece(c.board[s]) !== me) continue;
      const p0 = pinFrom(c, s);
      if (p0) { pin = p0; ready = true; }   // the pin is already on the board
    }
    if (pin && c.board[pin.pinned] && c.board[pin.behind]) {
      const a = NAME[typeOf(c.board[pin.pinned])], b = NAME[typeOf(c.board[pin.behind])];
      one = rung(q, { [pin.behind]: 'hint' });
      if (a === 'king') two = rung(`Their king and ${b} stand on the same line. If the king is checked along it, it has to step aside. What’s left behind it?`, { [pin.pinned]: 'bad', [pin.behind]: 'bad' });
      else two = rung(`Their ${a} on ${sqName(pin.pinned)} stands in front of their ${b}. ${ready ? 'It can’t move away, so attack it again, or take what it was guarding.' : 'Which of your pieces can get onto that line?'}`,
        { [pin.pinned]: 'bad', [pin.behind]: 'hint' });
    }
  } else if (kind === 'hanging') {
    one = rung(q, wing);
    if (m.captured) {
      const n = defenders(c, m.to, them).length;
      two = rung(`Their ${NAME[typeOf(m.captured)]} on ${to} has ${n ? 'fewer defenders than attackers' : 'no defender at all'}. What can take it?`, { [m.to]: 'bad' });
    } else two = rung(fallback || q, wing);
  } else if (kind === 'save' && target !== null && target !== undefined && c.board[target]) {
    const att = c.attackers(target, them), arrows = att.map(a => ({ from: a, to: target, kind: 'bad' }));
    const name = NAME[typeOf(c.board[target])];
    one = rung(q, { [target]: 'bad' }, arrows);
    two = m.from === target ? rung(`Your ${name} has to move, but not every square is safe. Check each one: can anything of theirs take it there?`, { [target]: 'bad' }, arrows)
      : m.captured && att.includes(m.to) ? rung(`Your ${name} doesn’t have to run. Can you get rid of the piece that attacks it?`, { [target]: 'bad', [m.to]: 'bad' }, arrows)
      : rung(`Your ${name} doesn’t have to run. Can you defend it, or put something in the way?`, { [target]: 'bad' }, arrows);
  } else if (kind === 'threat') {
    if (last) one = rung(q, { [lastTo]: 'bad' });
    if (lastHits.length) {
      const marks = { [lastTo]: 'bad' };
      for (const s of lastHits) marks[s] = 'bad';
      two = rung(`Their ${NAME[typeOf(last)]} on ${sqName(lastTo)} is going after your ${pieces(lastHits)}. How do you deal with that without losing something else?`,
        marks, lastHits.map(s => ({ from: lastTo, to: s, kind: 'bad' })));
    } else {
      // Not the piece that just moved: look at the board as if it were their turn.
      const base = last ? { [lastTo]: 'bad' } : {};
      const parts = fen.split(' ');
      parts[1] = them; parts[3] = '-';
      const x = c.inCheck() ? null : new Chess(parts.join(' '));
      const mate = x && x.moves().find(v => { const y = x.clone(); y.make(v); return y.isCheckmate(); });
      let best = null;
      if (x && !mate) for (let s = 0; s < 64; s++) {
        if (!x.board[s] || colorOfPiece(x.board[s]) !== them) continue;
        for (const t of threatsFrom(x, s)) if (typeOf(x.board[t]) !== 'k' && (!best || VALUE[typeOf(x.board[t])] > VALUE[typeOf(x.board[best.to])])) best = { from: s, to: t };
      }
      if (c.inCheck()) two = rung('You’re in check, and there’s more than one way out. Which answer doesn’t lose anything?', { [c.kingSquare(me)]: 'bad' });
      else if (mate) two = rung(`They’re threatening checkmate: their ${NAME[typeOf(mate.piece)]} comes to ${sqName(mate.to)}. Cover that square, or give your king room.`,
        { [mate.to]: 'bad', [c.kingSquare(me)]: 'bad' }, [{ from: mate.from, to: mate.to, kind: 'bad' }]);
      else if (best) two = rung(`Their ${NAME[typeOf(x.board[best.from])]} on ${sqName(best.from)} is ready to take your ${NAME[typeOf(x.board[best.to])]} on ${sqName(best.to)}. How do you stop that without losing something else?`,
        { [best.to]: 'bad' }, [{ from: best.from, to: best.to, kind: 'bad' }]);
      else two = rung(fallback || q, base);
    }
  } else if (kind === 'win') {
    one = rung(q, wing);
    two = san.includes('+') ? rung('It starts with a check. Their king has to answer it, and that’s when you win something.', wing)
      : m.captured ? rung(`It starts with a capture on ${to}. Work out what happens if they take back.`, { [m.to]: 'bad' })
      : rung('It starts with a threat they can’t ignore. Which of their pieces is short of defenders?', wing);
  } else if (kind === 'kpawn') {
    const marks = { [c.kingSquare(me)]: 'hint', [c.kingSquare(them)]: 'bad' };
    one = rung(q, marks);
    two = rung(fallback || q, marks);
  } else {
    // Quiet positions (the strategy steps and "find a good plan"): the step's picture, then the square that matters.
    const v = STRATEGY[kind] ? strategyVisuals(fen, kind) : { marks: {}, arrows: [] };
    one = rung(q, v.marks, v.arrows);
    const dest = { [m.to]: 'hint' };
    if (m.castle) two = rung('Your knights and bishops are out. What does your king still need?', { [m.from]: 'hint' });
    else if (kind === 'develop') two = rung(`One of your pieces at home has a good square waiting on ${to}. Which one?`, dest);
    else if (kind === 'centre') two = rung(`The square that matters is ${to}. What can you put there?`, { ...v.marks, ...dest });
    else if (kind === 'files') {
      const col = {};
      for (let s = 0; s < 64; s++) if (s % 8 === m.to % 8) col[s] = 'area';
      two = rung(`The file to take is the ${to[0]}-file. Which of your pieces gets there?`, { ...col, ...dest });
    } else if (kind === 'trade' && m.captured) two = rung(`You can swap off their ${NAME[typeOf(m.captured)]} on ${to}. Which of your pieces makes it a fair trade?`, { [m.to]: 'bad' });
    else two = rung(`There’s a much better square for one of your pieces: ${to}. Which piece is doing too little where it stands?`, dest);
  }
  const three = rung(hintText(fen, uci), { ...two.marks, [m.from]: 'hint' }, two.arrows);
  return [one, two, three];
}

/** The kinds of mistake the coach keeps count of, with a tip for each. */
export const THEMES = {
  hanging: { name: 'Leaving things undefended', short: 'Undefended pieces',
    tip: 'Before every move, ask: is the piece I’m moving safe where it lands, and did I leave anything else unprotected? Count attackers and defenders.' },
  tactic: { name: 'Missing your opponent’s tactics', short: 'Opponent’s tactics',
    tip: 'Before you move, look at the position from your opponent’s side: what checks, captures and attacks do they have?' },
  missed: { name: 'Missing a chance to win material', short: 'Missed wins',
    tip: 'On your turn, look for your own checks, captures and attacks first — then the quiet moves.' },
  mate: { name: 'Checkmate danger', short: 'Checkmates',
    tip: 'Keep an eye on your king’s escape squares, and look for checks that could end the game — for both sides.' },
  opening: { name: 'Opening habits', short: 'Opening habits',
    tip: 'In the first ten moves: develop knights and bishops, fight for the centre, castle, and move each piece once.' },
  king: { name: 'King safety', short: 'King safety',
    tip: 'Castle early and keep the pawns in front of your king; don’t walk the king into the centre.' },
  position: { name: 'Slow or aimless moves', short: 'Aimless moves',
    tip: 'When there’s no tactic, improve your worst piece or make a plan — every move should do something.' },
};

/** The theme of a judged mistake (see THEMES). */
export function themeOf(fen, uci, j) {
  try { return explain(fen, uci, j).theme || 'position'; } catch (e) { return 'position'; }
}

/** The judgment shape explain() wants, from a saved puzzle (a mistake). */
export const puzzleJudgment = p => ({ kind: p.kind, before: p.score_before, after: p.score_after, best_uci: p.best_uci, best_pv: p.best_pv, reply_pv: p.reply_pv });

/** Count saved mistakes by theme: [{key, name, short, tip, count, ids}] most common first. */
export function themeCounts(mistakes) {
  const by = {};
  for (const p of mistakes) {
    const t = themeKey(p);
    (by[t] = by[t] || []).push(p.id);
  }
  return Object.entries(by).map(([key, ids]) => ({ key, ...THEMES[key], count: ids.length, ids }))
    .sort((a, b) => b.count - a.count);
}

// ---------------------------------------------------------------- puzzle concepts
//
// A puzzle teaches better when you know what kind of problem it is before you
// start. puzzleConcept() looks at the position, the best line and your game move
// and names the idea: checkmate, a fork, a pin, a free piece, winning material,
// saving a piece, stopping a threat, or (no tactic) finding a good plan. It also
// gives a prompt, a hint, the idea afterwards, and how many of your moves the
// solution has (forcing lines are played out move by move).

export const CONCEPTS = {
  mate: { name: 'Checkmate', icon: ic('c-mate'),
    lesson: 'Checkmate ends the game: the king is attacked and has no escape. At club level the classic is the back-rank mate — a rook or queen on the last row while the king’s own pawns box it in.',
    example: { fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', move: 'd1d8', caption: 'Rd8# — the pawns on f7, g7 and h7 trap their own king.' } },
  fork: { name: 'Fork', icon: ic('c-fork'),
    lesson: 'One piece attacks two things at once, and your opponent can only save one. Knights are the classic forkers because they jump; queens and even pawns fork too.',
    example: { fen: 'r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1', move: 'b5c7', caption: 'Nc7+ attacks the king and the rook. After the king moves, Nxa8.' } },
  pin: { name: 'Pin', icon: ic('c-pin'),
    lesson: 'A piece can’t move because something more valuable stands behind it. A pinned piece is a sitting target: attack it again and it can’t run away.',
    example: { fen: '4k3/8/2n5/8/8/8/8/4KB2 w - - 0 1', move: 'f1b5', caption: 'Bb5 pins the knight to the king: it can’t move, so it can be attacked again.' } },
  hanging: { name: 'Free piece', icon: ic('c-hanging'),
    lesson: 'A piece with no defender is free to take. Before every move, ask two questions: which of their pieces aren’t defended — and which of mine aren’t?',
    example: { fen: '4k3/8/8/2b5/8/1N6/8/4K3 w - - 0 1', move: 'b3c5', caption: 'The bishop on c5 has no defender: Nxc5 wins it.' } },
  win: { name: 'Win material', icon: ic('c-win'),
    lesson: 'Count attackers and defenders. If you attack something more times than it’s defended, you win it after the trades. Look at forcing moves first: checks, captures, attacks.',
    example: { fen: '3qk3/8/8/3p4/8/8/3Q4/3RK3 w - - 0 1', move: 'd2d5', caption: 'd5 is attacked twice (queen, rook) and defended once: after Qxd5 Qxd5 Rxd5 the pawn is yours.' } },
  save: { name: 'Save your piece', icon: ic('c-save'),
    lesson: 'When a piece is attacked you have four answers: move it, defend it, block the attack, or trade it off. If it’s attacked by something cheaper, defending isn’t enough — move it.',
    example: { fen: '4k3/8/3p4/4N3/8/8/8/4K3 w - - 0 1', move: 'e5c4', caption: 'The pawn on d6 attacks the knight: move it (Nc4, Nf3…).' } },
  threat: { name: 'Stop the threat', icon: ic('c-threat'),
    lesson: 'Before every move, ask what your opponent wants. Their checks, captures and attacks come first — stop the dangerous one before you make your own plans.',
    example: { fen: '4r1k1/8/8/8/8/8/5PPP/6K1 w - - 0 1', move: 'h2h3', caption: 'Black threatens Re1#. h3 gives your king an escape square.' } },
  plan: { name: 'Find a good plan', icon: ic('c-plan'),
    lesson: 'No tactic on the board? Make every move do something: develop a piece, take the centre, get your king safe, put rooks on open files, improve your worst piece.',
    example: { fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3', move: 'f1c4', caption: 'Bc4: develops a piece, eyes f7, and prepares to castle.' } },
  ...STRATEGY,   // the strategy part of the path (strategy.js)
};

const isForcing = (c, m) => !!m.captured || (() => { const x = new Chess(c.fen()); x.move(m); return x.inCheck(); })();

/** How many of your moves the solution has: keep going while the line is forcing (checks and captures). */
function solutionLength(fen, pv) {
  const c = new Chess(fen);
  let mine = 0;
  for (let i = 0; i < Math.min(pv.length, 6); i++) {
    const m = c.find(pv[i]);
    if (!m) break;
    if (i % 2 === 0) {
      if (mine > 0 && !isForcing(c, m)) break;   // after the first move, only checks and captures
      mine++;
    }
    c.move(pv[i]);
    if (c.isCheckmate()) break;
  }
  return Math.max(1, Math.min(mine, 3));
}

/**
 * The idea of a puzzle (a saved mistake). j: {kind, before, after, best_uci, best_pv, reply_pv}.
 * Returns {key, name, icon, prompt, hint, idea(solvedSan), steps}.
 */
export function puzzleConcept(fen, playedUci, j) {
  const start = new Chess(fen), me = start.turn, them = other(me);
  const best = playLine(fen, j.best_pv || [], 6);
  const m0 = best.moves[0];
  const bestSan = best.sans[0] || j.best_uci;
  const ex = explain(fen, playedUci, j);
  const out = { key: 'plan', prompt: '', hint: '', idea: '', steps: 1, bestSan };
  const after0 = new Chess(fen); if (m0) after0.move(m0.uci);
  const forkTargets = m0 ? threatsFrom(after0, m0.to).filter(s => typeOf(after0.board[s]) !== 'p') : [];
  const gain = swing(best.moves.slice(0, 5), me);
  const steps = solutionLength(fen, j.best_pv || []);

  if (j.before && j.before.mate > 0) {
    const n = j.before.mate;
    Object.assign(out, { key: 'mate', steps: Math.min(n, 3),
      prompt: n === 1 ? 'There’s checkmate in one here. Can you see it?' : `You can force checkmate in ${n}. What’s the first move?`,
      hint: 'Look at every check you have, even the surprising ones.',
      idea: 'That’s checkmate: the king is in check with nowhere to go. When you’re attacking, check every check.' });
  } else if (m0 && (gain >= 2 || (gain >= 1 && isForcing(start, m0)))) {
    const pinRaw = pinFrom(after0, m0.to);
    const pin = pinRaw && typeOf(after0.board[pinRaw.pinned]) !== 'p' ? pinRaw : null;
    const capt = m0.captured ? typeOf(m0.captured) : null;
    const undefended = capt && defenders(start, m0.to, them).length === 0;
    const lost = biggestLoss(best.moves.slice(0, 5), best.sans, them);
    const what = lost ? `${article(NAME[lost.type])} ${NAME[lost.type]}` : 'material';
    if (forkTargets.length >= 2 || (after0.inCheck() && forkTargets.length >= 1 && threatsFrom(after0, m0.to).length >= 2)) {
      const names = threatsFrom(after0, m0.to).filter(s => typeOf(after0.board[s]) !== 'p').map(s => NAME[typeOf(after0.board[s])]);
      Object.assign(out, { key: 'fork', steps,
        prompt: `You can win ${what}. Can one of your pieces attack two things at once?`,
        hint: 'Knights and queens make the best forks. Which square hits two targets?',
        idea: `That’s a fork: ${bestSan} hits the ${list([...new Set(names)])} at the same time, and they can only save one.` });
    } else if (pin) {
      Object.assign(out, { key: 'pin', steps,
        prompt: `You can win ${what}. One of their pieces is stuck in front of something bigger. Which one?`,
        hint: 'Find a piece that can’t move without exposing its king or queen.',
        idea: `That’s a pin: ${bestSan} pins the ${NAME[typeOf(after0.board[pin.pinned])]} to the ${NAME[typeOf(after0.board[pin.behind])]}. It can’t move without losing something bigger.` });
    } else if (undefended) {
      Object.assign(out, { key: 'hanging', steps: 1,
        prompt: 'Is anything of theirs left unguarded? Find it and grab it.',
        hint: 'Go through their pieces one by one: is each one defended?',
        idea: `Free piece! The ${NAME[capt]} on ${sqName(m0.to)} had no defenders, so ${bestSan} just wins it. Make it a habit: before every move, ask what’s unguarded, theirs and yours.` });
    } else {
      Object.assign(out, { key: 'win', steps,
        prompt: `There’s ${what} to win here. What are your checks, captures and attacks?`,
        hint: 'Start with forcing moves: checks first, then captures, then attacks.',
        idea: `${bestSan} starts it, and ${materialStory(best.moves.slice(0, 6), me) || 'you win ' + what}. Tactics hide in forcing moves: checks, captures and attacks.` });
    }
  } else if (ex.target !== null && start.board[ex.target] && colorOfPiece(start.board[ex.target]) === me) {
    const sq = ex.target, t = typeOf(start.board[sq]);
    const att = start.attackers(sq, them).length, def = defenders(start, sq, me).length;
    Object.assign(out, { key: 'save', steps: 1, target: sq,
      prompt: att > def ? `Your ${NAME[t]} on ${sqName(sq)} is in trouble: attacked ${times(att)}, defended ${def ? times(def) : 'by nothing'}. How do you save it?`
        : `Your ${NAME[t]} on ${sqName(sq)} is in danger. How do you keep it safe?`,
      hint: 'You can move it, defend it, block the attack, or trade it off.',
      idea: `Your ${NAME[t]} was attacked more times than it was defended. ${bestSan}${ex.bestWhy ? ' saves it: ' + ex.bestWhy : ' keeps it safe'}. Count attackers and defenders before every move.` });
  } else if ((j.after && j.after.mate < 0) || ex.theme === 'tactic' || ex.theme === 'mate') {
    const reply = ex.threat ? playLine(new Chess(fen).fen(), [playedUci, ...(j.reply_pv || []).slice(0, 1)]).sans[1] : '';
    Object.assign(out, { key: 'threat', steps: 1,
      prompt: j.after && j.after.mate < 0 ? 'Your opponent is threatening checkmate! What’s the threat, and how do you stop it?' : 'Your opponent has something nasty planned. What do they want? Stop it.',
      hint: 'Imagine it’s their move: what checks, captures and attacks would they have?',
      idea: `In the game you allowed ${reply || 'a strong reply'}. ${bestSan} stops it${ex.bestWhy ? ': ' + ex.bestWhy : ''}. Before you move, always ask what your opponent wants.` });
  } else if (m0 && ideaOf(start, m0, (start.full - 1) * 2 + (me === 'b' ? 1 : 0))) {
    // No tactic, and the best move follows one of the strategy ideas: the puzzle
    // belongs to that step of the path (develop, centre, worst piece, open files, trade).
    const key = ideaOf(start, m0, (start.full - 1) * 2 + (me === 'b' ? 1 : 0));
    return strategyConcept(fen, m0.uci, key);
  } else {
    Object.assign(out, { key: 'plan', steps: 1,
      prompt: 'No tactic this time. Find a move that makes your position better; more than one move counts.',
      hint: ex.theme === 'opening' || ex.theme === 'king' ? 'Develop a piece, take the centre, or get your king safe.' : 'Improve your worst piece, or stop what your opponent wants to do.',
      idea: `${bestSan}${ex.bestWhy ? ': ' + ex.bestWhy : ' was the strongest plan'}. When there’s no tactic, make every move do something useful.` });
  }
  return Object.assign(out, CONCEPTS[out.key]);
}

/** "Black just moved their knight to f6 — attacking your pawn on e4." (prevUci: the opponent's last move) */
export function lastMoveNote(fen, prevUci) {
  if (!prevUci) return '';
  const c = new Chess(fen), to = sqIndex(prevUci.slice(2, 4)), p = c.board[to];
  if (!p) return '';
  const who = SIDE[colorOfPiece(p)];
  const hits = threatsFrom(c, to).filter(s => typeOf(c.board[s]) !== 'k');
  const check = c.inCheck() ? ', giving check' : '';
  return `${who} just moved their ${NAME[typeOf(p)]} to ${sqName(to)}${check}${hits.length ? ` — it attacks your ${list(hits.map(s => `${NAME[typeOf(c.board[s])]} on ${sqName(s)}`))}` : ''}.`;
}

// ---------------------------------------------------------------- remembered labels
//
// Working out a puzzle's concept and mistake type takes a few milliseconds each,
// which adds up with a hundred puzzles on every visit to Puzzles or Today. A
// puzzle never changes, so both labels are remembered by puzzle id, in memory and
// in this browser's storage. Bump LABELS_VERSION when the rules above change.
const LABELS_VERSION = 2, LABELS_KEY = 'cc-puzzle-labels';
let labels = null, saveTimer = null;

function loadLabels() {
  if (labels) return labels;
  try {
    const saved = JSON.parse(localStorage.getItem(LABELS_KEY) || 'null');
    labels = saved && saved.v === LABELS_VERSION ? saved.l : {};
  } catch (e) { labels = {}; }
  return labels;
}

function saveLabels() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { localStorage.setItem(LABELS_KEY, JSON.stringify({ v: LABELS_VERSION, l: labels })); } catch (e) { /* storage full or off */ }
  }, 300);
}

function labelsOf(p) {
  const L = loadLabels(), k = String(p.id);
  if (!L[k]) {
    const j = puzzleJudgment(p);
    L[k] = { c: puzzleConcept(p.fen, p.played_uci, j).key, t: themeOf(p.fen, p.played_uci, j) };
    saveLabels();
  }
  return L[k];
}

/** A saved puzzle's concept key (see CONCEPTS), remembered. */
export const conceptKey = p => labelsOf(p).c;
/** A saved puzzle's mistake type (see THEMES), remembered. */
export const themeKey = p => labelsOf(p).t;

/** Work out labels for any new puzzles in the background, a few at a time. */
export function warmLabels(puzzles) {
  const todo = puzzles.filter(p => !loadLabels()[String(p.id)]);
  const step = deadline => {
    while (todo.length && (!deadline || deadline.timeRemaining() > 4)) labelsOf(todo.shift());
    if (todo.length) idle(step);
  };
  const idle = window.requestIdleCallback || (f => setTimeout(() => f(null), 30));
  if (todo.length) idle(step);
}

// ---------------------------------------------------------------- why a try doesn't work
//
// For a move you try in a puzzle (or as a second try in a game): what the
// opponent does against it, and why that hurts — the same reasoning as for game
// mistakes, plus, when nothing is lost, how it misses the puzzle's idea.

const MISSES = {
  mate: 'That isn’t checkmate, and the chance might slip away. Try every check.',
  fork: 'That doesn’t attack two things at once, so nothing’s won.',
  pin: 'That doesn’t use the pinned piece, so nothing’s won.',
  hanging: 'The unguarded piece is still sitting there. Look again.',
  win: 'That doesn’t win anything. Go back to checks, captures and attacks.',
  save: 'Your piece is still in trouble after that.',
  threat: 'That doesn’t stop what your opponent wants to do.',
  plan: 'It’s playable, but it doesn’t do much for your position.',
  develop: 'That doesn’t bring a new piece into the game.',
  centre: 'That leaves the centre to your opponent.',
  activate: 'Your worst piece is still doing nothing.',
  files: 'Your rooks still have no open line.',
  trade: 'That keeps the game complicated when you could make it simple.',
};

/**
 * try: {fen, uci, best: score before (best play), bestPv, after: score after the try
 * (the trier's side), replyPv, concept key?}. Returns {san, verdict, headline, reasons,
 * threat: {from,to}|null, target, replyLine}.
 */
export function whyNot({ fen, uci, best, bestPv, after, replyPv, concept = null }) {
  const c = new Chess(fen), m = c.clone().move(uci);
  const san = m ? m.san : uci;
  const wb = winChance(best), wa = winChance(after), drop = Math.max(0, wb - wa);
  const kind = drop >= 15 ? 'blunder' : drop >= 10 ? 'mistake' : 'inaccuracy';
  const ex = explain(fen, uci, { kind, before: best, after, best_pv: bestPv || [], reply_pv: replyPv || [] });
  const st = standing(after);
  const losesMaterial = ex.target !== null;
  const losing = wa < 35 || (after && after.mate < 0) || losesMaterial;
  const generic = r => /^That gives (White|Black) a good answer|^This gives away|^It weakens/.test(r);
  let reasons = ex.reasons.filter(r => !generic(r) && !/^Moving your king gives up castling|^You moved your|^Bringing the queen|^Pawn moves on the edge/.test(r));
  if (!reasons.length && concept && MISSES[concept]) reasons = [MISSES[concept]];
  if (!reasons.length) reasons = ex.reasons.slice(0, 1);
  if (concept && MISSES[concept] && !reasons.includes(MISSES[concept]) && !losing) reasons.push(MISSES[concept]);
  const headline = after && after.mate < 0 ? `Careful! ${san} lets your opponent checkmate you.`
    : losing && wa < 35 ? `Not quite. After ${san} you’d ${st === 'equal' ? 'only be equal' : st.replace(/^are /, 'be ')}.`
    : losing ? `Not quite. ${san} loses material.`
    : `${san} is playable, but there’s something much stronger. Have another look.`;
  const tried = new Chess(fen); tried.move(uci);   // the piece in danger, as it stands after your try
  const lostPiece = ex.target !== null && tried.board[ex.target] ? NAME[typeOf(tried.board[ex.target])] : '';
  const say = after && after.mate < 0 ? 'Careful, that lets them checkmate you.'
    : lostPiece ? `That drops your ${lostPiece}.`
    : losing ? 'That leaves you worse off.'
    : 'Playable, but there’s something better.';
  return { san, verdict: losing ? 'loses' : 'weaker', headline, reasons: reasons.slice(0, 3), threat: ex.threat, target: ex.target, replyLine: ex.replyLine, say };
}

/** "in the end you win a queen for a rook" — what each side takes along a line, in words. */
export function materialStory(moves, me) {
  const mine = [], theirs = [];
  for (const m of moves) if (m.captured) (colorOfPiece(m.piece) === me ? mine : theirs).push(typeOf(m.captured));
  const name = ts => list(ts.sort((a, b) => VALUE[b] - VALUE[a]).map(t => `${article(NAME[t])} ${NAME[t]}`));
  const net = swing(moves, me);
  if (!mine.length) return '';
  if (net <= 0) return '';   // no clear gain in this stretch: the caller says it simply
  if (!theirs.length) return `you win ${name(mine)}`;
  return `in the end you win ${name(mine)} for ${name(theirs)}`;
}

/**
 * What to draw on the board at the start of a puzzle, so the words have a picture:
 * for "save your piece", every attacker (red) and defender (green) of the piece;
 * otherwise, what the opponent's last move attacks (red).
 * Returns {arrows: [{from,to,kind}], marks: {square: kind}, legend}.
 */
export function puzzleVisuals(fen, prevUci, concept) {
  const c = new Chess(fen), me = c.turn, them = other(me);
  const arrows = [], marks = {};
  if (concept && concept.key === 'save' && concept.target !== undefined && concept.target !== null && c.board[concept.target]) {
    const sq = concept.target;
    for (const a of c.attackers(sq, them)) arrows.push({ from: a, to: sq, kind: 'bad' });
    for (const d of defenders(c, sq, me)) arrows.push({ from: d, to: sq, kind: 'best' });
    marks[sq] = 'bad';
    return { arrows, marks, legend: arrows.some(a => a.kind === 'best') ? 'red: attacking it · green: defending it' : 'red: attacking it — nothing defends it' };
  }
  if (prevUci) {
    const to = sqIndex(prevUci.slice(2, 4));
    if (c.board[to] && colorOfPiece(c.board[to]) === them) {
      for (const t of threatsFrom(c, to).filter(x => typeOf(c.board[x]) !== 'k')) { arrows.push({ from: to, to: t, kind: 'bad' }); marks[t] = 'bad'; }
      if (c.inCheck()) marks[c.kingSquare(me)] = 'bad';
    }
  }
  return { arrows, marks, legend: arrows.length ? 'red: what their last move attacks' : '' };
}

// ---------------------------------------------------------------- library puzzles (Lichess)
//
// Library puzzles come with a theme and their solution, but no game move of
// yours, so their concept is built from the position and the solution itself.

/** For a "defend" library puzzle: Save your piece if the first move rescues an attacked
 *  piece (or defends it), otherwise Stop the threat. */
export function defendKind(fen, firstUci) {
  const c = new Chess(fen), me = c.turn, them = other(me);
  const from = sqIndex(firstUci.slice(0, 2)), p = c.board[from];
  if (p && typeOf(p) !== 'k') {
    const att = c.attackers(from, them), def = defenders(c, from, me);
    const cheaper = att.some(a => VALUE[typeOf(c.board[a])] < VALUE[typeOf(p)]);
    if (att.length && (att.length > def.length || cheaper)) return { key: 'save', target: from };
  }
  return { key: 'threat', target: null };
}

/**
 * The concept of a library puzzle. fen: the position you see (after the opponent's
 * move); solution: your moves and their answers (UCI); key: the path step.
 * Returns the same shape as puzzleConcept().
 */
export function libraryConcept(fen, solution, key) {
  if (STRATEGY[key]) return strategyConcept(fen, solution[0], key);
  const start = new Chess(fen), me = start.turn;
  const line = playLine(fen, solution, 7);
  const m0 = line.moves[0], san = line.sans[0] || solution[0];
  const after0 = new Chess(fen); if (m0) after0.move(m0.uci);
  const steps = Math.min(3, Math.ceil(solution.length / 2));
  const story = materialStory(line.moves, me);
  const out = { key, steps, bestSan: san, prompt: '', hint: '', idea: '' };
  if (key === 'mate') {
    const n = steps;
    Object.assign(out, { prompt: n === 1 ? 'There’s checkmate in one here. Can you see it?' : `You can force checkmate in ${n}. What’s the first move?`,
      hint: 'Look at every check you have, even the surprising ones.',
      idea: `That’s checkmate${n > 1 ? `, and ${san} starts it` : ''}: the king is in check with nowhere to go. When you’re attacking, check every check.` });
  } else if (key === 'fork') {
    const hits = m0 ? threatsFrom(after0, m0.to).map(s => NAME[typeOf(after0.board[s])]) : [];
    Object.assign(out, { prompt: 'Can one of your pieces attack two things at once?',
      hint: 'Knights and queens make the best forks. Which square hits two targets?',
      idea: `That’s a fork: ${san} hits the ${list([...new Set(hits)]) || 'two pieces'} at the same time${story ? `, and ${story}` : ', and they can only save one'}.` });
  } else if (key === 'pin') {
    Object.assign(out, { prompt: 'One of their pieces is stuck in front of something bigger. How do you use it?',
      hint: 'Find a piece that can’t move without exposing its king or queen, then attack it.',
      idea: `That’s a pin, and ${san} makes it count${story ? `: ${story}` : ''}. A pinned piece can’t run away, so attack it again.` });
  } else if (key === 'hanging') {
    const t = m0 && m0.captured ? NAME[typeOf(m0.captured)] : 'piece';
    Object.assign(out, { steps: Math.min(steps, 2), prompt: 'Is anything of theirs left unguarded? Find it and grab it.',
      hint: 'Go through their pieces one by one: is each one defended?',
      idea: `Free piece! The ${t}${m0 ? ' on ' + sqName(m0.to) : ''} had no proper defence, so ${san} wins it. Make it a habit: before every move, ask what’s unguarded.` });
  } else if (key === 'save' || key === 'threat') {
    const d = defendKind(fen, solution[0]);
    const p = d.target !== null ? NAME[typeOf(start.board[d.target])] : '';
    Object.assign(out, key === 'save'
      ? { target: d.target, prompt: `Your ${p} on ${sqName(d.target)} is in danger. How do you keep it safe? Watch for tricks.`,
          hint: 'Move it, defend it, or block the attack, and make sure the move doesn’t lose something else.',
          idea: `${san} keeps your ${p} safe. Count attackers and defenders before every move.` }
      : { prompt: 'Your opponent has something nasty planned. What is it, and what’s the one move that stops it?',
          hint: 'Imagine it’s their move: what checks, captures and attacks would they have?',
          idea: `${san} is the only move that holds. Before every move, ask what your opponent wants.` });
  } else {
    Object.assign(out, { prompt: 'There’s material to win here. What are your checks, captures and attacks?',
      hint: 'Start with forcing moves: checks first, then captures, then attacks.',
      idea: `${san} starts it${story ? `, and ${story}` : ''}. Tactics hide in forcing moves: checks, captures and attacks.` });
  }
  return Object.assign(out, CONCEPTS[key]);
}

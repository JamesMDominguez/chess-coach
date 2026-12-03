// Chess.com games → what the server stores. The import form itself is in
// Settings (react/ChessComImport.jsx).
import { Chess, parsePGN } from './chess.js';

/** Chess.com game JSON → moves, positions and which side you were. */
export function toMoves(raw, user) {
  const [p] = parsePGN(raw.pgn);
  if (!p) return null;
  const c = new Chess(p.headers.FEN || undefined), fens = [c.fen()], moves = [], sans = [];
  for (const s of p.moves) {
    const m = c.move(s);
    if (!m) break;
    moves.push(m.uci); sans.push(m.san); fens.push(c.fen());
  }
  if (moves.length < 6) return null;
  const color = raw.white.toLowerCase() === user.toLowerCase() ? 'white' : raw.black.toLowerCase() === user.toLowerCase() ? 'black' : null;
  if (!color) return null;
  return { url: raw.url, end_time: raw.end_time, time_class: raw.time_class, white: raw.white, black: raw.black,
    user_color: color, result: p.headers.Result, start_fen: c.startFen, moves, sans, fens, mated: c.isCheckmate() };
}

// Importing your Chess.com games (shown in Settings): your username, how many
// recent games, and the progress while the coach checks them for mistakes,
// which become puzzles.
import { Chess, parsePGN } from './chess.js';
import { api, state, saveSettings, esc, toast, refreshBadge } from './app.js';
import { ic } from './icons.js';

let pollTimer = null;

/** Fill `box` with the import form. The username input has id "user" (Settings saves it too). */
export function importPanel(box) {
  const user = state.settings.chesscom_user || '';
  box.innerHTML = `<div class="row" style="flex-wrap:wrap">
      <input type="text" id="user" placeholder="Chess.com username" value="${esc(user)}" style="flex:1;min-width:200px" aria-label="Chess.com username">
      <select id="count" aria-label="How many games"><option value="10">Last 10 games</option><option value="25" selected>Last 25 games</option><option value="50">Last 50 games</option></select>
      <button class="tonal" id="go">${ic('download')}Import games</button>
    </div>
    <div id="istatus" class="muted small" style="margin-top:8px"></div>`;
  box.querySelector('#go').onclick = () => importGames(box, box.querySelector('#user').value.trim(), +box.querySelector('#count').value);
  poll(box, false);
}

async function importGames(box, user, count) {
  if (!user) { toast('Type your Chess.com username first.'); return; }
  const st = box.querySelector('#istatus'), go = box.querySelector('#go');
  go.disabled = true;
  st.textContent = 'Asking Chess.com for your games…';
  try {
    if (user !== state.settings.chesscom_user) await saveSettings({ chesscom_user: user });
    const r = await api('chesscom/fetch', { username: user, count });
    if (!r.games.length) { st.textContent = r.total ? 'Those games are already in. Nothing new.' : 'No games found for that username.'; go.disabled = false; return; }
    const games = r.games.map(raw => toMoves(raw, user)).filter(Boolean);
    const res = await api('chesscom/import', { games });
    st.textContent = `Added ${res.added} games. Checking them now…`;
    poll(box, true);
  } catch (e) {
    st.textContent = e.message;
  }
  go.disabled = false;
}

/** Chess.com game JSON → moves, positions and which side you were. */
function toMoves(raw, user) {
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

/** While games are being checked: progress under the form (stops when you leave the page). */
function poll(box, force) {
  clearInterval(pollTimer);
  const tick = async () => {
    const st = box.querySelector('#istatus');
    if (!box.isConnected || !st) { clearInterval(pollTimer); return; }
    let j;
    try { j = await api('jobs'); } catch (e) { return; }
    if (j.waiting) {
      st.innerHTML = `Checking your games: ${j.done} of ${j.queued} done${j.current ? ' (' + esc(j.current) + ')' : ''} · ${j.puzzles} new puzzles so far
        <div class="bar" style="margin-top:6px"><i style="width:${Math.round(100 * j.done / Math.max(1, j.queued))}%"></i></div>`;
    } else {
      clearInterval(pollTimer);
      if (j.queued) {
        st.textContent = `Done: ${j.puzzles} new puzzles from your games.`;
        if (j.puzzles && force) refreshBadge();
      }
    }
  };
  tick();
  pollTimer = setInterval(tick, 1500);
}

// Today: what to practise now, and how you've been doing.
import { api, esc, when } from './app.js';
import { ALL_LINES } from './openings-data.js';
import { themeCounts } from './coach.js';
import { ic } from './icons.js';

export async function show(el) {
  const [h, o, mk] = await Promise.all([api('home'), api('openings'), api('mistakes')]);
  const themes = themeCounts(mk.mistakes);
  const most = themes[0] ? themes[0].count : 0;
  const now = Date.now() / 1000;
  const openDue = ALL_LINES.filter(l => o.progress[l.id] && o.progress[l.id].due <= now).length;
  const started = ALL_LINES.filter(l => o.progress[l.id]).length;
  const w = h.week;
  const pz = w.puzzle || { n: 0, ok: 0 };
  const games = h.games;
  const recent = games.slice(0, 10);
  const avg = k => { const xs = recent.filter(g => g.analysed); return xs.length ? (xs.reduce((a, g) => a + (g[k] || 0), 0) / xs.length) : null; };
  const blunders = avg('blunders'), accs = recent.filter(g => g.accuracy != null);
  const acc = accs.length ? Math.round(accs.reduce((a, g) => a + g.accuracy, 0) / accs.length) : null;
  const hour = new Date().getHours();
  const hello = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  el.innerHTML = `<div class="page">
    <div class="head"><div class="grow"><h1>${hello}</h1>
      <p class="muted">${h.streak ? `You’ve practised ${h.streak} day${h.streak > 1 ? 's' : ''} in a row. Keep it going.` : 'A little practice every day beats a lot once a week.'}</p></div></div>

    <div class="grid three">
      <div class="card">
        <h3>Puzzles from your mistakes</h3>
        <div class="stat">${h.puzzles_due}</div>
        <p class="muted">${h.puzzles_due ? 'waiting for you today' : h.puzzles_total ? 'nothing due — nice' : 'none yet: play a game or import yours'}</p>
        <a class="btn ${h.puzzles_due ? 'primary' : ''}" href="${h.puzzles_due ? '#puzzles/solve' : '#puzzles'}">${ic('puzzle')}${h.puzzles_due ? 'Solve them' : 'Open puzzles'}</a>
      </div>
      <div class="card">
        <h3>Opening lines</h3>
        <div class="stat">${openDue}</div>
        <p class="muted">${openDue ? 'due for review' : started ? `${started} lines learned, none due` : 'pick an opening to learn'}</p>
        <a class="btn ${openDue ? 'primary' : ''}" href="${openDue ? '#openings/practice' : '#openings'}">${ic('book')}${openDue ? 'Review them' : 'Open openings'}</a>
      </div>
      <div class="card">
        <h3>Play the coach</h3>
        <div class="stat">${(w.game && w.game.n) || 0}</div>
        <p class="muted">games this week</p>
        <a class="btn ${!h.puzzles_due && !openDue ? 'primary' : ''}" href="#play">${ic('pawn')}Play a game</a>
      </div>
    </div>

    <div class="grid two" style="margin-top:14px">
      <div class="card">
        <h2>How you’re doing</h2>
        <div class="grid three">
          <div><div class="stat">${acc ?? '—'}${acc != null ? '<span class="small">%</span>' : ''}</div><div class="muted small">accuracy, last ${accs.length || ''} games</div></div>
          <div><div class="stat">${blunders != null ? blunders.toFixed(1) : '—'}</div><div class="muted small">blunders per game</div></div>
          <div><div class="stat">${pz.n ? Math.round(100 * pz.ok / pz.n) + '<span class="small">%</span>' : '—'}</div><div class="muted small">puzzles right this week</div></div>
        </div>
        <p class="muted small" style="margin-top:12px">${themes.length ? '' : tip(h, blunders)}</p>
        ${themes.length ? `<h3 style="margin-top:6px">Your most common mistakes</h3>
          <div class="themes">${themes.slice(0, 5).map(t => `
            <a class="theme-row" href="#puzzles/theme/${t.key}" title="Practise these">
              <span class="tname">${esc(t.name)}</span>
              <span class="tbar"><i style="width:${Math.max(6, Math.round(100 * t.count / most))}%"></i></span>
              <span class="tcount">${t.count}</span>
            </a>`).join('')}</div>
          <div class="note" style="min-height:0;margin-top:12px"><b>Work on: ${esc(themes[0].name.toLowerCase())}.</b> ${esc(themes[0].tip)}</div>
          <div class="row" style="margin-top:10px"><a class="btn tonal" href="#puzzles/theme/${themes[0].key}">${ic('target')}Practise ${esc(themes[0].short.toLowerCase())} (${themes[0].count})</a></div>` : ''}
      </div>
      <div class="card">
        <h2>Recent games</h2>
        ${recent.length ? `<div class="list">${recent.map(g => {
          const you = g.user_color === 'white' ? g.white : g.black, opp = g.user_color === 'white' ? g.black : g.white;
          const won = (g.result === '1-0' && g.user_color === 'white') || (g.result === '0-1' && g.user_color === 'black');
          const res = g.result === '1/2-1/2' ? 'Draw' : won ? 'Won' : g.result ? 'Lost' : '';
          return `<div class="item"><div class="grow"><b>${esc(res)}</b> vs ${esc(opp)} <span class="muted small">· ${g.source === 'chesscom' ? 'Chess.com' : 'Coach'} · ${when(g.played_at)}</span></div>
            ${g.analysed ? `${g.blunders ? `<span class="tag blunder">${g.blunders} blunder${g.blunders > 1 ? 's' : ''}</span>` : ''}
              ${g.mistakes ? `<span class="tag mistake">${g.mistakes} mistake${g.mistakes > 1 ? 's' : ''}</span>` : ''}
              ${!g.blunders && !g.mistakes ? '<span class="tag good">clean</span>' : ''}` : '<span class="muted small">checking…</span>'}</div>`;
        }).join('')}</div>` : '<p class="muted">No games yet.</p>'}
      </div>
    </div>
  </div>`;
}

function tip(h, blunders) {
  if (blunders != null && blunders >= 1.5) return 'Tip: before every move, ask “what does my opponent’s last move attack?” and “is the piece I’m moving safe where it lands?” — most blunders at this level are pieces left hanging.';
  if (h.puzzles_due > 15) return 'Tip: puzzles from your own games are the fastest way to stop repeating mistakes. Try to clear them each day.';
  if (blunders != null) return 'Tip: when you’re ahead, trade pieces. When you’re behind, keep pieces on and look for tricks.';
  return 'Tip: play a few games against the coach at a level where you win about half the time.';
}

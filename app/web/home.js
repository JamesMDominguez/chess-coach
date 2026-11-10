// Today: what to practise now, and how you've been doing.
import { api, esc, when, topbar, titlePill, announceBadges } from './app.js';
import { ALL_LINES } from './openings-data.js';
import { themeCounts } from './coach.js';
import { ic } from './icons.js';

export async function show(el, args = []) {
  if (args[0] === 'badges') return showBadges(el);
  const [h, o, mk, bd] = await Promise.all([api('home'), api('openings'), api('mistakes'), api('badges').catch(() => null)]);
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
      <p class="muted">${h.streak ? `${h.streak}-day streak. Keep it going.` : 'A little practice every day beats a lot once a week.'}</p></div></div>

    ${goalCard(h.xp)}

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

    ${bd ? badgeCard(bd.badges) : ''}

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

/** Today's goal: the ring, the streak, Daily practice, the last 5 weeks and this week's XP. */
function goalCard(x) {
  if (!x) return '';
  const pct = Math.min(100, Math.round(100 * x.today / x.goal));
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const maxDay = Math.max(x.goal, ...x.week.map(d => d.xp));
  const dayName = d => days[new Date(d.date + 'T12:00').getDay()];
  // Calendar: 5 weeks, Monday first, today last.
  const first = new Date(x.calendar[0].date + 'T12:00').getDay();
  const pad = (first + 6) % 7;
  return `<div class="card goal-card">
    <div class="goal-main">
      <div class="daily-ring big ${x.done_today ? 'done' : ''}"><svg viewBox="0 0 36 36"><circle class="track" cx="18" cy="18" r="15"/><circle class="fill" cx="18" cy="18" r="15" pathLength="100" stroke-dasharray="${pct} 100"/></svg>
        <span>${x.done_today ? '🔥' : `${x.today}<small>/${x.goal}</small>`}</span></div>
      <div class="goal-text">
        <h2>${x.done_today ? 'Goal done for today' : x.today ? `${x.goal - x.today} XP to go today` : 'Today’s goal: ' + x.goal + ' XP'}</h2>
        <p class="muted">${x.streak ? `🔥 <b>${x.streak}-day streak</b>` : 'Start a streak today'}${x.freezes ? ` · 🧊 ${x.freezes} streak freeze${x.freezes > 1 ? 's' : ''} saved` : ''}${x.best_streak > x.streak ? ` · best ${x.best_streak}` : ''}</p>
        <p class="small muted">Earn XP by solving puzzles (10 each), drilling openings (10), playing the coach (20) and fixing your own mistakes (5). Every 7 days in a row earns a streak freeze.</p>
        <a class="btn primary" href="#puzzles/daily">${ic('target')}${x.done_today ? 'Practise more' : 'Daily practice'}</a>
      </div>
    </div>
    <div class="goal-side">
      <div>
        <h3>This week</h3>
        <div class="week-bars">${x.week.map(d => `<div class="wb ${d.xp >= x.goal ? 'met' : ''}" title="${d.date}: ${d.xp} XP">
          <i style="height:${Math.round(100 * d.xp / maxDay)}%"></i><span>${dayName(d)[0]}</span></div>`).join('')}
          <div class="wb-goal" title="Daily goal: ${x.goal} XP" style="bottom:calc(16px + (100% - 16px) * ${(x.goal / maxDay).toFixed(3)})"></div></div>
      </div>
      <div>
        <h3>Last 5 weeks</h3>
        <div class="cal">${'<i class="pad"></i>'.repeat(pad)}${x.calendar.map((d, i) => `<i class="${d.state || (d.xp ? 'some' : '')} ${i === x.calendar.length - 1 ? 'today' : ''}" title="${d.date}: ${d.xp} XP${d.state === 'frozen' ? ' (streak freeze)' : ''}"></i>`).join('')}</div>
      </div>
    </div>
  </div>`;
}

/** A badge: its icon in a circle, the name, and what it's for (or how far along you are). */
function badgeTile(b, withDesc = true) {
  const got = !!b.earned;
  const pct = b.have != null ? Math.round(100 * b.have / b.target) : 0;
  const sub = got ? `Earned ${esc(when(b.earned).toLowerCase() === 'today' ? 'today' : when(b.earned))}`
    : b.target > 1 && b.have ? `${b.have} of ${b.target}` : '';
  return `<div class="badge ${got ? 'got' : 'locked'}" title="${esc(b.desc)}">
    <span class="badge-icon">${ic(b.icon)}</span>
    <b>${esc(b.name)}</b>
    ${withDesc ? `<span class="small muted">${esc(b.desc)}</span>` : ''}
    ${!got && b.target > 1 && b.have ? `<span class="bar"><i style="width:${pct}%"></i></span>` : ''}
    ${sub ? `<span class="small muted">${sub}</span>` : ''}
  </div>`;
}

/** Today's badges card: the latest you've earned and the ones you're closest to. */
function badgeCard(list) {
  const got = list.filter(b => b.earned).sort((a, b) => b.earned - a.earned);
  const next = list.filter(b => !b.earned).sort((a, b) => (b.have || 0) / b.target - (a.have || 0) / a.target).slice(0, 3);
  return `<div class="card badges-card" style="margin-top:14px">
    <div class="head" style="margin-bottom:10px"><div class="grow"><h2>Badges</h2>
      <p class="muted small">${got.length} of ${list.length} earned</p></div>
      <a class="btn tonal" href="#home/badges">${ic('star')}See all</a></div>
    <div class="badges-row">
      ${got.length ? `<div><h3>Latest</h3><div class="badge-grid">${got.slice(0, 4).map(b => badgeTile(b, false)).join('')}</div></div>` : ''}
      <div><h3>Up next</h3><div class="badge-grid">${next.map(b => badgeTile(b)).join('')}</div></div>
    </div>
  </div>`;
}

/** Every badge, grouped (#home/badges). */
async function showBadges(el) {
  const { badges, new_badges } = await api('badges');
  if (new_badges && new_badges.length) announceBadges(new_badges);
  const got = badges.filter(b => b.earned).length;
  topbar({ left: titlePill({ back: '#home', icon: ic('star'), title: 'Badges', sub: `${got} of ${badges.length} earned` }) });
  const groups = [...new Set(badges.map(b => b.group))];
  el.innerHTML = `<div class="page">
    <div class="head"><div class="grow"><h1>Badges</h1>
      <p class="muted">Milestones for practising: solving puzzles, keeping your streak, beating the coach and working through the skill path.</p></div></div>
    ${groups.map(g => {
      const bs = badges.filter(b => b.group === g);
      return `<div class="card" style="margin-top:14px"><h2>${esc(g)} <span class="muted small">${bs.filter(b => b.earned).length} of ${bs.length}</span></h2>
        <div class="badge-grid wide">${bs.map(b => badgeTile(b)).join('')}</div></div>`;
    }).join('')}
  </div>`;
}

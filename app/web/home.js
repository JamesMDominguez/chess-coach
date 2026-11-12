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
  const recent = games.slice(0, 10), shown = recent.slice(0, 5);
  const avg = k => { const xs = recent.filter(g => g.analysed); return xs.length ? (xs.reduce((a, g) => a + (g[k] || 0), 0) / xs.length) : null; };
  const blunders = avg('blunders'), accs = recent.filter(g => g.accuracy != null);
  const acc = accs.length ? Math.round(accs.reduce((a, g) => a + g.accuracy, 0) / accs.length) : null;
  const hour = new Date().getHours();
  const hello = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  const got = bd ? bd.badges.filter(b => b.earned).length : 0;
  el.innerHTML = `<div class="page today">
    <div class="head"><div class="grow"><h1>${hello}</h1></div></div>

    ${todayCard(h.xp, todayPlan(h, openDue, started), bd ? `<a href="#home/badges">${got} of ${bd.badges.length} badges</a>` : '')}

    <div class="grid two today-more">
      <div class="card">
        <h2>How you’re doing</h2>
        <div class="today-stats">
          <div><b>${acc ?? '—'}${acc != null ? '<small>%</small>' : ''}</b><span>accuracy, last ${accs.length || ''} games</span></div>
          <div><b>${blunders != null ? blunders.toFixed(1) : '—'}</b><span>blunders a game</span></div>
          <div><b>${pz.n ? Math.round(100 * pz.ok / pz.n) + '<small>%</small>' : '—'}</b><span>puzzles right this week</span></div>
        </div>
        ${themes.length ? `<h3>Most common mistakes</h3>
          <div class="themes">${themes.slice(0, 3).map(t => `
            <a class="theme-row" href="#puzzles/theme/${t.key}" title="Practise these: ${esc(t.tip)}">
              <span class="tname">${esc(t.name)}</span>
              <span class="tbar"><i style="width:${Math.max(6, Math.round(100 * t.count / most))}%"></i></span>
              <span class="tcount">${t.count}</span>
            </a>`).join('')}</div>` : `<p class="muted small">${tip(h, blunders)}</p>`}
      </div>
      <div class="card">
        <h2>Recent games</h2>
        ${shown.length ? `<div class="game-list">${shown.map(g => {
          const opp = g.user_color === 'white' ? g.black : g.white;
          const won = (g.result === '1-0' && g.user_color === 'white') || (g.result === '0-1' && g.user_color === 'black');
          const res = g.result === '1/2-1/2' ? 'Draw' : won ? 'Won' : g.result ? 'Lost' : '';
          const errs = (g.blunders || 0) + (g.mistakes || 0);
          return `<div class="game-row"><b class="res ${res.toLowerCase()}">${esc(res)}</b>
            <span class="grow">vs ${esc(opp)} <span class="muted small">· ${when(g.played_at)}</span></span>
            <span class="muted small">${!g.analysed ? 'checking…' : errs ? `${errs} mistake${errs > 1 ? 's' : ''}` : 'clean'}</span></div>`;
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

/**
 * Today's plan: puzzles, openings, a game, in that order. Each ticks off when
 * done today (from the server's count of today's practice); the first one not
 * done gets the one highlighted button.
 */
function todayPlan(h, openDue, started) {
  const t = h.today || {}, done = k => t[k] || 0;
  const items = [];
  if (h.puzzles_due || done('puzzle')) {
    const n = done('puzzle'), goal = Math.min(10, n + h.puzzles_due);
    items.push({ icon: 'puzzle', title: `Solve ${goal} puzzle${goal === 1 ? '' : 's'}`, done: n >= goal,
      sub: n >= goal ? `${n} solved today` : `${n ? `${n} of ${goal} done · ` : ''}from your own mistakes`, href: '#puzzles/solve', go: n ? 'Continue' : 'Start' });
  }
  if (openDue) items.push({ icon: 'book', title: `Review ${openDue} opening line${openDue > 1 ? 's' : ''}`, done: false, sub: 'play them from memory', href: '#openings/practice', go: 'Review' });
  else if (!started) items.push({ icon: 'book', title: 'Learn your first opening line', done: done('opening') > 0, sub: 'move by move, with why each move is played', href: '#openings', go: 'Learn' });
  else items.push({ icon: 'book', title: 'Opening lines', done: true, sub: done('opening') ? 'reviewed today' : 'none due today', href: '#openings', go: 'Open' });
  items.push({ icon: 'pawn', title: 'Play a game against the coach', done: done('game') > 0, sub: done('game') ? `${done('game')} played today` : 'it stops you when you make a mistake', href: '#play', go: 'Play' });
  return items;
}

/**
 * The Today card: the goal ring, goal and streak on one line with a small chart
 * of this week's XP beside them, then today's plan as a plain list.
 * (How XP is earned: the heading's tooltip.)
 */
function todayCard(x, plan, badges) {
  if (!x) return '';
  const pct = Math.min(100, Math.round(100 * x.today / x.goal));
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const maxDay = Math.max(x.goal, ...x.week.map(d => d.xp));
  const next = plan.findIndex(i => !i.done);
  return `<div class="card today-card">
    <div class="today-top">
      <div class="daily-ring ${x.done_today ? 'done' : ''}"><svg viewBox="0 0 36 36"><circle class="track" cx="18" cy="18" r="15"/><circle class="fill" cx="18" cy="18" r="15" pathLength="100" stroke-dasharray="${pct} 100"/></svg>
        <span>${x.done_today ? '🔥' : `${x.today}`}</span></div>
      <div class="grow">
        <h2 title="Earn XP by solving puzzles (10 each), drilling openings (10), playing the coach (20) and fixing your own mistakes (5). Every 7 days in a row earns a streak freeze.">${x.done_today ? 'Goal done for today' : x.today ? `${x.goal - x.today} XP to today’s goal` : `Today’s goal: ${x.goal} XP`}</h2>
        <p class="muted small">${x.streak ? `${x.streak}-day streak` : 'Start a streak today'}${x.freezes ? ` · ${x.freezes} freeze${x.freezes > 1 ? 's' : ''}` : ''}${badges ? ` · ${badges}` : ''}</p>
      </div>
      <div class="week-mini" title="This week’s XP (the line is your daily goal)">${x.week.map(d => `<i class="${d.xp >= x.goal ? 'met' : ''}" style="height:${Math.max(6, Math.round(100 * d.xp / maxDay))}%" title="${days[new Date(d.date + 'T12:00').getDay()]}: ${d.xp} XP"></i>`).join('')}
        <span class="goal-line" style="bottom:${Math.round(100 * x.goal / maxDay)}%"></span></div>
    </div>
    <ol class="plan">${plan.map((i, k) => `<li class="${i.done ? 'done' : k === next ? 'next' : ''}">
        <span class="plan-mark">${i.done ? ic('check') : ic(i.icon)}</span>
        <span class="grow"><b>${esc(i.title)}</b> <span class="muted small">${esc(i.sub)}</span></span>
        ${i.done ? '' : `<a class="btn ${k === next ? 'primary' : 'ghost'}" href="${i.href}">${esc(i.go)}</a>`}
      </li>`).join('')}</ol>
    ${next < 0 ? `<p class="plan-more muted small">All done for today. <a href="#puzzles/daily">Practise more</a></p>` : ''}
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

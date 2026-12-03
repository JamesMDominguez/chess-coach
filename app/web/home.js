// Today: what to practise now, and how you've been doing.
import { api, esc, when, topbar, titlePill, announceBadges } from './app.js';
import { ALL_LINES } from './openings-data.js';
import { themeCounts } from './coach.js';
import { ic } from './icons.js';
import { listModal } from './modal.js';
import { shapes, shapeForKey, pathFor, morph, IDENTITY } from './shapemorph.js';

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
  const recent = games.slice(0, 10), shown = recent.slice(0, 3);   // 3 here, the rest under See all
  const avg = k => { const xs = recent.filter(g => g.analysed); return xs.length ? (xs.reduce((a, g) => a + (g[k] || 0), 0) / xs.length) : null; };
  const blunders = avg('blunders'), accs = recent.filter(g => g.accuracy != null);
  const acc = accs.length ? Math.round(accs.reduce((a, g) => a + g.accuracy, 0) / accs.length) : null;
  const hour = new Date().getHours();
  const hello = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  const got = bd ? bd.badges.filter(b => b.earned).length : 0;
  const x = h.xp;
  el.innerHTML = `<div class="page today">
    <div class="page-title"><span class="title-tile">${ic('home')}</span><h1>Today</h1></div>

    ${planCard(x, todayPlan(h, openDue, started), bd ? { got, all: bd.badges.length } : null, hello)}

    <div class="grid two today-more">
      <div class="today-col">
        <div class="card section">
          <div class="section-head"><h2>How you’re doing</h2>${themes.length > 3 ? `<button class="see-all link" id="all-mistakes">See all ${ic('chev', true)}</button>` : ''}</div>
          <div class="big-line"><b>${acc ?? '—'}${acc != null ? '<small>%</small>' : ''}</b><span>accuracy</span></div>
          <div class="bar thick"><i style="width:${acc ?? 0}%"></i></div>
          <p class="muted small big-sub">last ${accs.length || 0} games${blunders != null ? ` · ${blunders.toFixed(1)} blunders a game` : ''}</p>
          ${themes.length ? `<p class="section-label">Most common mistakes</p>
            <div class="rows">${themes.slice(0, 3).map(t => themeRow(t, most)).join('')}</div>`
            : `<p class="muted small">${tip(h, blunders)}</p>`}
        </div>
      </div>
      <div class="today-col">
        <div class="card section">
          <div class="section-head"><h2>Recent games</h2>${games.length > shown.length ? `<button class="see-all link" id="all-games">See all ${ic('chev', true)}</button>` : ''}</div>
          ${shown.length ? `<div class="rows">${shown.map(gameRow).join('')}</div>` : '<p class="muted">No games yet.</p>'}
        </div>
        ${x ? weekCard(x) : ''}
      </div>
    </div>
  </div>`;
  // "See all": every game, and every kind of mistake, in a searchable list.
  const $ = id => el.querySelector('#' + id);
  if ($('all-games')) $('all-games').onclick = () => listModal({ title: 'Recent games', icon: 'pawn', sub: `${games.length} games`,
    placeholder: 'Search games', items: games.map(g => ({ html: gameRow(g), text: `${g.white} ${g.black} ${g.source} ${when(g.played_at)} ${g.result}` })),
    footer: { href: '#play', label: 'Play a game' } });
  if ($('all-mistakes')) $('all-mistakes').onclick = () => listModal({ title: 'Your mistakes', icon: 'target', sub: `${themes.length} kinds, most common first`,
    placeholder: 'Search mistakes', items: themes.map(t => ({ html: themeRow(t, most), text: `${t.name} ${t.tip}` })),
    footer: { href: '#puzzles', label: 'Your path' } });
}

/** A game as a row: who you played, when, how many mistakes, and a Won/Lost/Draw pill. */
function gameRow(g) {
  const raw = g.user_color === 'white' ? g.black : g.white;
  const lvl = /^Computer \(Level (\d+)/.exec(raw || '');   // "Computer (Level 4 (~1000))" → "Coach · level 4"
  const opp = lvl ? `Coach · level ${lvl[1]}` : `vs ${raw}`;
  const won = (g.result === '1-0' && g.user_color === 'white') || (g.result === '0-1' && g.user_color === 'black');
  const res = g.result === '1/2-1/2' ? 'Draw' : won ? 'Won' : g.result ? 'Lost' : '';
  const errs = (g.blunders || 0) + (g.mistakes || 0);
  const sub = `${g.source === 'chesscom' ? 'Chess.com · ' : ''}${when(g.played_at)} · ${!g.analysed ? 'checking…' : errs ? `${errs} mistake${errs > 1 ? 's' : ''}` : 'clean'}`;
  return rowCard({ icon: g.source === 'chesscom' ? 'download' : 'pawn', title: opp, sub, right: `<span class="pill ${res.toLowerCase()}">${esc(res)}</span>` });
}

/** A mistake kind as a row: how many puzzles, a bar against the most common one, and › to practise them. */
function themeRow(t, most) {
  return rowCard({ href: `#puzzles/theme/${t.key}`, icon: 'target', title: t.name, sub: `${t.count} puzzle${t.count > 1 ? 's' : ''} to practise`,
    right: `<b>${t.count}</b>`, bar: Math.max(6, Math.round(100 * t.count / most)), tip: t.tip });
}

/** A row in a section: an icon in a circle, a title and a line under it, something on the right, and › when it opens something. */
export function rowCard({ href = '', icon, title, sub = '', right = '', bar = null, tip = '', cls = '' }) {
  const tag = href ? 'a' : 'div';
  return `<${tag} class="row-card ${cls}" ${href ? `href="${href}"` : ''} ${tip ? `title="${esc(tip)}"` : ''}>
    <span class="row-icon">${ic(icon)}</span>
    <span class="row-text"><b>${esc(title)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}${bar != null ? `<span class="bar"><i style="width:${bar}%"></i></span>` : ''}</span>
    <span class="row-right">${right}</span>
    ${href ? `<span class="row-go">${ic('chev')}</span>` : ''}
  </${tag}>`;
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
 * Today's plan, at the top like a "needs your attention" card: the goal ring,
 * the goal and streak in a line, then a row per step (puzzles, openings, a game).
 * A step ticks off once done today; the next one is highlighted.
 * (How XP is earned: the heading's tooltip.)
 */
function planCard(x, plan, badges, hello) {
  if (!x) return '';
  const pct = Math.min(100, Math.round(100 * x.today / x.goal));
  const next = plan.findIndex(i => !i.done);
  const status = x.done_today ? 'Goal done' : `${x.today} of ${x.goal} XP`;
  return `<div class="card attention">
    <div class="attention-head">
      <div class="daily-ring ${x.done_today ? 'done' : ''}"><svg viewBox="0 0 36 36"><circle class="track" cx="18" cy="18" r="15"/><circle class="fill" cx="18" cy="18" r="15" pathLength="100" stroke-dasharray="${pct} 100"/></svg>
        <span>${x.done_today ? ic('flame') : pct + '<small>%</small>'}</span></div>
      <div class="grow">
        <h2 title="Earn XP by solving puzzles (10 each), drilling openings (10), playing the coach (20) and fixing your own mistakes (5). Every 7 days in a row earns a streak freeze.">${next < 0 ? 'All done for today' : `${hello}. Here’s your plan`}</h2>
        <p>${status} · ${x.streak ? `${x.streak}-day streak` : 'start a streak today'}${x.freezes ? ` · ${x.freezes} freeze${x.freezes > 1 ? 's' : ''}` : ''}</p>
      </div>
      ${badges ? `<a class="see-all" href="#home/badges">${badges.got} of ${badges.all} badges ${ic('chev', true)}</a>` : ''}
    </div>
    <div class="rows">${plan.map((i, k) => rowCard({ href: i.href, icon: i.done ? 'check' : i.icon, title: i.title, sub: i.sub,
      cls: i.done ? 'done' : k === next ? 'next' : '',
      right: i.done ? '<span class="pill won">Done</span>' : k === next ? `<span class="go-label">${esc(i.go)}</span>` : '' })).join('')}
      ${next < 0 ? rowCard({ href: '#puzzles/daily', icon: 'target', title: 'Practise more', sub: 'a few extra puzzles from your mistakes' }) : ''}
    </div>
  </div>`;
}

/** This week's XP: a small bar per day, the daily goal as a dashed line. */
function weekCard(x) {
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const maxDay = Math.max(x.goal, ...x.week.map(d => d.xp));
  const total = x.week.reduce((a, d) => a + d.xp, 0);
  return `<div class="card section week-card">
    <div class="section-head"><h2>This week</h2><span class="muted small">${total} XP · goal ${x.goal} a day</span></div>
    <div class="week-bars">${x.week.map(d => `<div class="wb ${d.xp >= x.goal ? 'met' : ''}" title="${d.date}: ${d.xp} XP">
      <i style="height:${Math.round(100 * d.xp / maxDay)}%"></i><span>${days[new Date(d.date + 'T12:00').getDay()][0]}</span></div>`).join('')}
      <div class="wb-goal" style="bottom:calc(16px + (100% - 16px) * ${(x.goal / maxDay).toFixed(3)})"></div></div>
  </div>`;
}

/**
 * Each badge wears its own shape (shapemorph's Material 3 Expressive set),
 * picked from its id so it is the same everywhere. Pixel shapes are left out:
 * they are straight-edged and don't morph.
 */
const BADGE_SHAPES = IDENTITY.filter(n => !n.startsWith('pixel'));
const badgeShape = id => shapeForKey(id, 0, BADGE_SHAPES);
/** What an earned badge turns into under the pointer: soft shapes turn cut, cut ones soft. */
const hoverShape = name => (['lobed', 'harmonic'].includes(shapes[name].kind) ? shapes.gem : shapes.flower);
// Drawn in a 100-unit box with room round it for the outline.
const shapeSVG = name => `<svg class="badge-shape" viewBox="-4 -4 108 108" aria-hidden="true"><path d="${pathFor(shapes[name], 100)}"/></svg>`;

// Earned badges morph to their hover shape and back (one listener for every page).
for (const [type, over] of [['pointerover', true], ['pointerout', false]]) {
  document.addEventListener(type, e => {
    const icon = e.target.closest?.('.badge.got .badge-icon[data-shape]');
    if (!icon || icon.contains(e.relatedTarget)) return;
    const name = icon.dataset.shape;
    morph(icon.querySelector('.badge-shape path'), over ? hoverShape(name) : shapes[name], { size: 100 });
  });
}

/** A badge: its icon on its shape, the name, and what it's for (or how far along you are). */
function badgeTile(b, withDesc = true) {
  const got = !!b.earned;
  const pct = b.have != null ? Math.round(100 * b.have / b.target) : 0;
  const sub = got ? `Earned ${esc(when(b.earned).toLowerCase() === 'today' ? 'today' : when(b.earned))}`
    : b.target > 1 && b.have ? `${b.have} of ${b.target}` : '';
  return `<div class="badge ${got ? 'got' : 'locked'}" title="${esc(b.desc)}">
    <span class="badge-icon" data-shape="${badgeShape(b.id)}">${shapeSVG(badgeShape(b.id))}${ic(b.icon)}</span>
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

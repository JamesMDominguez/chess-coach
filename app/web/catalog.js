// All puzzles: every puzzle made from your mistakes, as small boards you can
// filter and sort. Click one to solve it now (it doesn't change when it's due);
// removed ("Not useful") puzzles can be brought back.
import { Chess } from './chess.js';
import { miniBoard } from './board.js';
import { api, esc, when, inTime, toast, topbar, titlePill, refreshBadge } from './app.js';
import { CONCEPTS, conceptKey } from './coach.js';
import { ic } from './icons.js';

const STATUS = { due: 'Due', new: 'New', learning: 'Learning', mastered: 'Mastered', removed: 'Removed' };
const SOURCES = { coach: 'Coach games', chesscom: 'Chess.com', lichess: 'Lichess puzzles', strategy: 'Strategy positions' };
const PAGE = 60;
let el, all = [], f = { concept: 'all', status: 'all', source: 'all', sort: 'newest' }, shown = PAGE;

function statusOf(p, now) {
  if (p.hidden) return 'removed';
  if (p.due <= now) return 'due';
  if (p.box >= 4) return 'mastered';
  if (!p.attempts) return 'new';
  return 'learning';
}

export async function show(root, concept = null) {
  el = root;
  f = { concept: concept && CONCEPTS[concept] ? concept : 'all', status: 'all', source: 'all', sort: 'newest' };
  shown = PAGE;
  const now = Date.now() / 1000;
  all = (await api('mistakes?hidden=1')).mistakes;
  for (const p of all) {
    p._concept = { key: conceptKey(p), ...CONCEPTS[conceptKey(p)] };
    p._status = statusOf(p, now);
  }
  el.innerHTML = `<div class="page">
    <div class="catalog-filters" id="filters"></div>
    <div class="catalog" id="grid"></div>
    <div class="row" style="justify-content:center;margin-top:16px" id="more"></div>
  </div>`;
  render();
}

function counts(key, value) {
  return all.filter(p => (key === 'concept' ? p._concept.key : key === 'status' ? p._status : p.source) === value).length;
}

function render() {
  const now = Date.now() / 1000;
  // Removed puzzles only show when asked for.
  let list = all.filter(p =>
    (f.concept === 'all' || p._concept.key === f.concept)
    && (f.status === 'all' ? p._status !== 'removed' : p._status === f.status)
    && (f.source === 'all' || p.source === f.source));
  const sorts = {
    newest: (a, b) => b.created - a.created,
    costly: (a, b) => (b.win_drop || 0) - (a.win_drop || 0),
    due: (a, b) => a.due - b.due,
  };
  list.sort(sorts[f.sort]);
  const visible = all.filter(p => p._status !== 'removed').length;
  topbar({ left: titlePill({ back: '#puzzles', icon: ic('puzzle'), title: 'All puzzles', sub: `${visible} puzzles` }) });

  const conceptKeys = Object.keys(CONCEPTS).filter(k => counts('concept', k));
  el.querySelector('#filters').innerHTML = `
    <div class="chips">
      <button class="chip" data-concept="all" aria-pressed="${f.concept === 'all'}">All <b>${visible}</b></button>
      ${conceptKeys.map(k => `<button class="chip" data-concept="${k}" aria-pressed="${f.concept === k}">${CONCEPTS[k].icon} ${esc(CONCEPTS[k].name)} <b>${counts('concept', k)}</b></button>`).join('')}
    </div>
    <div class="row">
      <select id="f-status" aria-label="Status">
        <option value="all">Any status</option>
        ${Object.entries(STATUS).map(([k, n]) => `<option value="${k}" ${f.status === k ? 'selected' : ''}>${n} (${counts('status', k)})</option>`).join('')}
      </select>
      <select id="f-source" aria-label="Where from">
        <option value="all">All games</option>
        ${Object.entries(SOURCES).filter(([k]) => counts('source', k)).map(([k, n]) => `<option value="${k}" ${f.source === k ? 'selected' : ''}>${n} (${counts('source', k)})</option>`).join('')}
      </select>
      <select id="f-sort" aria-label="Sort">
        <option value="newest" ${f.sort === 'newest' ? 'selected' : ''}>Newest first</option>
        <option value="costly" ${f.sort === 'costly' ? 'selected' : ''}>Costliest mistakes first</option>
        <option value="due" ${f.sort === 'due' ? 'selected' : ''}>Next due first</option>
      </select>
      <span class="muted small">${list.length} shown</span>
    </div>`;
  el.querySelectorAll('[data-concept]').forEach(b => b.onclick = () => { f.concept = b.dataset.concept; shown = PAGE; render(); });
  el.querySelector('#f-status').onchange = e => { f.status = e.target.value; shown = PAGE; render(); };
  el.querySelector('#f-source').onchange = e => { f.source = e.target.value; shown = PAGE; render(); };
  el.querySelector('#f-sort').onchange = e => { f.sort = e.target.value; render(); };

  const grid = el.querySelector('#grid');
  grid.innerHTML = list.length ? list.slice(0, shown).map(p => tile(p, now)).join('')
    : `<div class="empty">No puzzles match. ${f.status === 'removed' ? 'You haven’t removed any.' : ''}</div>`;
  grid.querySelectorAll('.ptile').forEach(t => t.onclick = e => {
    if (e.target.closest('.restore')) return;
    if (t.dataset.removed) return;
    location.hash = `#puzzles/one/${t.dataset.id}`;
  });
  grid.querySelectorAll('.restore').forEach(b => b.onclick = async () => {
    await api(`puzzles/${b.dataset.id}/hide`, { hidden: false });
    const p = all.find(x => x.id === +b.dataset.id);
    p.hidden = 0; p._status = statusOf(p, Date.now() / 1000);
    toast('Puzzle restored.');
    refreshBadge();
    render();
  });
  const more = el.querySelector('#more');
  more.innerHTML = list.length > shown ? `<button id="showmore">Show ${Math.min(PAGE, list.length - shown)} more</button>` : '';
  if (more.firstChild) more.firstChild.onclick = () => { shown += PAGE; render(); };
}

function tile(p, now) {
  const c = new Chess(p.fen), side = c.turn === 'w' ? 'White' : 'Black';
  const st = p._status;
  const next = st === 'removed' ? '' : st === 'due' ? 'Due now' : `Next ${inTime(p.due)}`;
  return `<article class="ptile ${st}" data-id="${p.id}" ${st === 'removed' ? 'data-removed="1"' : ''} title="${st === 'removed' ? '' : 'Solve this puzzle'}">
    ${miniBoard(c, c.turn)}
    <div class="ptile-body">
      <div class="row ptile-top"><span class="concept-chip">${p._concept.icon} ${esc(p._concept.name)}</span><span class="pstatus ${st}">${STATUS[st]}</span></div>
      <div class="small"><b>${side} to move</b> · you played <b>${esc(p.played_san || p.played_uci)}</b>${p.move_number ? ` (move ${p.move_number})` : ''}</div>
      <div class="muted small">${p.source === 'chesscom' ? 'Chess.com' : p.source === 'lichess' ? 'Lichess puzzle' : p.source === 'strategy' ? 'Strategy position' : 'Coach game'} · ${when(p.created)}${next ? ' · ' + next : ''}${p.attempts ? ` · ${p.solved}/${p.attempts} right` : ''}</div>
      ${st === 'removed' ? `<button class="tonal restore" data-id="${p.id}">${ic('undo')}Restore</button>` : ''}
    </div>
  </article>`;
}

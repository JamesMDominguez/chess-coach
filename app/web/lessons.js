// Lessons: the ideas behind your puzzles. Each concept has a short explanation,
// an example on a small board, your own puzzles of that kind and how well you
// know them, and a button to practise just those.
import { Chess, sqIndex } from './chess.js';
import { miniBoard } from './board.js';
import { api, esc, topbar, titlePill } from './app.js';
import { CONCEPTS, puzzleConcept, puzzleJudgment } from './coach.js';
import { ic } from './icons.js';

export async function show(el) {
  topbar({ left: titlePill({ icon: ic('coach'), title: 'Lessons' }) });
  const mk = (await api('mistakes')).mistakes;
  const now = Date.now() / 1000;
  const by = {};
  for (const p of mk) {
    const k = puzzleConcept(p.fen, p.played_uci, puzzleJudgment(p)).key;
    (by[k] = by[k] || []).push(p);
  }
  // Concepts with the most of your puzzles first: that's where your games go wrong.
  // ("Find a good plan" is the catch-all for no-tactic positions, so it always goes last.)
  const keys = Object.keys(CONCEPTS).sort((a, b) => (a === 'plan') - (b === 'plan') || (by[b] || []).length - (by[a] || []).length);
  el.innerHTML = `<div class="page">
    <div class="head"><div class="grow"><h1>Lessons</h1>
      <p>The ideas behind your puzzles. The ones you run into most are at the top — learn the idea, then practise it on positions from your own games.</p></div></div>
    <div class="lessons">${keys.map(k => card(k, by[k] || [], now)).join('')}</div>
  </div>`;
}

function card(key, mine, now) {
  const c = CONCEPTS[key];
  const ex = new Chess(c.example.fen);
  const arrow = { from: sqIndex(c.example.move.slice(0, 2)), to: sqIndex(c.example.move.slice(2, 4)) };
  const total = mine.length;
  const mastered = mine.filter(p => p.box >= 4).length;
  const tried = mine.filter(p => p.attempts > 0);
  const right = tried.reduce((a, p) => a + (p.solved || 0), 0), attempts = tried.reduce((a, p) => a + (p.attempts || 0), 0);
  const due = mine.filter(p => p.due <= now).length;
  const pct = total ? Math.round(100 * mastered / total) : 0;
  const level = !total ? 'No puzzles yet' : pct >= 70 ? 'Strong' : pct >= 30 ? 'Getting there' : attempts ? 'Learning' : 'New';
  return `<section class="card lesson">
    <div class="lesson-head">
      <span class="tb-tile lesson-icon">${c.icon}</span>
      <div class="grow"><h2>${esc(c.name)}</h2>
        <div class="muted small">${total ? `${total} puzzle${total > 1 ? 's' : ''} from your games${due ? ` · ${due} due` : ''}` : 'None from your games yet'}</div></div>
      <div class="mastery" title="${mastered} of ${total} mastered (right on spaced reviews 2+ weeks apart)">
        <span class="small"><b>${level}</b>${total ? ` · ${pct}%` : ''}</span>
        <div class="bar"><i style="width:${pct}%"></i></div>
      </div>
    </div>
    <div class="lesson-body">
      <figure>${miniBoard(ex, ex.turn, arrow)}<figcaption>${esc(c.example.caption)}</figcaption></figure>
      <div>
        <p class="lesson-text">${esc(c.lesson)}</p>
        ${attempts ? `<p class="muted small">You’ve solved ${right} of ${attempts} tries${mastered ? ` · ${mastered} mastered` : ''}.</p>` : ''}
        <div class="row" style="margin-top:12px">
          ${total ? `<a class="btn primary" href="#puzzles/concept/${key}">${ic('target')}Practise ${total > 1 ? `all ${total}` : 'it'}</a>
            <a class="btn" href="#puzzles/all/${key}">${ic('puzzle')}See them</a>` : `<a class="btn" href="#play">${ic('pawn')}Play a game</a>`}
        </div>
      </div>
    </div>
  </section>`;
}

// A step's lesson before its puzzles (strategy-lessons.js): what the idea is,
// three key points set up on the board one by one with arrows, and a rule to
// remember. The coach narrates it and the board follows; any point can be
// clicked to see it again; Start puzzles (or Enter) goes on. Shown the first
// time you open a step, and from the Lesson button in the puzzle top bar after.
import { Chess, sqIndex } from './chess.js';
import { Board } from './board.js';
import { esc, sqText, topbar, titlePill } from './app.js';
import { ic } from './icons.js';
import { narrate, prefetch, stop as stopSpeech } from './speech.js';

const ARROW = { '>': 'bad', '+': 'best', '-': 'hint' }, MARK = { '!': 'bad', '=': 'good', '*': 'hint' };
function visuals(show) {
  const arrows = [], marks = {};
  for (const t of (show || '').split(' ').filter(Boolean)) {
    const a = t.match(/^([a-h][1-8])([>+-])([a-h][1-8])$/), m = t.match(/^([!=*])([a-h][1-8])$/);
    if (a) arrows.push({ from: a[1], to: a[3], kind: ARROW[a[2]] });
    else if (m) marks[sqIndex(m[2])] = MARK[m[1]];
  }
  return { arrows, marks };
}

// Which lessons you've seen (in this browser): the first visit to a step shows its lesson.
const SEEN_KEY = 'cc-lessons-seen';
const seenList = () => { try { return JSON.parse(localStorage.getItem(SEEN_KEY) || '[]'); } catch (e) { return []; } };
export const seenLesson = key => seenList().includes(key);
function markSeen(key) {
  try { localStorage.setItem(SEEN_KEY, JSON.stringify([...new Set([...seenList(), key])])); } catch (e) { /* not kept: it shows again next time */ }
}

/**
 * Show a lesson in `body` (it takes the whole area). Resolves when you choose to
 * start the puzzles, or when the page is left.
 * opts: {key, name, icon (HTML), lesson (from LESSONS), back (the top bar's back link)}
 */
export function runLesson(body, { key, name, icon, lesson, back }) {
  return new Promise(resolve => {
    body.innerHTML = `<div class="arena"><div><div id="lesson-board"></div></div><div class="panel" id="lesson-side"></div></div>`;
    const board = new Board(body.querySelector('#lesson-board'), { onMove: () => false, orientation: 'w' });
    const st = { at: -1, done: false };
    let run = 0, ended = false;
    const live = r => r === run && !ended && body.isConnected;
    topbar({ left: titlePill({ back, icon, title: esc(name), sub: 'lesson' }) });

    const finish = () => {
      if (ended) return;
      ended = true;
      run++;
      stopSpeech();
      window.removeEventListener('keydown', keys);
      markSeen(key);
      resolve();
    };
    const keys = e => {
      if (!body.isConnected) { finish(); return; }
      if (e.key === 'Enter') { e.preventDefault(); finish(); }
    };
    window.addEventListener('keydown', keys);

    function render() {
      const at = st.at, pt = at >= 0 && at < 3 ? lesson.points[at] : null;
      board.set(new Chess(pt ? pt.fen : (lesson.points[0].fen)), { lastMove: null, movable: null });
      const v = visuals(pt ? pt.show : '');
      board.arrows(v.arrows);
      board.setMarks(v.marks);
      const row = (k, title, sub, rowIcon) => `<button class="row-card intro-row ${k === at ? 'next' : k < at || st.done ? 'done' : ''}" data-k="${k}">
          <span class="row-icon">${rowIcon}</span>
          <span class="row-text"><b>${esc(title)}</b><span>${sqText(sub)}</span></span>
        </button>`;
      const side = body.querySelector('#lesson-side');
      side.innerHTML = `<div class="card learn-card intro-card">
          <p class="learn-move">Lesson · ${esc(name)}</p>
          <p class="intro-what">${sqText(lesson.what)}</p>
          <h3 class="intro-h">Three things to know</h3>
          <div class="rows intro-ideas">
            ${lesson.points.map((p, k) => row(k, p.title, p.text, `<b>${k + 1}</b>`)).join('')}
            ${row(3, 'Remember', lesson.rule, ic('hint'))}
          </div>
          <div class="row intro-go-row">
            <button class="primary" id="lesson-go">${ic('play')}Start puzzles<kbd>Enter</kbd></button>
            ${st.done ? `<button class="ghost" id="lesson-again">${ic('repeat')}Hear it again</button>` : ''}
          </div>
        </div>`;
      side.querySelectorAll('.intro-row').forEach(b => b.onclick = () => {
        run++;
        stopSpeech();
        st.at = +b.dataset.k;
        render();
        narrate(st.at === 3 ? `Remember: ${lesson.rule}` : lesson.points[st.at].say);
      });
      side.querySelector('.intro-row.next')?.scrollIntoView({ block: 'nearest' });
      side.querySelector('#lesson-go').onclick = finish;
      const again = side.querySelector('#lesson-again');
      if (again) again.onclick = () => { stopSpeech(); st.done = false; tour(); };
      if (at < 2) prefetch(lesson.points[at + 1].say);   // the next point's line, ready in time
    }

    // The narrated tour: the overview, each point on the board, then the rule.
    async function tour() {
      const r = ++run;
      const steps = [[-1, lesson.say], ...lesson.points.map((p, k) => [k, p.say]), [3, `Remember: ${lesson.rule}`]];
      for (const [k, words] of steps) {
        if (!live(r)) return;
        st.at = k;
        render();
        await narrate(words);
      }
      if (live(r)) { st.done = true; render(); }
    }

    render();
    tour();
  });
}

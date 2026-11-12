// The chessboard on screen: pieces, click or drag to move, highlights, arrows.
import { sqName, sqIndex, colorOfPiece } from './chess.js';
import { play as playSound } from './sounds.js';

// The pieces: simple drawings in a 100×100 box. `d` paths are filled with the
// piece colour; `x` paths are details drawn in the opposite colour.
const BASE = 'M25 78h50a4 4 0 0 1 4 4v4a4 4 0 0 1-4 4H25a4 4 0 0 1-4-4v-4a4 4 0 0 1 4-4z';
const BAND = 'M31 64h38l-2 10H33z';
const SHAPES = {
  p: { d: [BASE, 'M50 17a12 12 0 1 1 0 24a12 12 0 1 1 0-24z', 'M38 45h24l-3 6c6 6 10 15 11 27H30c1-12 5-21 11-27z'] },
  r: { d: [BASE, 'M33 78l3-32h28l3 32z', 'M27 20h10v7h6v-7h14v7h6v-7h10v16l-7 8H34l-7-8z'], x: ['M36 46h28'] },
  b: { d: [BASE, 'M36 78c0-13 5-20 10-24h8c5 4 10 11 10 24z', 'M50 9a5 5 0 1 1 0 10a5 5 0 1 1 0-10z',
           'M50 18c10 7 16 16 16 24 0 7-6 12-16 12s-16-5-16-12c0-8 6-17 16-24z'], x: ['M55 29l-9 11', 'M38 54h24'] },
  q: { d: [BASE, BAND, 'M31 64L24 36l12 14 2-24 8 20 4-24 4 24 8-20 2 24 12-14-7 28z',
           ...[[24, 34], [38, 25], [50, 21], [62, 25], [76, 34]].map(([x, y]) => `M${x} ${y - 4}a4 4 0 1 1 0 8a4 4 0 1 1 0-8z`)] },
  k: { d: [BASE, BAND, 'M31 64c-7-13-5-24 5-26 6-1 10 2 14 9 4-7 8-10 14-9 10 2 12 13 5 26z',
           'M47 10h6v7h7v6h-7v14h-6V23h-7v-6h7z'], x: ['M50 47v17'] },
  n: { d: [BASE, 'M71 78H33c0-12 6-19 15-26-6 1-11 3-16 7-5 3-11 0-10-6 2-8 12-18 19-25l-2-10 8 6c3-2 6-3 9-3 13 2 21 17 19 35-1 9-3 16-4 22z'],
       x: ['M45 33a2.5 2.5 0 1 0 0.1 0', 'M58 26c6 6 9 16 8 30'] },
};

export function pieceHTML(p) {
  const t = p.toLowerCase(), white = p !== t, sh = SHAPES[t];
  return `<span class="pc ${white ? 'w' : 'b'}" data-t="${t}"><svg viewBox="0 0 100 100">${sh.d.map(d => `<path d="${d}"/>`).join('')}${(sh.x || []).map(d => `<path class="x" d="${d}"/>`).join('')}</svg></span>`;
}

/**
 * A move arrow as SVG, in board units (a square is 100). It's drawn smooth: a
 * round-capped shaft and a head with softly rounded corners, each painted twice
 * (a slightly wider darker edge, then the colour), inside one group so the
 * overlap doesn't show through. A knight's move bends once, along its longer
 * side first, with a rounded turn.
 */
export function arrowSVG(kind, [x1, y1], [x2, y2], { w = 13, headLen = 38, headW = 26, round = 7, edge = 2.4, from = 22, short = 8, piece = null, rim = 3.6 } = {}) {
  const dx = x2 - x1, dy = y2 - y1, f = n => n.toFixed(1);
  const knight = (Math.abs(dx) === 100 && Math.abs(dy) === 200) || (Math.abs(dx) === 200 && Math.abs(dy) === 100);
  const corner = knight ? (Math.abs(dy) > Math.abs(dx) ? [x1, y2] : [x2, y1]) : null;
  const unit = (p, q) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [(q[0] - p[0]) / l, (q[1] - p[1]) / l, l]; };
  const [ax, ay, firstLen] = unit([x1, y1], corner || [x2, y2]);
  const [ux, uy, lastLen] = corner ? unit(corner, [x2, y2]) : [ax, ay, firstLen];
  const nx = -uy, ny = ux;
  // The head: a triangle pulled in by half the rounding, so its rounded outline keeps the full size.
  const hl = Math.min(headLen, lastLen * 0.45), hw = Math.min(headW, hl * 0.7);
  const tipOut = [x2 - ux * short, y2 - uy * short];
  const inset = (round / 2) * Math.hypot(hl, hw) / hw;   // how far a rounded corner sits back from a sharp one
  const tip = [tipOut[0] - ux * inset, tipOut[1] - uy * inset];
  const neck = [tipOut[0] - ux * hl, tipOut[1] - uy * hl];
  const b1 = [neck[0] + ux * round / 2 + nx * (hw - round / 2), neck[1] + uy * round / 2 + ny * (hw - round / 2)];
  const b2 = [neck[0] + ux * round / 2 - nx * (hw - round / 2), neck[1] + uy * round / 2 - ny * (hw - round / 2)];
  const head = `M${f(tip[0])} ${f(tip[1])}L${f(b1[0])} ${f(b1[1])}L${f(b2[0])} ${f(b2[1])}Z`;
  // The shaft: from just off the piece's centre into the head, so there's no gap.
  const lead = Math.min(from, firstLen * 0.2);
  const start = [x1 + ax * lead, y1 + ay * lead], end = [neck[0] + ux * (round + 2), neck[1] + uy * (round + 2)];
  let shaft = `M${f(start[0])} ${f(start[1])}`;
  if (corner) {
    const r = 30;
    shaft += `L${f(corner[0] - ax * r)} ${f(corner[1] - ay * r)}Q${f(corner[0])} ${f(corner[1])} ${f(corner[0] + ux * r)} ${f(corner[1] + uy * r)}`;
  }
  shaft += `L${f(end[0])} ${f(end[1])}`;
  // Optionally the piece the arrow starts from, traced a little larger in the
  // arrow's colour; drawn under the piece, it shows as an outline round it.
  // (A piece's drawing is 92% of the square, centred; its own stroke is 3.2.)
  const traced = piece ? SHAPES[piece.toLowerCase()].d : [];
  const outline = (cls, extra) => traced.length ? `<g transform="translate(${f(x1 - 46)} ${f(y1 - 46)}) scale(.92)">${traced.map(d =>
    `<path class="${cls} ar-head" d="${d}" stroke-width="${f(3.2 + (2 * rim + extra) / .92)}"/>`).join('')}</g>` : '';
  const layer = (cls, extra) => `${outline(cls, extra)}<path class="${cls}" d="${shaft}" stroke-width="${f(w + extra)}"/><path class="${cls} ar-head" d="${head}" stroke-width="${f(round + extra)}"/>`;
  return `<g class="ar ar-${kind}">${layer('ar-edge', edge)}${layer('ar-body', 0)}</g>`;
}

export class Board {
  /**
   * opts.onMove({from, to, promotion}) → true if the move was accepted.
   * opts.movable: 'w' | 'b' | null (who may move pieces right now).
   */
  constructor(el, opts = {}) {
    this.el = el;
    this.opts = opts;
    this.orientation = opts.orientation || 'w';
    this.chess = null;
    this.selected = -1;
    this.lastMove = null;
    this.marks = {};      // square → class name (e.g. 'good', 'bad', 'hint')
    this.arrowList = [];
    this.movable = null;
    Board.active = this;   // the board that squares named in explanations point at (app.js)
    el.classList.add('board');
    el.innerHTML = `<div class="squares"></div><svg class="arrows under" viewBox="0 0 800 800"></svg><svg class="arrows" viewBox="0 0 800 800"></svg><div class="promo" hidden></div>`;
    this.sq = el.querySelector('.squares');
    // Arrows are drawn twice and split at the edge of the starting square: that
    // part sits under the pieces (the arrow comes out from under the piece that
    // moves), the rest lies over them.
    this.svgUnder = el.querySelector('.arrows.under');
    this.svg = el.querySelector('.arrows:not(.under)');
    this.uid = Board.count = (Board.count || 0) + 1;
    this.promo = el.querySelector('.promo');
    this.sq.addEventListener('pointerdown', e => this.down(e));
  }

  set(chess, { lastMove = this.lastMove, movable = this.movable } = {}) {
    const prev = this.shown;          // the position on screen before this one
    this.chess = chess;
    this.lastMove = lastMove;
    this.movable = movable;
    this.selected = -1;
    this.render();
    // Remember what's on screen only here (redraws for marks or arrows don't count),
    // so the next position can be compared with it.
    this.shown = chess.board.slice();
    // A new move was just made on this board: slide the piece and play its sound.
    const m = lastMove, now = chess.board;
    if (!prev || !m || m.from === undefined) return;
    const piece = now[m.to], before = prev[m.from];
    const fresh = piece && before && !now[m.from] && prev[m.to] !== piece && colorOfPiece(before) === colorOfPiece(piece);
    if (!fresh) return;
    const captured = !!prev[m.to] || prev.filter(Boolean).length > now.filter(Boolean).length;
    const castle = before.toLowerCase() === 'k' && Math.abs((m.to % 8) - (m.from % 8)) === 2;
    playSound(chess.inCheck() ? 'check' : captured ? 'capture' : castle ? 'castle' : 'move');
    if (Date.now() - (this.droppedAt || 0) < 300) return;   // you dragged it there yourself
    this.slide(m.from, m.to);
    if (castle) {
      const kingside = m.to % 8 === 6;
      this.slide(kingside ? m.to + 1 : m.to - 2, kingside ? m.to - 1 : m.to + 1);
    }
  }

  /** Animate the piece now on `to` from the square `from`. */
  slide(from, to) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const el = this.sq.querySelector(`[data-s="${to}"] .pc`);
    if (!el) return;
    const size = this.sq.clientWidth / 8;
    const [x1, y1] = this.center(from), [x2, y2] = this.center(to);
    el.style.transition = 'none';
    el.style.transform = `translate(${(x1 - x2) / 100 * size}px, ${(y1 - y2) / 100 * size}px)`;
    el.style.zIndex = '4';
    el.getBoundingClientRect();       // apply the start position before animating
    el.style.transition = 'transform 170ms cubic-bezier(.2, 0, 0, 1)';
    el.style.transform = '';
    el.addEventListener('transitionend', () => { el.style.zIndex = ''; el.style.transition = ''; }, { once: true });
  }

  setOrientation(o) { this.orientation = o; this.render(); }
  flip() { this.setOrientation(this.orientation === 'w' ? 'b' : 'w'); }
  setMarks(m) { this.marks = m || {}; this.render(); }
  arrows(list) { this.arrowList = list || []; this.drawArrows(); }

  /** Screen order of squares for the current orientation. */
  order() {
    const all = [...Array(64).keys()];
    return this.orientation === 'w' ? all : all.reverse();
  }

  render() {
    if (!this.chess) return;
    const c = this.chess, dests = this.selected >= 0 ? new Set(c.moves(this.selected).map(m => m.to)) : new Set();
    const check = c.inCheck() ? c.kingSquare(c.turn) : -1;
    let html = '';
    this.order().forEach((s, i) => {
      const f = s % 8, r = Math.floor(s / 8);
      const cls = ['sq', (f + r) % 2 ? 'dark' : 'light'];
      if (this.lastMove && (s === this.lastMove.from || s === this.lastMove.to)) cls.push('last');
      if (s === this.selected) cls.push('sel');
      if (s === check) cls.push('check');
      if (this.marks[s]) cls.push('mark-' + this.marks[s]);
      if (dests.has(s)) cls.push(c.board[s] ? 'cap' : 'dot');
      const p = c.board[s];
      let coords = '';
      if (i % 8 === 0) coords += `<em class="rank">${sqName(s)[1]}</em>`;
      if (i >= 56) coords += `<em class="file">${sqName(s)[0]}</em>`;
      html += `<div class="${cls.join(' ')}" data-s="${s}">${coords}${p ? pieceHTML(p) : ''}</div>`;
    });
    this.sq.innerHTML = html;
    this.drawArrows();
  }

  center(s) {
    const i = this.order().indexOf(s);
    return [(i % 8) * 100 + 50, Math.floor(i / 8) * 100 + 50];
  }

  drawArrows() {
    let under = '', over = '', fresh = 0;
    // When each arrow first appeared: a redraw (marks, a move) carries on its animation instead of cutting it.
    const born = this.arrowBorn || new Map(), now = new Map(), t = performance.now();
    this.arrowList.forEach((a, n) => {
      const from = typeof a.from === 'string' ? sqIndex(a.from) : a.from, to = typeof a.to === 'string' ? sqIndex(a.to) : a.to;
      const [cx, cy] = this.center(from), [tx, ty] = this.center(to), id = `ac${this.uid}-${n}`;
      const kind = a.kind || 'hint', piece = this.chess && this.chess.board[from];
      const art = arrowSVG(kind, this.center(from), this.center(to), { from: 6 });
      const box = `M${cx - 50} ${cy - 50}h100v100h-100z`;
      // A new arrow draws itself out from its piece (stretching along its own line,
      // so it keeps its width); several new ones come out one after another.
      const key = `${from}-${to}-${kind}`;
      const at = born.has(key) ? born.get(key) : t + fresh++ * 110;   // a new one starts a little after the one before
      now.set(key, at);
      const delay = Math.round(at - t);                                  // negative once it's under way
      const grow = delay > -600 ? ` class="ar-grow" style="--a:${Math.atan2(ty - cy, tx - cx).toFixed(3)}rad;--x:${cx}px;--y:${cy}px;animation-delay:${delay}ms"` : '';
      under += `<clipPath id="${id}u"><path d="${box}"/></clipPath><g clip-path="url(#${id}u)"><g${grow ? ` class="ar-fade" style="animation-delay:${delay}ms"` : ''}>${arrowSVG(kind, this.center(from), this.center(to), { from: 6, piece })}</g></g>`;
      over += `<clipPath id="${id}o"><path clip-rule="evenodd" d="M-50 -50H850V850H-50z${box}"/></clipPath><g clip-path="url(#${id}o)"><g${grow}>${art}</g></g>`;
    });
    this.arrowBorn = now;
    this.svgUnder.innerHTML = under;
    this.svg.innerHTML = over;
  }

  squareAt(x, y) {
    const r = this.sq.getBoundingClientRect();
    if (x < r.left || y < r.top || x >= r.right || y >= r.bottom) return -1;
    const col = Math.floor((x - r.left) / (r.width / 8)), row = Math.floor((y - r.top) / (r.height / 8));
    return this.order()[row * 8 + col];
  }

  canMove(s) {
    const p = this.chess && this.chess.board[s];
    return p && this.movable && colorOfPiece(p) === this.movable && this.chess.turn === this.movable;
  }

  down(e) {
    if (e.button !== 0 || !this.promo.hidden) return;
    const s = this.squareAt(e.clientX, e.clientY);
    if (s < 0) return;
    // A second click on a highlighted square completes the move.
    if (this.selected >= 0 && s !== this.selected && !this.canMove(s)) {
      this.tryMove(this.selected, s);
      return;
    }
    if (!this.canMove(s)) { this.selected = -1; this.render(); return; }
    e.preventDefault();
    const wasSelected = this.selected === s;
    this.selected = s;
    this.render();
    // Drag: a floating copy of the piece follows the pointer.
    const cell = this.sq.querySelector(`[data-s="${s}"]`), piece = cell.querySelector('.pc');
    const size = cell.getBoundingClientRect().width;
    const ghost = piece.cloneNode(true);
    ghost.classList.add('ghost');
    ghost.style.width = ghost.style.height = size + 'px';
    ghost.style.fontSize = getComputedStyle(piece).fontSize;
    let moved = false;
    const place = ev => { ghost.style.left = ev.clientX - size / 2 + 'px'; ghost.style.top = ev.clientY - size / 2 + 'px'; };
    const move = ev => {
      if (!moved && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 4) return;
      if (!moved) { moved = true; document.body.appendChild(ghost); piece.style.opacity = '0.25'; }
      place(ev);
    };
    const up = ev => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      if (moved) {
        ghost.remove();
        piece.style.opacity = '';
        const to = this.squareAt(ev.clientX, ev.clientY);
        if (to >= 0 && to !== s) { this.droppedAt = Date.now(); this.tryMove(s, to); }
        else if (to === s) this.render();
        else { this.selected = -1; this.render(); }
      } else if (wasSelected) { this.selected = -1; this.render(); }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  async tryMove(from, to) {
    const legal = this.chess.moves(from).filter(m => m.to === to);
    this.selected = -1;
    if (!legal.length) { this.render(); return; }
    let promotion;
    if (legal[0].promotion) {
      promotion = await this.askPromotion(to, colorOfPiece(legal[0].piece));
      if (!promotion) { this.render(); return; }
    }
    const ok = this.opts.onMove && this.opts.onMove({ from: sqName(from), to: sqName(to), promotion });
    if (!ok) this.render();
  }

  askPromotion(to, color) {
    return new Promise(resolve => {
      const [x, y] = this.center(to);
      this.promo.innerHTML = ['q', 'r', 'b', 'n'].map(t =>
        `<button data-t="${t}">${pieceHTML(color === 'w' ? t.toUpperCase() : t)}</button>`).join('');
      this.promo.style.left = (x - 50) / 8 + '%';
      this.promo.style.top = (y < 400 ? (y - 50) / 8 : (y + 50) / 8 - 50) + '%';
      this.promo.hidden = false;
      const done = t => { this.promo.hidden = true; this.promo.onclick = null; resolve(t); };
      this.promo.onclick = e => { const b = e.target.closest('button'); done(b ? b.dataset.t : null); };
      setTimeout(() => {
        const away = e => { if (!this.promo.contains(e.target)) { window.removeEventListener('pointerdown', away, true); done(null); } };
        window.addEventListener('pointerdown', away, true);
      });
    });
  }

  /** Light up a square while its name is hovered in an explanation (no redraw). */
  peek(name, on) {
    const s = sqIndex(name), cell = this.sq.querySelector(`[data-s="${s}"]`);
    if (cell) cell.classList.toggle('peek', on);
  }

  /** Brief flash on squares (e.g. a wrong move). */
  flash(squares, kind = 'bad', ms = 700) {
    const m = { ...this.marks };
    for (const s of squares) m[typeof s === 'string' ? sqIndex(s) : s] = kind;
    const keep = this.marks;
    this.marks = m; this.render();
    setTimeout(() => { this.marks = keep; this.render(); }, ms);
  }
}

/** A small still picture of a position (no clicks), e.g. an opening's final position. */
export function miniBoard(chess, orientation = 'w', arrow = null) {
  const order = [...Array(64).keys()];
  if (orientation === 'b') order.reverse();
  // An optional arrow for a move (e.g. a lesson's example), from and to as square numbers.
  let svg = '';
  if (arrow) {
    const c = s => { const i = order.indexOf(s); return [(i % 8) * 100 + 50, Math.floor(i / 8) * 100 + 50]; };
    svg = `<svg class="mini-arrow" viewBox="0 0 800 800">${arrowSVG('best', c(arrow.from), c(arrow.to), { w: 16, headLen: 42, headW: 30 })}</svg>`;
  }
  return `<div class="mini" aria-hidden="true">${order.map(s => {
    const p = chess.board[s], dark = (s % 8 + Math.floor(s / 8)) % 2;
    const hl = arrow && (s === arrow.from || s === arrow.to) ? ' hl' : '';
    return `<i class="${dark ? 'dark' : 'light'}${hl}">${p ? pieceHTML(p) : ''}</i>`;
  }).join('')}${svg}</div>`;
}

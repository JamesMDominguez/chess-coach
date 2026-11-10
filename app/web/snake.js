// The snake road shared by Learn's pages (Puzzles' skill path, Openings'
// repertoire): rows that run alternately left and right, joined by U-turns,
// like a game's level map. Each row starts with a hex medallion and then has
// its coins. Positions are worked out here; the pages say what goes where.
import { esc } from './app.js';

const HEX = '50,8 88,30 88,74 50,96 12,74 12,30';
export const STAR = 'M0-1L.29-.4.95-.31.48.15.59.81 0 .5-.59.81-.48.15-.95-.31-.29-.4Z';

/** A medallion: a rounded hexagon with a rim, a darker edge below for depth, and the icon. */
export function medal(kind, icon, badge = '') {
  return `<span class="medal m-${kind}"><svg viewBox="0 0 100 108" aria-hidden="true">
      <polygon class="m-depth" points="${HEX}" transform="translate(0 7)"/>
      <polygon class="m-rim" points="${HEX}"/>
      <polygon class="m-face" points="${HEX}" transform="translate(50 52) scale(.78) translate(-50 -52)"/>
      <polygon class="m-shine" points="${HEX}" transform="translate(50 52) scale(.66) translate(-50 -52)"/>
    </svg><span class="medal-icon">${icon}</span>${badge}</span>`;
}

const RH = 128, TOPY = 70, EDGE = 64;

/**
 * rows: [{head, coins: [...]}]; a head or coin is {href, why?, title, cls?, html}
 * (html: its medal and labels). `why` makes a click say why instead of opening.
 * reward: the same shape, placed after the last row. done(i): whether the road
 * from point i to point i+1 is amber (points count heads, coins, then the reward).
 */
export function snakeHTML({ width, rows, reward, done = () => false }) {
  const W = Math.min(width || 760, 900);
  const most = Math.max(...rows.map(r => r.coins.length));
  const step = (W - 2 * EDGE - 70) / most;
  const pts = [], els = [];
  rows.forEach((row, r) => {
    const y = TOPY + r * RH;
    [row.head, ...row.coins].forEach((it, k) => {
      const x = EDGE + 35 + k * step;
      pts.push([Math.round(r % 2 ? W - x : x), y]);
      els.push([it, k ? 'coin' : 'snake-idea']);
    });
  });
  if (reward) {
    pts.push([Math.round(rows.length % 2 ? W - EDGE - 35 : EDGE + 35), TOPY + rows.length * RH]);
    els.push([reward, 'snake-idea reward']);
  }
  const h = pts[pts.length - 1][1] + 80, R = RH / 2;
  let on = '', off = '';
  for (let i = 0; i < pts.length - 1; i++) {
    const [x1, y1] = pts[i], [x2, y2] = pts[i + 1];
    let d;
    if (y1 === y2) d = `M${x1} ${y1}H${x2}`;
    else {   // the U-turn, out past the row's end
      const right = x1 > W / 2, e = right ? W - EDGE + 6 : EDGE - 6;
      d = `M${x1} ${y1}H${e}A${R} ${R} 0 0 ${right ? 1 : 0} ${e} ${y2}H${x2}`;
    }
    if (done(i)) on += d; else off += d;
  }
  const items = els.map(([it, kind], i) => `<a class="${kind} ${it.cls || ''}" href="${it.href}" ${it.why ? `data-why="${esc(it.why)}"` : ''}
      style="left:${pts[i][0]}px;top:${pts[i][1]}px;--step:${Math.round(step)}px" title="${esc(it.title || '')}">${it.html}</a>`).join('');
  return `<div class="path snake" style="width:${W}px;height:${h}px">
    <svg class="path-road" viewBox="0 0 ${W} ${h}" width="${W}" height="${h}" aria-hidden="true"><path class="todo" d="${off}"/><path class="done" d="${on}"/></svg>
    ${items}
  </div>`;
}

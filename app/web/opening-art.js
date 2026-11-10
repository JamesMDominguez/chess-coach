// Art for the openings (Learn › Openings): an emblem for each (a landmark or
// the opening's idea, drawn in icons.js) and its colours, used on the
// repertoire's medallions, the top bar, and the banner at the top of a line.
import { esc } from './app.js';
import { ic } from './icons.js';

export const ART = {
  italian: { icon: 'o-italian', a: '#f0b062', b: '#b8502c', what: 'the Leaning Tower of Pisa' },
  london: { icon: 'o-london', a: '#8aa5c4', b: '#34496a', what: 'Big Ben' },
  qg: { icon: 'o-qg', a: '#a07bc9', b: '#432b6b', what: 'the queen’s crown' },
  caro: { icon: 'o-caro', a: '#77b386', b: '#2b5a3c', what: 'a shield: a rock-solid defence' },
  e5: { icon: 'o-e5', a: '#e2c18c', b: '#8f6a3e', what: 'a classical column: the oldest answer to 1.e4' },
  'qgd-black': { icon: 'o-qgd', a: '#9da2ad', b: '#444955', what: 'a fortress: the Queen’s Gambit, declined' },
};
const art = o => ART[o.id] || { icon: 'book', a: '#e9b44c', b: '#9a5a10', what: '' };
export const openingIcon = o => ic(art(o).icon);

const SPARK = 'M0-1Q.1-.1 1 0Q.1.1 0 1Q-.1.1-1 0Q-.1-.1 0-1Z';
/**
 * A banner for an opening: its colours, the emblem drawn large on the right over
 * a fading chessboard, a few sparkles, and the name. `sub` is the line's name.
 */
export function openingBanner(o, sub = '', extra = '') {
  const A = art(o), id = 'ob-' + o.id;
  // A corner of a chessboard, fading out towards the text.
  let squares = '';
  for (let r = 0; r < 6; r++) for (let f = 0; f < 9; f++) if ((r + f) % 2) squares += `<rect x="${220 + f * 22}" y="${r * 22 + 18}" width="22" height="22"/>`;
  return `<div class="op-banner" style="--oa:${A.a};--ob:${A.b}" role="img" aria-label="${esc(o.name)}: ${esc(A.what)}">
    <svg class="op-art" viewBox="0 0 400 150" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="${id}-fade" x1="0" x2="1"><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity=".16"/></linearGradient>
        <mask id="${id}-m"><rect width="400" height="150" fill="url(#${id}-fade)"/></mask>
      </defs>
      <g mask="url(#${id}-m)" fill="#fff">${squares}</g>
      <circle cx="318" cy="70" r="58" fill="#fff" opacity=".1"/>
      <g transform="translate(260 8) scale(5.6)" fill="none" stroke="#fff" stroke-width=".42" stroke-linecap="round" stroke-linejoin="round" opacity=".95">
        <path d="${pathOf(A.icon)}"/></g>
      ${[[206, 28, 6], [236, 120, 4], [384, 30, 5], [372, 128, 7]].map(([x, y, s]) => `<path d="${SPARK}" fill="#fff" opacity=".7" transform="translate(${x} ${y}) scale(${s})"/>`).join('')}
    </svg>
    <div class="op-text">
      <span class="op-side">${o.color === 'w' ? 'As White' : 'As Black'}</span>
      <h2>${esc(o.name)}</h2>
      ${sub ? `<span class="op-sub">${esc(sub)}</span>` : ''}${extra}
    </div>
  </div>`;
}
// The emblem's path, taken from the icon so there's one drawing of each.
function pathOf(name) { const m = ic(name).match(/ d="([^"]+)"/); return m ? m[1] : ''; }

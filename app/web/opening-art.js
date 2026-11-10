// Art for the openings (Learn › Openings): an emblem for each (a landmark or
// the opening's idea, drawn in icons.js), used on the repertoire's medallions,
// the top bar, and the opening cards. The cards are the app's own cards, with
// the emblem as soft amber line art, so they sit with everything else.
import { esc } from './app.js';
import { ic } from './icons.js';

export const ART = {
  italian: { icon: 'o-italian', what: 'the Leaning Tower of Pisa' },
  london: { icon: 'o-london', what: 'Big Ben' },
  qg: { icon: 'o-qg', what: 'the queen’s crown' },
  caro: { icon: 'o-caro', what: 'a shield: a rock-solid defence' },
  e5: { icon: 'o-e5', what: 'a classical column: the oldest answer to 1.e4' },
  'qgd-black': { icon: 'o-qgd', what: 'a fortress: the Queen’s Gambit, declined' },
};
const art = o => ART[o.id] || { icon: 'book', what: '' };
export const openingIcon = o => ic(art(o).icon);

const SPARK = 'M0-1Q.1-.1 1 0Q.1.1 0 1Q-.1.1-1 0Q-.1-.1 0-1Z';
/**
 * An opening's card: the emblem drawn large on the right in soft amber over a
 * faint chessboard corner, and the name. `sub` is a line's name or a summary;
 * `extra` goes under it (a progress bar, a due tag).
 */
export function openingBanner(o, sub = '', extra = '') {
  const A = art(o), id = 'ob-' + o.id;
  // A corner of a chessboard, fading out towards the text.
  let squares = '';
  for (let r = 0; r < 6; r++) for (let f = 0; f < 9; f++) if ((r + f) % 2) squares += `<rect x="${220 + f * 22}" y="${r * 22 + 18}" width="22" height="22"/>`;
  return `<div class="op-banner" role="img" aria-label="${esc(o.name)}: ${esc(A.what)}">
    <svg class="op-art" viewBox="0 0 400 150" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="${id}-fade" x1="0" x2="1"><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity="1"/></linearGradient>
        <mask id="${id}-m"><rect width="400" height="150" fill="url(#${id}-fade)"/></mask>
      </defs>
      <g class="op-squares" mask="url(#${id}-m)">${squares}</g>
      <g class="op-emblem" transform="translate(262 10) scale(5.4)" fill="none" stroke-width=".36" stroke-linecap="round" stroke-linejoin="round">
        <path d="${pathOf(A.icon)}"/></g>
      ${[[384, 26, 4.5], [236, 124, 3.5]].map(([x, y, s]) => `<path class="op-spark" d="${SPARK}" transform="translate(${x} ${y}) scale(${s})"/>`).join('')}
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

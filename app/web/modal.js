// "See all" lists in a modal: a serif title with a count, a close button, a
// search box, a scrolling list of rows, and a link at the bottom. Built on
// <dialog>, so Esc and clicking outside close it.
import { esc } from './app.js';
import { ic } from './icons.js';

/**
 * title, sub ("30 games"); items: [{html, text}] (text is what the search
 * matches); placeholder for the search box; footer: {href, label} or null.
 */
export function listModal({ title, sub = '', items, placeholder = 'Search', footer = null, empty = 'Nothing matches.' }) {
  const d = document.createElement('dialog');
  d.className = 'list-modal';
  d.innerHTML = `<div class="lm-head">
      <div class="grow"><h2>${esc(title)}</h2>${sub ? `<p class="muted">${esc(sub)}</p>` : ''}</div>
      <button class="icon-btn lm-close" aria-label="Close" title="Close (Esc)">${ic('x')}</button>
    </div>
    ${items.length > 6 ? `<label class="lm-search">${ic('search')}<input type="search" placeholder="${esc(placeholder)}" aria-label="${esc(placeholder)}"></label>` : ''}
    <div class="lm-list rows">${items.map((it, i) => `<div class="lm-item" data-i="${i}">${it.html}</div>`).join('')}
      <p class="muted lm-empty" hidden>${esc(empty)}</p></div>
    ${footer ? `<div class="lm-foot"><a class="see-all" href="${footer.href}">${esc(footer.label)} ${ic('chev', true)}</a></div>` : ''}`;
  document.body.appendChild(d);
  const close = () => d.close();
  d.addEventListener('close', () => d.remove());
  d.querySelector('.lm-close').onclick = close;
  d.addEventListener('click', e => {
    if (e.target === d) return close();                // the backdrop
    if (e.target.closest('a[href]')) close();          // a row or the footer link: go there
  });
  const input = d.querySelector('.lm-search input');
  if (input) input.oninput = () => {
    const q = input.value.trim().toLowerCase();
    let shown = 0;
    d.querySelectorAll('.lm-item').forEach(el => {
      const hit = !q || items[+el.dataset.i].text.toLowerCase().includes(q);
      el.hidden = !hit;
      shown += hit;
    });
    d.querySelector('.lm-empty').hidden = shown > 0;
  };
  d.showModal();
  if (input) input.focus();
  return d;
}

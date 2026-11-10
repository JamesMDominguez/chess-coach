// Custom dropdowns: every <select> in the app is shown as a pill button that
// opens a menu styled like Photo Studio's (instead of the Mac's native menu).
// The real <select> stays in the page, hidden, so code keeps reading .value and
// listening for 'change' as before.

const CHEVRON = '<svg class="i dd-chev" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg>';
let open = null;   // {select, button, menu}

function label(select) {
  const o = select.options[select.selectedIndex];
  return o ? o.textContent : '';
}

export function upgrade(select) {
  if (select.dataset.dd) return;
  select.dataset.dd = '1';
  select.hidden = true;
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'dd';
  b.setAttribute('aria-haspopup', 'listbox');
  b.setAttribute('aria-expanded', 'false');
  if (select.getAttribute('aria-label')) b.setAttribute('aria-label', select.getAttribute('aria-label'));
  if (select.style.flex) b.style.flex = select.style.flex;
  b.innerHTML = `<span class="dd-label"></span>${CHEVRON}`;
  b.querySelector('.dd-label').textContent = label(select);
  select.after(b);
  select.addEventListener('change', () => { b.querySelector('.dd-label').textContent = label(select); });
  b.addEventListener('click', e => { e.preventDefault(); open && open.select === select ? close() : show(select, b); });
  b.addEventListener('keydown', e => {
    if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); show(select, b); }
  });
}

function show(select, button) {
  close();
  const menu = document.createElement('div');
  menu.className = 'menu dd-menu';
  menu.setAttribute('role', 'listbox');
  [...select.options].forEach((o, i) => {
    const item = document.createElement('button');
    item.type = 'button';
    item.setAttribute('role', 'option');
    item.setAttribute('aria-checked', String(i === select.selectedIndex));
    item.textContent = o.textContent;
    item.disabled = o.disabled;
    item.addEventListener('click', () => choose(i));
    menu.appendChild(item);
  });
  document.body.appendChild(menu);
  // Under the button (or above it when there's no room), at least as wide as it.
  const r = button.getBoundingClientRect();
  menu.style.minWidth = r.width + 'px';
  const h = menu.offsetHeight, below = innerHeight - r.bottom - 8;
  menu.style.left = Math.min(r.left, innerWidth - menu.offsetWidth - 8) + 'px';
  if (h <= below || r.top < h) { menu.style.top = r.bottom + 6 + 'px'; menu.style.transformOrigin = 'top center'; }
  else { menu.style.top = r.top - h - 6 + 'px'; menu.style.transformOrigin = 'bottom center'; }
  button.setAttribute('aria-expanded', 'true');
  open = { select, button, menu };
  (menu.querySelector('[aria-checked="true"]') || menu.firstChild).focus();
  menu.addEventListener('keydown', key);
}

function choose(i) {
  const { select, button } = open;
  close();
  button.focus();
  if (select.selectedIndex === i) return;
  select.selectedIndex = i;
  select.dispatchEvent(new Event('change', { bubbles: true }));
}

function key(e) {
  const items = [...open.menu.querySelectorAll('button:not(:disabled)')];
  const at = items.indexOf(document.activeElement);
  if (e.key === 'ArrowDown') { e.preventDefault(); items[Math.min(items.length - 1, at + 1)].focus(); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); items[Math.max(0, at - 1)].focus(); }
  else if (e.key === 'Home') { e.preventDefault(); items[0].focus(); }
  else if (e.key === 'End') { e.preventDefault(); items[items.length - 1].focus(); }
  else if (e.key === 'Escape') { e.preventDefault(); const b = open.button; close(); b.focus(); }
  else if (e.key === 'Tab') close();
}

export function close() {
  if (!open) return;
  open.menu.remove();
  open.button.setAttribute('aria-expanded', 'false');
  open = null;
}

// Close on a click elsewhere, a scroll of the page, or a resize.
document.addEventListener('pointerdown', e => {
  if (open && !open.menu.contains(e.target) && !open.button.contains(e.target)) close();
}, true);
document.addEventListener('scroll', e => { if (open && !open.menu.contains(e.target)) close(); }, true);
addEventListener('resize', close);
addEventListener('hashchange', close);

// Upgrade every select now and whenever a page draws new ones.
export function watch(root = document.body) {
  root.querySelectorAll('select').forEach(upgrade);
  new MutationObserver(() => root.querySelectorAll('select:not([data-dd])').forEach(upgrade))
    .observe(root, { childList: true, subtree: true });
}

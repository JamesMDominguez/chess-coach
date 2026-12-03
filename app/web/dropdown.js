// Custom dropdowns: every <select> in the app is shown as a pill button that
// opens the kit's Menu (react/SelectMenu.jsx) instead of the Mac's native menu.
// The real <select> stays in the page, hidden, so code keeps reading .value and
// listening for 'change' as before.

const CHEVRON = '<svg class="i dd-chev" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg>';
let open = null;   // {select, button, done}: the open menu (done removes it)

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

async function show(select, button) {
  close();
  button.setAttribute('aria-expanded', 'true');
  const token = {};
  open = token;
  const { selectMenu } = await import('./dist/react.js');
  if (open !== token) return;   // closed again while the menu's code loaded
  open = { select, button, done: selectMenu(select, button, () => { if (open && open.select === select) open = null; }) };
}

export function close() {
  if (!open || !open.done) { open = null; return; }
  open.button.setAttribute('aria-expanded', 'false');
  open.done();
  open = null;
}

// The kit's Menu closes on a click outside, Esc and Tab; a new page closes it too.
addEventListener('hashchange', close);

// Upgrade every select now and whenever a page draws new ones.
export function watch(root = document.body) {
  root.querySelectorAll('select').forEach(upgrade);
  new MutationObserver(() => root.querySelectorAll('select:not([data-dd])').forEach(upgrade))
    .observe(root, { childList: true, subtree: true });
}

// Settings: Chess.com username, opponent level, appearance and board colours.
import { state, saveSettings, esc, toast } from './app.js';
import { ic } from './icons.js';

export async function show(el) {
  const s = state.settings;
  el.innerHTML = `<div class="page" style="max-width:640px">
    <div class="head"><div class="grow"><h1>Settings</h1></div></div>
    <div class="card" style="display:flex;flex-direction:column;gap:18px">
      <label class="field">Chess.com username <span class="muted">Used to import your games into Puzzles. Only your public games are read; no password needed.</span>
        <input type="text" id="user" value="${esc(s.chesscom_user)}" placeholder="username"></label>
      <label class="field">Default opponent
        <select id="level">${s.levels.map((l, i) => `<option value="${i + 1}" ${s.level == i + 1 ? 'selected' : ''}>${l.name} · ${l.rating}</option>`).join('')}</select></label>
      <label class="field">Appearance
        <div class="seg" id="theme">${[['light', 'Light'], ['dark', 'Dark'], ['auto', 'Match Mac']].map(([k, n]) =>
          `<button data-k="${k}" class="${s.theme === k ? 'on' : ''}">${n}</button>`).join('')}</div></label>
      <label class="field">Board
        <div class="seg" id="board">${[['wood', 'Wood'], ['green', 'Green'], ['blue', 'Blue'], ['gray', 'Grey']].map(([k, n]) =>
          `<button data-k="${k}" class="${(s.board || 'wood') === k ? 'on' : ''}">${n}</button>`).join('')}</div></label>
      <label class="switch-row"><input type="checkbox" id="sound" ${s.sound !== false ? 'checked' : ''}> Move sounds</label>
      <label class="switch-row"><input type="checkbox" id="show_eval" ${s.show_eval ? 'checked' : ''}> Show the evaluation bar while playing <span class="muted small" style="font-weight:400">(it always shows when you look back at a game)</span></label>
      <div><button class="primary" id="save">${ic('check')}Save</button></div>
    </div>
    <p class="muted small" style="margin-top:14px">Analysis by Stockfish 19 (GPL v3), running on this Mac.</p>
  </div>`;
  for (const id of ['sound', 'show_eval']) {
    el.querySelector('#' + id).onchange = e => saveSettings({ [id]: e.target.checked });
  }
  for (const id of ['theme', 'board']) {
    el.querySelectorAll(`#${id} button`).forEach(b => b.onclick = async () => {
      el.querySelectorAll(`#${id} button`).forEach(x => x.classList.toggle('on', x === b));
      await saveSettings({ [id]: b.dataset.k });
    });
  }
  el.querySelector('#save').onclick = async () => {
    await saveSettings({ chesscom_user: el.querySelector('#user').value.trim(), level: +el.querySelector('#level').value });
    toast('Saved');
  };
}

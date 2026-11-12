// Settings: importing your Chess.com games, opponent level, appearance, board colours and read-aloud.
import { state, saveSettings, esc, toast, refreshBadge } from './app.js';
import { ic } from './icons.js';
import { STYLES, preview } from './sounds.js';
import { say, voices } from './speech.js';
import { importPanel } from './chesscom.js';

export async function show(el) {
  const s = state.settings;
  el.innerHTML = `<div class="page" style="max-width:640px">
    <div class="head"><div class="grow"><h1>Settings</h1></div></div>
    <div class="card" style="display:flex;flex-direction:column;gap:18px">
      <div class="field"><b>Chess.com games</b> <span class="muted">Import your recent games: the coach checks every move, and your mistakes become puzzles. Only public games are read; no password needed.</span>
        <div id="chesscom"></div></div>
      <label class="field">Default opponent
        <select id="level">${s.levels.map((l, i) => `<option value="${i + 1}" ${s.level == i + 1 ? 'selected' : ''}>${l.name} · ${l.rating}</option>`).join('')}</select></label>
      <label class="field">Daily goal <span class="muted">XP to earn each day to keep your streak going.</span>
        <div class="seg" id="daily_goal">${[[20, 'Casual · 20'], [50, 'Regular · 50'], [100, 'Serious · 100']].map(([k, n]) =>
          `<button data-k="${k}" class="${(+s.daily_goal || 50) === k ? 'on' : ''}">${n}</button>`).join('')}</div></label>
      <label class="field">Appearance
        <div class="seg" id="theme">${[['light', 'Light'], ['dark', 'Dark'], ['auto', 'Match Mac']].map(([k, n]) =>
          `<button data-k="${k}" class="${s.theme === k ? 'on' : ''}">${n}</button>`).join('')}</div></label>
      <label class="field">Board
        <div class="seg" id="board">${[['wood', 'Wood'], ['green', 'Green'], ['blue', 'Blue'], ['gray', 'Grey']].map(([k, n]) =>
          `<button data-k="${k}" class="${(s.board || 'wood') === k ? 'on' : ''}">${n}</button>`).join('')}</div></label>
      <div class="field"><b>Move sounds</b>
        <div class="row">
          <div class="seg" id="sound">${[['off', 'Off'], ...Object.entries(STYLES).map(([k, v]) => [k, v.name])].map(([k, n]) =>
            `<button data-k="${k}" class="${soundSetting(s) === k ? 'on' : ''}">${n}</button>`).join('')}</div>
          <button class="tonal" id="listen">${ic('play')}Listen</button>
        </div>
        <span class="muted small">Listen plays a move, a capture, castling and a check.</span>
      </div>
      <div class="field"><b>Read aloud</b>
        <label class="switch-row"><input type="checkbox" id="speech_auto" ${s.speech_auto ? 'checked' : ''}> <span>Read explanations out loud as they appear<br><span class="muted small" style="font-weight:400">Puzzle feedback, your mistakes during a game, and opening notes. Every explanation also has a speaker button.</span></span></label>
        <div class="row" style="flex-wrap:wrap">
          <select id="speech_voice" style="min-width:240px"><option value="">Finding voices…</option></select>
          <div class="seg" id="speech_rate">${[[0.85, 'Slower'], [1, 'Normal'], [1.15, 'Faster']].map(([k, n]) =>
            `<button data-k="${k}" class="${(+s.speech_rate || 1) === k ? 'on' : ''}">${n}</button>`).join('')}</div>
          <button class="tonal" id="speech_test">${ic('speaker')}Test</button>
        </div>
        <span class="muted small" id="voice_tip"></span>
      </div>
      <label class="switch-row"><input type="checkbox" id="show_eval" ${s.show_eval ? 'checked' : ''}> <span>Show the evaluation bar while playing<br><span class="muted small" style="font-weight:400">It always shows when you look back at a game.</span></span></label>
      <div><button class="primary" id="save">${ic('check')}Save</button></div>
    </div>
    <p class="muted small" style="margin-top:14px">Analysis by Stockfish 19 (GPL v3), running on this Mac.</p>
  </div>`;
  importPanel(el.querySelector('#chesscom'));
  el.querySelectorAll('#sound button').forEach(b => b.onclick = async () => {
    el.querySelectorAll('#sound button').forEach(x => x.classList.toggle('on', x === b));
    await saveSettings({ sound: b.dataset.k });
    if (b.dataset.k !== 'off') preview(b.dataset.k);
  });
  el.querySelector('#listen').onclick = () => { const k = soundSetting(state.settings); preview(k === 'off' ? 'wood' : k); };
  // Read aloud: the voice list comes from the Mac (Premium and Enhanced first).
  const sel = el.querySelector('#speech_voice');
  voices().then(list => {
    const label = v => v.quality === 'ai' ? `${v.name} (AI)` : `${v.name}${v.quality === 'premium' ? ' (Premium)' : v.quality === 'enhanced' ? ' (Enhanced)' : ''} · ${v.lang}`;
    const opt = v => `<option value="${esc(v.id)}" ${v.id === s.speech_voice ? 'selected' : ''}>${esc(label(v))}</option>`;
    const ai = list.filter(v => v.quality === 'ai'), rest = list.filter(v => v.quality !== 'ai');
    sel.innerHTML = list.length ? `<option value="">Best available</option>${ai.map(opt).join('')}${rest.map(opt).join('')}` : '<option value="">No voices found</option>';
    sel.dispatchEvent(new Event('change', { bubbles: true, cancelable: true }));
    const good = list.some(v => v.quality !== 'standard');
    el.querySelector('#voice_tip').innerHTML = ai.length ? 'The (AI) voices are Kokoro, running on this Mac: the most natural, free and offline. Best available uses Heart.'
      : good ? 'Premium and Enhanced voices sound the most natural.'
      : 'For a much more natural voice, download one (free): System Settings › Accessibility › Spoken Content › System Voice › Manage Voices. Pick a <b>Premium</b> English voice such as Ava or Zoe, then come back here.';
  });
  let ready = false; setTimeout(() => { ready = true; }, 1600);   // the list filling in isn't a choice
  sel.onchange = () => { if (ready) saveSettings({ speech_voice: sel.value }); };
  el.querySelector('#speech_auto').onchange = e => saveSettings({ speech_auto: e.target.checked });
  el.querySelectorAll('#speech_rate button').forEach(b => b.onclick = async () => {
    el.querySelectorAll('#speech_rate button').forEach(x => x.classList.toggle('on', x === b));
    await saveSettings({ speech_rate: +b.dataset.k });
  });
  el.querySelector('#speech_test').onclick = async () => {
    await saveSettings({ speech_voice: sel.value });
    say('Your bishop aims at f7, the weak spot next to Black’s king. Only the king guards it.', el.querySelector('#speech_test'));
  };
  for (const id of ['show_eval']) {
    el.querySelector('#' + id).onchange = e => saveSettings({ [id]: e.target.checked });
  }
  el.querySelectorAll('#daily_goal button').forEach(b => b.onclick = async () => {
    el.querySelectorAll('#daily_goal button').forEach(x => x.classList.toggle('on', x === b));
    await saveSettings({ daily_goal: +b.dataset.k });
    refreshBadge();
  });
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

/** 'off' or a style name (older settings saved true/false). */
function soundSetting(s) {
  if (s.sound === false || s.sound === 'off') return 'off';
  return STYLES[s.sound] ? s.sound : 'wood';
}

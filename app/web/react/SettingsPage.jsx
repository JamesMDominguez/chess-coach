// Settings: importing your Chess.com games, opponent level, daily goal,
// appearance, board colours, move sounds and read-aloud. Choices save as
// they're made; the username and opponent level save with Save, as before.
import { useEffect, useState } from 'react';
import { Button } from '@ezinputs/ui/Button';
import { Select } from '@ezinputs/ui/Select';
import { MenuItem, MenuSubheader } from '@ezinputs/ui/Menu';
import { Switch } from '@ezinputs/ui/Switch';
import { state, saveSettings, toast, refreshBadge } from '/app.js';
import { STYLES, preview } from '/sounds.js';
import { say, voices } from '/speech.js';
import { Icon } from './Icon.jsx';
import { Seg } from './Seg.jsx';
import { ChessComImport } from './ChessComImport.jsx';

const GOALS = [[20, 'Casual · 20'], [50, 'Regular · 50'], [100, 'Serious · 100']];
const THEMES = [['light', 'Light'], ['dark', 'Dark'], ['auto', 'Match Mac']];
const BOARDS = [['wood', 'Wood'], ['green', 'Green'], ['blue', 'Blue'], ['gray', 'Grey']];
const RATES = [[0.85, 'Slower'], [1, 'Normal'], [1.15, 'Faster']];
const SOUNDS = [['off', 'Off'], ...Object.entries(STYLES).map(([k, v]) => [k, v.name])];

/** 'off' or a style name (older settings saved true/false). */
function soundSetting(s) {
    if (s.sound === false || s.sound === 'off') return 'off';
    return STYLES[s.sound] ? s.sound : 'wood';
}

const voiceLabel = (v) => v.quality === 'ai' ? `${v.name} (AI)`
    : `${v.name}${v.quality === 'premium' ? ' (Premium)' : v.quality === 'enhanced' ? ' (Enhanced)' : ''} · ${v.lang}`;

export function SettingsPage() {
    const [s, setS] = useState(state.settings);
    const [user, setUser] = useState(s.chesscom_user || '');
    const [level, setLevel] = useState(+s.level || 1);
    const [voiceList, setVoiceList] = useState(null);

    // Every choice but the username and level saves at once.
    const save = async (patch) => setS({ ...(await saveSettings(patch)) });

    useEffect(() => { voices().then(setVoiceList); }, []);

    const ai = (voiceList || []).filter((v) => v.quality === 'ai');
    const rest = (voiceList || []).filter((v) => v.quality !== 'ai');
    const good = (voiceList || []).some((v) => v.quality !== 'standard');
    // A saved voice that's no longer installed reads as Best available.
    const voice = (voiceList || []).some((v) => v.id === s.speech_voice) ? s.speech_voice : '';
    const sound = soundSetting(s);

    return (
        <div className="page settings-page" style={{ maxWidth: 640 }}>
            <div className="head"><div className="grow"><h1>Settings</h1></div></div>
            <div className="card settings-card">
                <div className="field">
                    <b>Chess.com games</b>{' '}
                    <span className="muted">Import your recent games: the coach checks every move, and your mistakes become puzzles. Only public games are read; no password needed.</span>
                    <ChessComImport user={user} setUser={setUser} />
                </div>

                <div className="field">
                    <span id="level-label">Default opponent</span>
                    <Select value={level} onChange={(e) => setLevel(+e.target.value)} size="small" aria-labelledby="level-label" className="cc-select">
                        {s.levels.map((l, i) => <MenuItem key={i} value={i + 1}>{l.name} · {l.rating}</MenuItem>)}
                    </Select>
                </div>

                <div className="field">
                    <span>Daily goal <span className="muted">XP to earn each day to keep your streak going.</span></span>
                    <Seg id="daily_goal" label="Daily goal" options={GOALS} value={+s.daily_goal || 50}
                        onChange={async (k) => { await save({ daily_goal: k }); refreshBadge(); }} />
                </div>

                <div className="field">
                    <span>Appearance</span>
                    <Seg id="theme" label="Appearance" options={THEMES} value={s.theme} onChange={(k) => save({ theme: k })} />
                </div>

                <div className="field">
                    <span>Board</span>
                    <Seg id="board" label="Board" options={BOARDS} value={s.board || 'wood'} onChange={(k) => save({ board: k })} />
                </div>

                <div className="field">
                    <b>Move sounds</b>
                    <div className="row">
                        <Seg id="sound" label="Move sounds" options={SOUNDS} value={sound}
                            onChange={async (k) => { await save({ sound: k }); if (k !== 'off') preview(k); }} />
                        <Button variant="tonal" startIcon={<Icon name="play" />} onClick={() => preview(sound === 'off' ? 'wood' : sound)}>Listen</Button>
                    </div>
                    <span className="muted small">Listen plays a move, a capture, castling and a check.</span>
                </div>

                <div className="field">
                    <b>Read aloud</b>
                    <SwitchRow checked={!!s.speech_auto} onChange={(on) => save({ speech_auto: on })}
                        title="Read explanations out loud as they appear"
                        sub="Puzzle feedback, your mistakes during a game, and opening notes. Every explanation also has a speaker button." />
                    <div className="row" style={{ flexWrap: 'wrap' }}>
                        <Select value={voiceList ? voice : ''} displayEmpty disabled={!voiceList} size="small" className="cc-select cc-voice"
                            aria-label="Voice" onChange={(e) => save({ speech_voice: e.target.value })}
                            renderValue={(v) => !voiceList ? 'Finding voices…' : !voiceList.length ? 'No voices found'
                                : v ? voiceLabel(voiceList.find((x) => x.id === v)) : 'Best available'}>
                            <MenuItem value="">Best available</MenuItem>
                            {ai.length > 0 && <MenuSubheader>AI voices</MenuSubheader>}
                            {ai.map((v) => <MenuItem key={v.id} value={v.id}>{voiceLabel(v)}</MenuItem>)}
                            {ai.length > 0 && rest.length > 0 && <MenuSubheader>Mac voices</MenuSubheader>}
                            {rest.map((v) => <MenuItem key={v.id} value={v.id}>{voiceLabel(v)}</MenuItem>)}
                        </Select>
                        <Seg id="speech_rate" label="Speed" options={RATES} value={+s.speech_rate || 1} onChange={(k) => save({ speech_rate: k })} />
                        <Button variant="tonal" startIcon={<Icon name="speaker" />}
                            onClick={(e) => say('Your bishop aims at f7, the weak spot next to Black’s king. Only the king guards it.', e.currentTarget)}>
                            Test
                        </Button>
                    </div>
                    <span className="muted small">
                        {!voiceList ? null
                            : ai.length ? 'The (AI) voices are Kokoro, running on this Mac: the most natural, free and offline. Best available uses Heart.'
                            : good ? 'Premium and Enhanced voices sound the most natural.'
                            : <>For a much more natural voice, download one (free): System Settings › Accessibility › Spoken Content › System Voice › Manage Voices. Pick a <b>Premium</b> English voice such as Ava or Zoe, then come back here.</>}
                    </span>
                </div>

                <SwitchRow checked={!!s.show_eval} onChange={(on) => save({ show_eval: on })}
                    title="Show the evaluation bar while playing" sub="It always shows when you look back at a game." />

                <div>
                    <Button variant="contained" startIcon={<Icon name="check" />}
                        onClick={async () => { await save({ chesscom_user: user.trim(), level }); toast('Saved'); }}>
                        Save
                    </Button>
                </div>
            </div>
            <p className="muted small" style={{ marginTop: 14 }}>Analysis by Stockfish 19 (GPL v3), running on this Mac.</p>
        </div>
    );
}

/** A setting you turn on and off: its words, then the switch at the row's end. */
function SwitchRow({ checked, onChange, title, sub }) {
    return (
        <label className="switch-row">
            <span className="grow">{title}<br /><span className="muted small" style={{ fontWeight: 400 }}>{sub}</span></span>
            <Switch checked={checked} onChange={(_, on) => onChange(on)} />
        </label>
    );
}

// Importing your Chess.com games (in Settings): your username, how many recent
// games, and the progress while the coach checks them for mistakes, which
// become puzzles. The username is Settings' too (its Save saves it).
import { useEffect, useRef, useState } from 'react';
import { Button } from '@ezinputs/ui/Button';
import { TextField } from '@ezinputs/ui/TextField';
import { Select } from '@ezinputs/ui/Select';
import { MenuItem } from '@ezinputs/ui/Menu';
import { LinearProgress } from '@ezinputs/ui/LinearProgress';
import { api, state, saveSettings, toast, refreshBadge } from '/app.js';
import { toMoves } from '/chesscom.js';
import { Icon } from './Icon.jsx';

export function ChessComImport({ user, setUser }) {
    const [count, setCount] = useState(25);
    const [busy, setBusy] = useState(false);
    const [status, setStatus] = useState(null);   // text, or { job } while checking
    const announce = useRef(false);               // refresh the badge when this import's checking ends

    // While games are being checked: progress under the form (stops when you leave the page).
    const [polling, setPolling] = useState(0);
    useEffect(() => {
        let live = true;
        const tick = async () => {
            let j;
            try { j = await api('jobs'); } catch { return; }
            if (!live) return;
            if (j.waiting) { setStatus({ job: j }); return; }
            clearInterval(timer);
            if (j.queued) {
                setStatus(`Done: ${j.puzzles} new puzzles from your games.`);
                if (j.puzzles && announce.current) refreshBadge();
            }
        };
        tick();
        const timer = setInterval(tick, 1500);
        return () => { live = false; clearInterval(timer); };
    }, [polling]);

    const go = async () => {
        const name = user.trim();
        if (!name) { toast('Type your Chess.com username first.'); return; }
        setBusy(true);
        setStatus('Asking Chess.com for your games…');
        try {
            if (name !== state.settings.chesscom_user) await saveSettings({ chesscom_user: name });
            const r = await api('chesscom/fetch', { username: name, count });
            if (!r.games.length) {
                setStatus(r.total ? 'Those games are already in. Nothing new.' : 'No games found for that username.');
            } else {
                const games = r.games.map((raw) => toMoves(raw, name)).filter(Boolean);
                const res = await api('chesscom/import', { games });
                setStatus(`Added ${res.added} games. Checking them now…`);
                announce.current = true;
                setPolling((n) => n + 1);
            }
        } catch (e) {
            setStatus(e.message);
        }
        setBusy(false);
    };

    const job = status && status.job;
    return (
        <>
            <div className="row" style={{ flexWrap: 'wrap', marginTop: 8 }}>
                <TextField value={user} onChange={(e) => setUser(e.target.value)} placeholder="Chess.com username" size="small"
                    inputProps={{ 'aria-label': 'Chess.com username', spellCheck: false, autoCapitalize: 'off' }}
                    onKeyDown={(e) => { if (e.key === 'Enter') go(); }} style={{ flex: 1, minWidth: 200 }} />
                <Select value={count} onChange={(e) => setCount(+e.target.value)} size="small" aria-label="How many games" className="cc-select">
                    {[10, 25, 50].map((n) => <MenuItem key={n} value={n}>Last {n} games</MenuItem>)}
                </Select>
                <Button variant="tonal" startIcon={<Icon name="download" />} disabled={busy} onClick={go}>Import games</Button>
            </div>
            <div className="muted small" style={{ marginTop: 8 }} aria-live="polite">
                {job ? (
                    <>
                        Checking your games: {job.done} of {job.queued} done{job.current ? ` (${job.current})` : ''} · {job.puzzles} new puzzles so far
                        <LinearProgress variant="determinate" value={Math.round(100 * job.done / Math.max(1, job.queued))} style={{ marginTop: 6 }} />
                    </>
                ) : status}
            </div>
        </>
    );
}

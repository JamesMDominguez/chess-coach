// The left rail: the kit's NavRail (an icon over a label; the open item is a
// tab that slides and joins the sheet), with Chess Coach's own two-tone icons.
// app.js keeps what it shows in `rail` and announces changes with 'cc:rail'.
import { useEffect, useState } from 'react';
import { NavRail, NavRailItem } from '@ezinputs/ui/NavRail';
import { rail } from '/app.js';

const ITEMS = [
    { view: 'home', href: '#home', label: 'Today',
      icon: '<svg class="i" viewBox="0 0 24 24"><path class="duo" d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z"/><path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/></svg>' },
    { view: 'play', href: '#play', label: 'Play',
      icon: '<svg class="i" viewBox="0 0 24 24"><path class="duo" d="M12 3.7a2.8 2.8 0 1 1 0 5.6a2.8 2.8 0 1 1 0-5.6zM9.5 10.5h5l-1 3c1.5 1.5 2.3 3.5 2.5 5.5H8c.2-2 1-4 2.5-5.5z"/><circle cx="12" cy="6.5" r="2.8"/><path d="M9.5 10.5h5l-1 3c1.5 1.5 2.3 3.5 2.5 5.5H8c.2-2 1-4 2.5-5.5z"/><path d="M6 20h12"/></svg>' },
    { view: 'learn', href: '#puzzles', label: 'Learn',
      icon: '<svg class="i" viewBox="0 0 24 24"><path class="duo" d="M2 9.5 12 5l10 4.5-10 4.5z"/><path d="M2 9.5 12 5l10 4.5-10 4.5zM6 11.5V16c3.5 2.5 8.5 2.5 12 0v-4.5M22 9.5V15"/></svg>' },
    { view: 'settings', href: '#settings', label: 'Settings',
      icon: '<svg class="i" viewBox="0 0 24 24"><path class="duo" d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1zM12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6z" fill-rule="evenodd"/><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>' },
];

export function AppRail() {
    const [, redraw] = useState(0);
    useEffect(() => {
        const on = () => redraw((n) => n + 1);
        addEventListener('cc:rail', on);
        return () => removeEventListener('cc:rail', on);
    }, []);
    return (
        <NavRail aria-label="Sections" className="cc-rail">
            {ITEMS.map((it) => (
                <NavRailItem key={it.view} href={it.view === 'learn' ? rail.learn : it.href} label={it.label}
                    selected={rail.view === it.view} data-view={it.view}
                    icon={<span className="cc-rail-icon">
                        <span className="cc-icon" dangerouslySetInnerHTML={{ __html: it.icon }} />
                        {it.view === 'learn' && rail.due && <span className="count">{rail.due}</span>}
                    </span>} />
            ))}
        </NavRail>
    );
}

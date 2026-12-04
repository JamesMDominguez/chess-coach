// The left rail: the kit's NavRail with the kit's Material icons, sized and
// coloured as ezInputs' rail (no overrides here, so it matches every app on
// the kit). Play has no Material glyph, so it is a pawn drawn the same way:
// filled, on the 24px grid. app.js keeps what the rail shows in `rail` and
// announces changes with 'cc:rail'.
import { useEffect, useState } from 'react';
import { NavRail, NavRailItem } from '@ezinputs/ui/NavRail';
import { Badge } from '@ezinputs/ui/Badge';
import { createIcon } from '@ezinputs/ui/icons/createIcon';
import HomeRounded from '@ezinputs/ui/icons/HomeRounded';
import SchoolRounded from '@ezinputs/ui/icons/SchoolRounded';
import Settings from '@ezinputs/ui/icons/Settings';
import { rail } from '/app.js';

const Pawn = createIcon('Pawn', undefined,
    <path d="M12 2.5a3.5 3.5 0 0 0-2.2 6.2H8.5v2h1.7c-.3 2.5-1.4 4.5-3.2 6V19h10v-2.3c-1.8-1.5-2.9-3.5-3.2-6h1.7v-2h-1.3A3.5 3.5 0 0 0 12 2.5zM5.5 20h13v2h-13z" />);

const ITEMS = [
    { view: 'home', href: '#home', label: 'Today', Icon: HomeRounded },
    { view: 'play', href: '#play', label: 'Play', Icon: Pawn },
    { view: 'learn', href: '#puzzles', label: 'Learn', Icon: SchoolRounded },
    { view: 'settings', href: '#settings', label: 'Settings', Icon: Settings },
];

export function AppRail() {
    const [, redraw] = useState(0);
    useEffect(() => {
        const on = () => redraw((n) => n + 1);
        addEventListener('cc:rail', on);
        return () => removeEventListener('cc:rail', on);
    }, []);
    return (
        <NavRail aria-label="Sections">
            {ITEMS.map(({ view, href, label, Icon }) => (
                <NavRailItem key={view} href={view === 'learn' ? rail.learn : href} label={label}
                    selected={rail.view === view} data-view={view}
                    icon={view === 'learn' && rail.due
                        ? <Badge badgeContent={rail.due} color="error"><Icon /></Badge>
                        : <Icon />} />
            ))}
        </NavRail>
    );
}

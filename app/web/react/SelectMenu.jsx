// The menu for dropdown.js's pill buttons, as the kit's Menu: the options of
// the hidden <select>, the chosen one marked, arrow keys, Esc and a click
// outside to close. Choosing sets the select and fires its 'change', so the
// page's own code is unchanged.
import { useState } from 'react';
import { Menu, MenuItem } from '@ezinputs/ui/Menu';

export function SelectMenu({ select, anchor, onClose, onExited }) {
    const [open, setOpen] = useState(true);
    const close = () => { setOpen(false); anchor.setAttribute('aria-expanded', 'false'); onClose(); setTimeout(onExited, 250); };   // unmount after the kit's exit
    const choose = (i) => {
        close();
        anchor.focus();
        if (select.selectedIndex === i) return;
        select.selectedIndex = i;
        select.dispatchEvent(new Event('change', { bubbles: true }));
    };
    return (
        <Menu open={open} anchorEl={anchor} onClose={close} paperClassName="cc-menu" paperStyle={{ minWidth: anchor.getBoundingClientRect().width, marginTop: 6 }}
            anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }} transformOrigin={{ vertical: 'top', horizontal: 'left' }}>
            {[...select.options].map((o, i) => (
                <MenuItem key={i} selected={i === select.selectedIndex} disabled={o.disabled} onClick={() => choose(i)}>
                    {o.textContent}
                </MenuItem>
            ))}
        </Menu>
    );
}

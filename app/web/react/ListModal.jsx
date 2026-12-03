// "See all" lists in the kit's Dialog: the title with a count under it, the
// round close, a search box when the list is long, the rows, and a link at
// the bottom. Esc and clicking outside close it; so does following a row.
import { useState } from 'react';
import { Dialog, DialogHead, DialogContent, DialogFooter } from '@ezinputs/ui/Dialog';
import { TextField } from '@ezinputs/ui/TextField';
import { Icon } from './Icon.jsx';

/** items: [{ html, text }] (html is the app's own row markup; text is what the search matches). */
export function ListModal({ title, icon = null, sub = '', items, placeholder = 'Search', footer = null, empty = 'Nothing matches.', onExited }) {
    const [open, setOpen] = useState(true);
    const [q, setQ] = useState('');
    const close = () => { setOpen(false); setTimeout(onExited, 400); };   // after the kit's exit
    const term = q.trim().toLowerCase();
    const shown = items.map((it) => !term || it.text.toLowerCase().includes(term));

    return (
        <Dialog open={open} onClose={close} maxWidth="sm" fullWidth paperClassName="list-modal" aria-label={title}>
            <DialogHead title={title} icon={icon ? <Icon name={icon} /> : undefined} subtitle={sub || undefined} onClose={close} closeLabel="Close (Esc)" />
            <DialogContent onClick={(e) => { if (e.target.closest('a[href]')) close(); }}>
                {items.length > 6 && (
                    <TextField type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} size="small" fullWidth
                        autoFocus startAdornment={<Icon name="search" />} inputProps={{ 'aria-label': placeholder }} className="lm-search" />
                )}
                <div className="lm-list rows">
                    {items.map((it, i) => shown[i] && <div key={i} className="lm-item" dangerouslySetInnerHTML={{ __html: it.html }} />)}
                    {!shown.some(Boolean) && <p className="muted lm-empty">{empty}</p>}
                </div>
            </DialogContent>
            {footer && (
                <DialogFooter className="lm-foot">
                    <a className="see-all" href={footer.href} onClick={close}>{footer.label} <Icon name="chev" /></a>
                </DialogFooter>
            )}
        </Dialog>
    );
}

// Chess Coach's React pieces, on @ezinputs/ui. The plain-JS modules load this
// bundle when they need it (`await import('./dist/react.js')`) and call what
// it exports; it imports them back by URL ('/app.js', '/sounds.js', …), so
// there is one copy of the app's state. A page moves here by giving its
// module's show() / leave() to mountPage and adding its component.
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import '@fontsource-variable/inter';   // ezInputs' fonts (the kit's theme names them):
import '@fontsource-variable/newsreader';   // Inter for text, Newsreader for headings
import '@fontsource-variable/newsreader/wght-italic.css';
import '@ezinputs/ui/styles';
import '@ezinputs/ui/themes/ezinputs.css';   // ezInputs' look: colours, surfaces, fonts
import '@ezinputs/ui/appBar.css';   // the top bar: ezInputs' (index.html wears its classes)
import './kit-tokens.css';
import { SettingsPage } from './SettingsPage.jsx';
import { ListModal } from './ListModal.jsx';
import { SelectMenu } from './SelectMenu.jsx';
import { AppRail } from './AppRail.jsx';
import { iconMarkup } from '@ezinputs/ui/iconMarkup';
import LightModeRounded from '@ezinputs/ui/icons/LightModeRounded';
import DarkModeRounded from '@ezinputs/ui/icons/DarkModeRounded';
import ContrastRounded from '@ezinputs/ui/icons/ContrastRounded';
import RefreshRounded from '@ezinputs/ui/icons/RefreshRounded';
import VolumeUpRounded from '@ezinputs/ui/icons/VolumeUpRounded';
import VolumeOffRounded from '@ezinputs/ui/icons/VolumeOffRounded';

// The top bar's icons, as markup for app.js (Appearance by its setting).
export const barIcons = {
    light: iconMarkup(LightModeRounded),
    dark: iconMarkup(DarkModeRounded),
    auto: iconMarkup(ContrastRounded),
    refresh: iconMarkup(RefreshRounded),
    speaker: iconMarkup(VolumeUpRounded),
    speakerOff: iconMarkup(VolumeOffRounded),
};

const PAGES = { settings: SettingsPage };

/** Draw page `name` into the sheet (`el`, app.js's #view). Returns the unmount. */
export function mountPage(name, el) {
    const Page = PAGES[name];
    el.innerHTML = '';
    const host = document.createElement('div');
    el.appendChild(host);
    const root = createRoot(host);
    // In place before show() returns, so the page transition captures it.
    flushSync(() => root.render(<Page />));
    return () => root.unmount();
}

/** The left rail, into its slot in index.html. */
export function mountRail(el) {
    createRoot(el).render(<AppRail />);
}

/** A React tree in its own node on <body>, removed when it calls done(). */
function overlay(render) {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    const done = () => { root.unmount(); host.remove(); };
    root.render(render(done));
    return done;
}

/** modal.js's listModal, as the kit's Dialog (same options). */
export function listModal(opts) {
    return overlay((done) => <ListModal {...opts} onExited={done} />);
}

/** dropdown.js's menu for a hidden <select>, as the kit's Menu, under `button`.
 *  onClose runs as it starts closing; the returned function removes it at once. */
export function selectMenu(select, button, onClose) {
    return overlay((done) => <SelectMenu select={select} anchor={button} onClose={onClose} onExited={done} />);
}

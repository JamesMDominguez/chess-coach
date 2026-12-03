// The app's own line icons (icons.js), so kit buttons wear the same ones.
import { ic } from '/icons.js';

export function Icon({ name }) {
    return <span className="cc-icon" aria-hidden="true" dangerouslySetInnerHTML={{ __html: ic(name) }} />;
}

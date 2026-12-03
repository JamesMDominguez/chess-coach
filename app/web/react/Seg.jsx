// The app's connected button group (.seg in style.css). The kit has no
// segmented button yet, so this keeps Chess Coach's.
export function Seg({ id, options, value, onChange, label }) {
    return (
        <div className="seg" id={id} role="group" aria-label={label}>
            {options.map(([k, name]) => (
                <button key={k} type="button" className={value === k ? 'on' : ''} aria-pressed={value === k} onClick={() => onChange(k)}>
                    {name}
                </button>
            ))}
        </div>
    );
}

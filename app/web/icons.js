// Button icons, drawn in the same line style as Photo Studio's (svg.i):
// ic('hint') returns the <svg> to put before a button's label.
// Two-tone: an icon's main shape (D below) gets a soft tint of the same colour
// under its line, so icons read as objects rather than wireframes.
const P = {
  hint: 'M12 2.5a6.5 6.5 0 0 0-4 11.6c.7.6 1 1.4 1 2.4h6c0-1 .3-1.8 1-2.4A6.5 6.5 0 0 0 12 2.5zM10 20.5h4',
  undo: 'M9 14 4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3',
  flip: 'M7 20V4M4 7l3-3 3 3M17 4v16M14 17l3 3 3-3',
  flag: 'M5 21V4M5 4h12l-2.5 4L17 12H5',
  plus: 'M12 5v14M5 12h14',
  play: 'M8 5.5v13l10.5-6.5z',
  pause: 'M9 5v14M15 5v14',
  eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 9a3 3 0 1 1 0 6a3 3 0 1 1 0-6z',
  check: 'm5 12.5 4.5 4.5L19 7.5',
  next: 'M5 12h14M13 6l6 6-6 6',
  chev: 'M9.5 6l6 6-6 6',
  x: 'M6 6l12 12M18 6 6 18',
  search: 'M10.5 4a6.5 6.5 0 1 1 0 13a6.5 6.5 0 1 1 0-13zM15.5 15.5 20 20',
  prev: 'M19 12H5M11 6l-6 6 6 6',
  first: 'M6 5v14M18 6l-7 6 7 6',
  skip: 'M6 5l8 7-8 7zM18 5v14',
  download: 'M12 4v11M7 10l5 5 5-5M5 20h14',
  book: 'M4 5h6a2 2 0 0 1 2 2v12a2 2 0 0 0-2-2H4zM20 5h-6a2 2 0 0 0-2 2v12a2 2 0 0 1 2-2h6z',
  target: 'M12 4a8 8 0 1 1 0 16a8 8 0 1 1 0-16zM12 8.5a3.5 3.5 0 1 1 0 7a3.5 3.5 0 1 1 0-7z',
  puzzle: 'M10 4h4v2.5a2 2 0 1 0 3 0V4h3v6h-2.5a2 2 0 1 0 0 3H20v7h-6v-2.5a2 2 0 1 0-3 0V20H4v-6h2.5a2 2 0 1 0 0-3H4V4z',
  shuffle: 'M3 7h3c4.5 0 6.5 10 11 10h4M18 14l3 3-3 3M3 17h3c1.7 0 3-1.4 4-3.2M14 10.2C15 8.4 16.3 7 18 7h3M18 4l3 3-3 3',
  repeat: 'M17 2l3 3-3 3M20 5H9a5 5 0 0 0-5 5M7 22l-3-3 3-3M4 19h11a5 5 0 0 0 5-5',
  pawn: 'M12 3.7a2.8 2.8 0 1 1 0 5.6a2.8 2.8 0 1 1 0-5.6zM9.5 10.5h5l-1 3c1.5 1.5 2.3 3.5 2.5 5.5H8c.2-2 1-4 2.5-5.5zM6 20h12',
  home: 'M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z',
  save: 'M5 4h11l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6',
  coach: 'M2 9.5 12 5l10 4.5-10 4.5zM6 11.5V16c3.5 2.5 8.5 2.5 12 0v-4.5M22 9.5V15',
  evalbar: 'M5 20V4M5 4h4v16H5M13 20v-9M19 20V8',
  // badges
  flame: 'M12 3c.8 3.3 5 5.3 5 10a5 5 0 0 1-10 0c0-2.4 1.3-3.9 2.4-4.9.3 1.9 1.1 2.9 2.4 3.4C11 9.3 11 6 12 3z',
  trophy: 'M7 3.5h10v6a5 5 0 0 1-10 0zM7 5.5H4.5c0 2.5 1.2 4.3 3 4.8M17 5.5h2.5c0 2.5-1.2 4.3-3 4.8M12 14.5v3M8.5 20.5l1-3h5l1 3z',
  star: 'M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z',
  shield: 'M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6zM9 12l2 2 4-4',
  bolt: 'M13 3 5 13.5h6L10 21l8-10.5h-6z',
  crown: 'M4 19h16M5 16 4 7l5 4 3-6 3 6 5-4-1 9z',
  medal: 'M8 2.5l3 6.8M16 2.5l-3 6.8M12 9.5a5.5 5.5 0 1 1 0 11a5.5 5.5 0 1 1 0-11z',
  lock: 'M7 11V8a5 5 0 0 1 10 0v3M5.5 11h13v9h-13z',
  speaker: 'M4 9.5h3.5L12 5.5v13l-4.5-4H4zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11',
  'speaker-off': 'M4 9.5h3.5L12 5.5v13l-4.5-4H4zM16 9.5l5 5M21 9.5l-5 5',
  // puzzle concepts (the skill path, chips, lessons)
  'c-mate': 'M12 2.5v4.5M10 4.5h4M6 20.5h12M7.5 17h9l1.6-6.3c-2.2-1.7-4.4-1.7-6.1.1-1.7-1.8-3.9-1.8-6.1-.1z',
  'c-fork': 'M12 20.5V13M12 13 6.5 6.5M12 13l5.5-6.5M6 6v4.2M6 6h4.2M18 6v4.2M18 6h-4.2',
  'c-pin': 'M9 3.5h6M10 3.5V9l-3 4h10l-3-4V3.5M12 13v7.5',
  'c-hanging': 'M3.5 7.5v-4h4M16.5 3.5h4v4M20.5 16.5v4h-4M7.5 20.5h-4v-4',   // a piece spotted, free to take
  'c-win': 'M4 4l11.5 11.5M13 17.5l4.5-4.5M16 16l3.5 3.5M20 4 8.5 15.5M11 17.5 6.5 13M8 16l-3.5 3.5',
  'c-save': 'M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z',
  'c-threat': 'M12 4 21 19.5H3zM12 10v4.5M12 17v.01',
  // openings (Learn › Openings): a landmark or idea for each
  'o-italian': 'M6.5 21 10 5h8l-3.5 16zM8.8 10.5h8M7.65 15.75h8M11.2 5l.55-2.5h5.6l-.55 2.5M4 21h16',
  'o-london': 'M8 14.5v-8h8v8zM9 14.5V21M15 14.5V21M7 21h10M9.5 6.5 12 1.5l2.5 5M8 6.5V4.5M16 6.5V4.5',
  'o-qg': 'M5 17 4 8l4.5 3.5L12 5.5l3.5 6L20 8l-1 9zM5 20.5h14',
  'o-caro': 'M12 2.5l7.5 3V11c0 5-3.3 8.8-7.5 10.5C7.8 19.8 4.5 16 4.5 11V5.5z',
  'o-e5': 'M3.5 8.5 12 3.5l8.5 5zM6.5 8.5v12M12 8.5v12M17.5 8.5v12M3.5 20.5h17',
  'o-qgd': 'M5 21V4.5h2.5v3h3v-3h3v3h3v-3H19V21zM3 21h18',
  'c-plan': 'M12 3a9 9 0 1 1 0 18a9 9 0 1 1 0-18zM15.5 8.5l-2 5-5 2 2-5z',
  // Strategy steps (strategy.js).
  'c-develop': 'M3.5 20.5h17M6 16.5 16.5 6M10 6h6.5v6.5',
  'c-centre': 'M3.5 3.5h17v17h-17zM7.5 7.5h9v9h-9z',
  'c-activate': 'M12 20.5V9M7 13.5 12 8.5l5 5M5.5 4h13',
  'c-files': 'M5.5 3.5v17M18.5 3.5v17M12 4.5v14M8.5 15l3.5 3.5 3.5-3.5',
  'c-trade': 'M4.5 8.5h14M15 5l3.5 3.5L15 12M19.5 15.5h-14M9 12l-3.5 3.5L9 19',
  'c-basicmate': 'M3.5 3.5v17h17M13.5 5.5v3.5M11.75 7.25h3.5M9.5 17h8l1-4.8c-1.6-1.2-3.3-1.2-5 .3-1.7-1.5-3.4-1.5-5-.3z',
  'c-kpawn': 'M12 8.5V3M9 6l3-3 3 3',
};

// The tinted shape under each icon's line (svg.i .duo in style.css). Icons that are
// only strokes (arrows, ticks, crosses) have none.
const D = {
  'hint': 'M12 2.5a6.5 6.5 0 0 0-4 11.6c.7.6 1 1.4 1 2.4h6c0-1 .3-1.8 1-2.4A6.5 6.5 0 0 0 12 2.5z',
  'flag': 'M5 4h12l-2.5 4L17 12H5z',
  'play': 'M8 5.5v13l10.5-6.5z',
  'eye': 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z',
  'search': 'M10.5 4a6.5 6.5 0 1 1 0 13a6.5 6.5 0 1 1 0-13z',
  'book': 'M4 5h6a2 2 0 0 1 2 2v12a2 2 0 0 0-2-2H4zM20 5h-6a2 2 0 0 0-2 2v12a2 2 0 0 1 2-2h6z',
  'target': 'M12 8.5a3.5 3.5 0 1 1 0 7a3.5 3.5 0 1 1 0-7z',
  'puzzle': 'M10 4h4v2.5a2 2 0 1 0 3 0V4h3v6h-2.5a2 2 0 1 0 0 3H20v7h-6v-2.5a2 2 0 1 0-3 0V20H4v-6h2.5a2 2 0 1 0 0-3H4V4z',
  'pawn': 'M12 3.7a2.8 2.8 0 1 1 0 5.6a2.8 2.8 0 1 1 0-5.6zM9.5 10.5h5l-1 3c1.5 1.5 2.3 3.5 2.5 5.5H8c.2-2 1-4 2.5-5.5z',
  'home': 'M4 11l8-7 8 7v8a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z',
  'save': 'M5 4h11l3 3v13H5z',
  'coach': 'M2 9.5 12 5l10 4.5-10 4.5z',
  'evalbar': 'M5 4h4v16H5z',
  'flame': 'M12 3c.8 3.3 5 5.3 5 10a5 5 0 0 1-10 0c0-2.4 1.3-3.9 2.4-4.9.3 1.9 1.1 2.9 2.4 3.4C11 9.3 11 6 12 3z',
  'trophy': 'M7 3.5h10v6a5 5 0 0 1-10 0z',
  'star': 'M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z',
  'shield': 'M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z',
  'bolt': 'M13 3 5 13.5h6L10 21l8-10.5h-6z',
  'crown': 'M5 16 4 7l5 4 3-6 3 6 5-4-1 9z',
  'medal': 'M12 9.5a5.5 5.5 0 1 1 0 11a5.5 5.5 0 1 1 0-11z',
  'lock': 'M5.5 11h13v9h-13z',
  'speaker': 'M4 9.5h3.5L12 5.5v13l-4.5-4H4z',
  'speaker-off': 'M4 9.5h3.5L12 5.5v13l-4.5-4H4z',
  'c-mate': 'M7.5 17h9l1.6-6.3c-2.2-1.7-4.4-1.7-6.1.1-1.7-1.8-3.9-1.8-6.1-.1z',
  'c-fork': 'M12 13 6 6h12z',
  'c-pin': 'M10 3.5V9l-3 4h10l-3-4V3.5z',
  'c-save': 'M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z',
  'c-threat': 'M12 4 21 19.5H3z',
  'o-italian': 'M6.5 21 10 5h8l-3.5 16z',
  'o-london': 'M8 6.5h8v8H8zM9 14.5h6V21H9zM9.5 6.5 12 1.5l2.5 5z',
  'o-qg': 'M5 17 4 8l4.5 3.5L12 5.5l3.5 6L20 8l-1 9z',
  'o-caro': 'M12 2.5l7.5 3V11c0 5-3.3 8.8-7.5 10.5C7.8 19.8 4.5 16 4.5 11V5.5z',
  'o-e5': 'M3.5 8.5 12 3.5l8.5 5z',
  'o-qgd': 'M5 21V4.5h2.5v3h3v-3h3v3h3v-3H19V21z',
  'c-plan': 'M15.5 8.5l-2 5-5 2 2-5z',
  'c-files': 'M5.5 3.5h13v17h-13z',
  'c-basicmate': 'M9.5 17h8l1-4.8c-1.6-1.2-3.3-1.2-5 .3-1.7-1.5-3.4-1.5-5-.3z',
};

// Small details drawn solid (svg.i .solid): a pawn, a clock face, a gate, jewels.
// At icon size a filled shape reads cleaner than a tiny outline.
const S = {
  'medal': 'M12 13a2 2 0 1 1 0 4a2 2 0 1 1 0-4z',
  'c-hanging': 'M12 6.2a2.3 2.3 0 1 1 0 4.6a2.3 2.3 0 1 1 0-4.6zM10.4 11.6h3.2l-.4 1.5c1.2 1 1.9 2.6 2 4.4H8.8c.1-1.8.8-3.4 2-4.4z',
  'c-kpawn': 'M12 10.6a2.2 2.2 0 1 1 0 4.4a2.2 2.2 0 1 1 0-4.4zM10.5 15.8h3l-.35 1.3c1.15.9 1.85 2.2 1.95 3.7H8.9c.1-1.5.8-2.8 1.95-3.7z',
  'c-centre': 'M7.5 7.5H12V12H7.5zM12 12h4.5v4.5H12z',
  'o-london': 'M12 8.3a2.2 2.2 0 1 1 0 4.4a2.2 2.2 0 1 1 0-4.4zM11.25 16.5h1.5v3h-1.5z',
  'o-caro': 'M12 6.7a2 2 0 1 1 0 4a2 2 0 1 1 0-4zM10.6 11.3h2.8l-.35 1.3c1.05.9 1.65 2.2 1.75 3.7H9.2c.1-1.5.7-2.8 1.75-3.7z',
  'o-qg': 'M4 6.6a1.4 1.4 0 1 1 0 2.8a1.4 1.4 0 1 1 0-2.8zM12 4.1a1.4 1.4 0 1 1 0 2.8a1.4 1.4 0 1 1 0-2.8zM20 6.6a1.4 1.4 0 1 1 0 2.8a1.4 1.4 0 1 1 0-2.8z',
  'o-qgd': 'M9.6 21v-3.6a2.4 2.4 0 0 1 4.8 0V21z',
};

export function ic(name, after = false) {
  return `<svg class="i${after ? ' after' : ''}" viewBox="0 0 24 24" aria-hidden="true">${D[name] ? `<path class="duo" d="${D[name]}"/>` : ''}<path d="${P[name]}"/>${S[name] ? `<path class="solid" d="${S[name]}"/>` : ''}</svg>`;
}

// Button icons, drawn in the same line style as Photo Studio's (svg.i):
// ic('hint') returns the <svg> to put before a button's label.
const P = {
  hint: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.8.8 1 1.6 1 2.5h6c0-.9.2-1.7 1-2.5A6 6 0 0 0 12 3z',
  undo: 'M9 14 4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3',
  flip: 'M7 20V4M4 7l3-3 3 3M17 4v16M14 17l3 3 3-3',
  flag: 'M5 21V4M5 4h12l-2.5 4L17 12H5',
  plus: 'M12 5v14M5 12h14',
  play: 'M8 5.5v13l10.5-6.5z',
  eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 9a3 3 0 1 1 0 6a3 3 0 1 1 0-6z',
  check: 'm5 12.5 4.5 4.5L19 7.5',
  next: 'M5 12h14M13 6l6 6-6 6',
  prev: 'M19 12H5M11 6l-6 6 6 6',
  first: 'M6 5v14M18 6l-7 6 7 6',
  skip: 'M6 5l8 7-8 7zM18 5v14',
  download: 'M12 4v11M7 10l5 5 5-5M5 20h14',
  book: 'M4 5h6a2 2 0 0 1 2 2v12a2 2 0 0 0-2-2H4zM20 5h-6a2 2 0 0 0-2 2v12a2 2 0 0 1 2-2h6z',
  target: 'M12 4a8 8 0 1 1 0 16a8 8 0 1 1 0-16zM12 8.5a3.5 3.5 0 1 1 0 7a3.5 3.5 0 1 1 0-7z',
  puzzle: 'M10 4h4v2.5a2 2 0 1 0 3 0V4h3v6h-2.5a2 2 0 1 0 0 3H20v7h-6v-2.5a2 2 0 1 0-3 0V20H4v-6h2.5a2 2 0 1 0 0-3H4V4z',
  repeat: 'M17 2l3 3-3 3M20 5H9a5 5 0 0 0-5 5M7 22l-3-3 3-3M4 19h11a5 5 0 0 0 5-5',
  pawn: 'M12 3.7a2.8 2.8 0 1 1 0 5.6a2.8 2.8 0 1 1 0-5.6zM9.5 10.5h5l-1 3c1.5 1.5 2.3 3.5 2.5 5.5H8c.2-2 1-4 2.5-5.5zM6 20h12',
  home: 'M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z',
  save: 'M5 4h11l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6',
  coach: 'M2 9.5 12 5l10 4.5-10 4.5zM6 11.5V16c3.5 2.5 8.5 2.5 12 0v-4.5M22 9.5V15',
  evalbar: 'M5 20V4M5 4h4v16H5M13 20v-9M19 20V8',
  // badges
  flame: 'M12 3c.8 3.3 5 5.3 5 10a5 5 0 0 1-10 0c0-2.4 1.3-3.9 2.4-4.9.3 1.9 1.1 2.9 2.4 3.4C11 9.3 11 6 12 3z',
  trophy: 'M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4.5M16 6h3a3 3 0 0 1-3 4.5M12 13v4M8.5 20h7M10 17h4v3',
  star: 'M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z',
  shield: 'M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6zM9 12l2 2 4-4',
  bolt: 'M13 3 5 13.5h6L10 21l8-10.5h-6z',
  crown: 'M4 19h16M5 16 4 7l5 4 3-6 3 6 5-4-1 9z',
  medal: 'M8 3h3l1 5M16 3h-3l-1 5M12 9a5.5 5.5 0 1 1 0 11a5.5 5.5 0 1 1 0-11zM12 12v5M10.5 13l1.5-1',
  lock: 'M7 11V8a5 5 0 0 1 10 0v3M5.5 11h13v9h-13z',
  // puzzle concepts (the skill path, chips, lessons)
  'c-mate': 'M12 2.5v4.5M10 4.5h4M6 20.5h12M7.5 17h9l1.6-6.3c-2.2-1.7-4.4-1.7-6.1.1-1.7-1.8-3.9-1.8-6.1-.1z',
  'c-fork': 'M12 20.5V13M12 13 6.5 6.5M12 13l5.5-6.5M6 6v4.2M6 6h4.2M18 6v4.2M18 6h-4.2',
  'c-pin': 'M9 3.5h6M10 3.5V9l-3 4h10l-3-4V3.5M12 13v7.5',
  'c-hanging': 'M12 6.5a2.3 2.3 0 1 1 0 4.6a2.3 2.3 0 1 1 0-4.6zM10 12.6h4l-.8 2.3c1.1 1.1 1.7 2.5 1.9 4.1H8.9c.2-1.6.8-3 1.9-4.1zM3.5 3.5h4M3.5 3.5v4M20.5 3.5h-4M20.5 3.5v4M3.5 20.5h4M3.5 20.5v-4M20.5 20.5h-4M20.5 20.5v-4',   // a piece spotted, free to take
  'c-win': 'M4 4l11.5 11.5M13 17.5l4.5-4.5M16 16l3.5 3.5M20 4 8.5 15.5M11 17.5 6.5 13M8 16l-3.5 3.5',
  'c-save': 'M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z',
  'c-threat': 'M12 4 21 19.5H3zM12 10v4.5M12 17v.01',
  'c-plan': 'M12 3a9 9 0 1 1 0 18a9 9 0 1 1 0-18zM15.5 8.5l-2 5-5 2 2-5z',
};

export function ic(name, after = false) {
  return `<svg class="i${after ? ' after' : ''}" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[name]}"/></svg>`;
}

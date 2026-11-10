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
};

export function ic(name, after = false) {
  return `<svg class="i${after ? ' after' : ''}" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[name]}"/></svg>`;
}

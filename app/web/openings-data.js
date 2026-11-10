// A small starter repertoire for club players: a few solid openings,
// each with its main lines. Moves are SAN. What each move is for is in
// openings-notes.js (one note per move).

export const OPENINGS = [
  {
    id: 'italian', name: 'Italian Game', color: 'w',
    about: 'Quick development and an early bishop aimed at f7. A great first opening: natural moves, a safe king, and plenty of tricks against careless defence.',
    lines: [
      {
        id: 'italian-giuoco', name: 'Giuoco Piano: the main line',
        moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+ Bd2 Bxd2+ Nbxd2 d5 exd5 Nxd5 Qb3',
      },
      {
        id: 'italian-quiet', name: 'Two Knights: the quiet d3 plan',
        moves: 'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Be7 O-O O-O Re1 d6 c3',
      },
    ],
  },
  {
    id: 'london', name: 'London System', color: 'w',
    about: 'The same calm setup against almost anything: d4, Bf4, e3, Nf3, c3, Bd3. Little theory to learn, so you can focus on middlegame plans.',
    lines: [
      {
        id: 'london-d5', name: 'Against ...d5 and ...c5',
        moves: 'd4 d5 Bf4 Nf6 e3 e6 Nf3 c5 c3 Nc6 Nbd2 Bd6 Bg3 O-O Bd3',
      },
      {
        id: 'london-kid', name: 'Against the King’s Indian setup (...g6)',
        moves: 'd4 Nf6 Bf4 g6 e3 Bg7 Nf3 O-O Be2 d6 h3',
      },
    ],
  },
  {
    id: 'qg', name: 'Queen’s Gambit', color: 'w',
    about: 'Offer the c-pawn to pull Black’s d-pawn away from the centre. Not a real gambit: you usually get the pawn back.',
    lines: [
      {
        id: 'qgd', name: 'Declined: the main line',
        moves: 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 h6 Bh4 b6 cxd5 Nxd5 Bxe7 Qxe7 Nxd5 exd5',
      },
      {
        id: 'qga', name: 'Accepted',
        moves: 'd4 d5 c4 dxc4 e3 Nf6 Bxc4 e6 Nf3 c5 O-O a6',
      },
    ],
  },
  {
    id: 'caro', name: 'Caro-Kann Defence', color: 'b',
    about: 'Against 1.e4: support ...d5 with ...c6. Solid, hard to attack, and your light-squared bishop gets out before ...e6.',
    lines: [
      {
        id: 'caro-classical', name: 'Classical: 3.Nc3',
        moves: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6 Nf3 Nd7 h5 Bh7 Bd3 Bxd3 Qxd3 e6',
      },
      {
        id: 'caro-advance', name: 'Advance: 3.e5',
        moves: 'e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 Nd7 O-O Ne7',
      },
      {
        id: 'caro-exchange', name: 'Exchange: 3.exd5',
        moves: 'e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3 Nf6 Bf4 Bg4 Qb3 Qd7',
      },
    ],
  },
  {
    id: 'e5', name: '1…e5 for Black', color: 'b',
    about: 'Meet 1.e4 with 1…e5: fight for the centre, develop knights before bishops, and castle quickly.',
    lines: [
      {
        id: 'e5-italian', name: 'Against the Italian',
        moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O',
      },
      {
        id: 'e5-ruy', name: 'Against the Ruy Lopez (Spanish)',
        moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3',
      },
      {
        id: 'e5-scotch', name: 'Against the Scotch',
        moves: 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6 e5 Qe7 Qe2 Nd5 c4 Nb6',
      },
    ],
  },
  {
    id: 'qgd-black', name: 'Queen’s Gambit Declined (Black)', color: 'b',
    about: 'Against 1.d4: hold the centre with ...d5 and ...e6. One of the most trusted defences in chess.',
    lines: [
      {
        id: 'qgdb-main', name: 'Main line with 4.Bg5',
        moves: 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 h6 Bh4 b6',
      },
      {
        id: 'qgdb-exchange', name: 'Exchange variation',
        moves: 'd4 d5 c4 e6 cxd5 exd5 Nc3 Nf6 Bg5 c6 e3 Be7 Bd3 O-O',
      },
      {
        id: 'qgdb-london', name: 'Against the London',
        moves: 'd4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nd2 e6 Ngf3 Bd6 Bg3 O-O Bd3 b6',
      },
    ],
  },
];

export const ALL_LINES = OPENINGS.flatMap(o => o.lines.map(l => ({ ...l, opening: o })));

// A small starter repertoire for club players: a few solid openings,
// each with its main lines. Moves are SAN. What each move is for is in
// openings-notes.js (one note per move).

export const OPENINGS = [
  {
    id: 'italian', name: 'Italian Game', color: 'w',
    about: 'Get your pieces out fast and aim a bishop at f7, Black’s weak spot. It’s a great first opening: natural moves, a safe king, and plenty of tricks if Black gets careless.',
    lines: [
      {
        id: 'italian-giuoco', name: 'Giuoco Piano: the main line',
        moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+ Bd2 Bxd2+ Nbxd2 d5 exd5 Nxd5 Qb3',
      },
      {
        id: 'italian-quiet', name: 'Two Knights: the quiet d3 plan',
        moves: 'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Be7 O-O O-O Re1 d6 c3',
      },
      {
        id: 'italian-fried', name: 'The Fried Liver: when Black takes back with the knight',
        moves: 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5 Nxf7 Kxf7 Qf3+ Ke6 Nc3',
      },
    ],
  },
  {
    id: 'london', name: 'London System', color: 'w',
    about: 'Set up the same calm way against almost anything: pawns on d4 and e3, bishops on f4 and d3, a knight on f3. There’s very little to memorise, so you can think about plans instead.',
    lines: [
      {
        id: 'london-d5', name: 'Against ...d5 and ...c5',
        moves: 'd4 d5 Bf4 Nf6 e3 e6 Nf3 c5 c3 Nc6 Nbd2 Bd6 Bg3 O-O Bd3',
      },
      {
        id: 'london-kid', name: 'Against the King’s Indian setup (...g6)',
        moves: 'd4 Nf6 Bf4 g6 e3 Bg7 Nf3 O-O Be2 d6 h3',
      },
      {
        id: 'london-qb6', name: 'The queen raid trap: an early queen to b6',
        moves: 'd4 d5 Bf4 c5 e3 Qb6 Nc3 Qxb2 Nxd5 Nf6 Rb1 Qxa2 Nc7+ Kd8 Nxa8',
      },
    ],
  },
  {
    id: 'qg', name: 'Queen’s Gambit', color: 'w',
    about: 'Offer your c-pawn to lure Black’s d-pawn away from the centre. It’s not a real gambit, because you usually get the pawn back.',
    lines: [
      {
        id: 'qgd', name: 'Declined: the main line',
        moves: 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 h6 Bh4 b6 cxd5 Nxd5 Bxe7 Qxe7 Nxd5 exd5',
      },
      {
        id: 'qga', name: 'Accepted',
        moves: 'd4 d5 c4 dxc4 e3 Nf6 Bxc4 e6 Nf3 c5 O-O a6',
      },
      {
        id: 'qg-b5', name: 'The pawn-grab trap: holding the pawn with b5',
        moves: 'd4 d5 c4 dxc4 e3 b5 a4 c6 axb5 cxb5 Qf3 Nc6 Qxc6+ Bd7',
      },
    ],
  },
  {
    id: 'caro', name: 'Caro-Kann Defence', color: 'b',
    about: 'When White opens with the e-pawn, back up your d-pawn with your c-pawn, then strike in the centre. It’s solid, hard to attack, and your light-squared bishop gets out early.',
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
      {
        id: 'caro-qe2', name: 'The knight-mate trap to avoid',
        moves: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nd7 Qe2 Ndf6',
      },
    ],
  },
  {
    id: 'e5', name: '1…e5 for Black', color: 'b',
    about: 'When White opens with the e-pawn, put your e-pawn in the centre too. Then get your knights out, then your bishops, and castle quickly.',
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
      {
        id: 'e5-qh5', name: 'Against the early queen (Qh5)',
        moves: 'e4 e5 Bc4 Nc6 Qh5 g6 Qf3 Nf6',
      },
    ],
  },
  {
    id: 'qgd-black', name: 'Queen’s Gambit Declined (Black)', color: 'b',
    about: 'When White opens with the d-pawn, hold the centre with your d- and e-pawns. It’s one of the most trusted defences in chess.',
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
      {
        id: 'qgdb-elephant', name: 'The Elephant Trap',
        moves: 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Nbd7 cxd5 exd5 Nxd5 Nxd5 Bxd8 Bb4+ Qd2 Bxd2+ Kxd2 Kxd8',
      },
    ],
  },
];

export const ALL_LINES = OPENINGS.flatMap(o => o.lines.map(l => ({ ...l, opening: o })));

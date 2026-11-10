// A small starter repertoire for club players: a few solid openings,
// each with its main lines. Moves are SAN; `notes` are keyed by the move's
// index in `moves` (0 = White's first move).

export const OPENINGS = [
  {
    id: 'italian', name: 'Italian Game', color: 'w',
    about: 'Quick development and an early bishop aimed at f7. A great first opening: natural moves, a safe king, and plenty of tricks against careless defence.',
    lines: [
      {
        id: 'italian-giuoco', name: 'Giuoco Piano: the main line',
        moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+ Bd2 Bxd2+ Nbxd2 d5 exd5 Nxd5 Qb3',
        notes: {
          0: 'Take the centre and open lines for your queen and light-squared bishop.',
          2: 'Develop with a threat: the knight attacks the pawn on e5.',
          4: 'The bishop points at f7 — the weakest square near Black’s king, guarded only by the king.',
          6: 'Prepare d4. You want two pawns side by side in the centre.',
          8: 'Strike now that c3 backs up the d-pawn.',
          10: 'Recapture with the c-pawn: now you have the e4 + d4 centre.',
          12: 'Block the check with a piece and offer a trade.',
          14: 'Recapture while developing your other knight.',
          16: 'Black hit back with ...d5. Take it to open the position while you are ahead in development.',
          18: 'The queen hits the knight on d5 and the pawn on b7 at the same time.',
        },
      },
      {
        id: 'italian-quiet', name: 'Two Knights: the quiet d3 plan',
        moves: 'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Be7 O-O O-O Re1 d6 c3',
        notes: {
          5: 'Black counter-attacks your e4 pawn instead of copying with ...Bc5.',
          6: 'Calmly protect e4. This avoids sharp lines where one slip loses.',
          8: 'Castle early: your king is safe and your rook can join the game.',
          10: 'The rook backs up e4 and gets ready for when the centre opens.',
          12: 'Make room for the bishop to retreat to c2 and prepare d4 later.',
        },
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
        notes: {
          2: 'Bring the dark-squared bishop out before e3 locks it in. This is the London bishop.',
          4: 'A solid pawn chain. It also opens the way for your other bishop.',
          8: 'Answer ...c5 with c3: your d4 pawn stays rock solid.',
          10: 'The knight goes to d2 (not c3, which would block your c-pawn).',
          12: 'Keep your good bishop. If Black trades on g3, take back with the h-pawn and use the h-file.',
          14: 'Every piece developed. Next: castle and think about Ne5 or e4.',
        },
      },
      {
        id: 'london-kid', name: 'Against the King’s Indian setup (...g6)',
        moves: 'd4 Nf6 Bf4 g6 e3 Bg7 Nf3 O-O Be2 d6 h3',
        notes: {
          3: 'Black plans to put the bishop on g7 and fight for e5 later.',
          8: 'Against ...g6, the bishop is happiest on e2: it keeps ...Nh5 (hitting your bishop) under control.',
          10: 'h3 gives your bishop a safe hiding square on h2 and stops ...Bg4 or ...Nh5 ideas.',
        },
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
        notes: {
          2: 'The gambit: you challenge Black’s d5 pawn from the side.',
          3: 'Black declines and keeps a strong pawn on d5.',
          6: 'Pin the knight to the queen: it can’t move without exposing the queen.',
          12: 'Keep the pin rather than giving up the bishop.',
          14: 'Release the tension now that ...Bb7 is coming.',
          16: 'Trading bishops leaves Black with a slightly passive position.',
        },
      },
      {
        id: 'qga', name: 'Accepted',
        moves: 'd4 d5 c4 dxc4 e3 Nf6 Bxc4 e6 Nf3 c5 O-O a6',
        notes: {
          3: 'Black takes the pawn. Don’t worry: Black can’t hold on to it.',
          4: 'Opens the way for your bishop to win the pawn back.',
          6: 'Pawn regained, and your bishop sits on an active diagonal.',
          10: 'Castle and get ready for e4 or Qe2 + Rd1.',
        },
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
        notes: {
          1: 'Prepare ...d5 so you can recapture with a pawn.',
          3: 'Challenge the centre straight away.',
          5: 'Give up the centre pawn for quick, easy development.',
          7: 'The point of the Caro-Kann: the bishop comes out before ...e6 shuts it in.',
          9: 'Step back when the knight attacks it; the bishop is safe on g6.',
          11: 'Give the bishop a retreat square on h7 so h4–h5 doesn’t trap it.',
          17: 'Trade off White’s good bishop.',
          19: 'Now open your other bishop and get ready to castle.',
        },
      },
      {
        id: 'caro-advance', name: 'Advance: 3.e5',
        moves: 'e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 Nd7 O-O Ne7',
        notes: {
          5: 'Get the bishop out before playing ...e6.',
          7: 'Now ...e6 is fine: the bishop is already outside the pawn chain.',
          9: 'This knight can go to b6 or support ...c5.',
          11: 'The other knight goes to e7 (not f6, where the e5 pawn is in the way) and can come to f5 or g6.',
        },
      },
      {
        id: 'caro-exchange', name: 'Exchange: 3.exd5',
        moves: 'e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3 Nf6 Bf4 Bg4 Qb3 Qd7',
        notes: {
          5: 'Recapture with the pawn: a symmetrical, healthy centre.',
          7: 'Pressure on d4 straight away.',
          11: 'Develop the bishop actively and pin the knight if it goes to f3.',
          13: 'Protect b7 and connect your pieces. Next: ...e6 and castle.',
        },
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
        notes: {
          3: 'Defend e5 by developing a piece.',
          5: 'Put your bishop on its best diagonal, aiming at f2.',
          7: 'Pressure on e4: White has to keep defending it.',
          9: 'Solid: support e5 and open your light-squared bishop.',
          11: 'King safe. Next: ...a6 and ...Ba7 to keep your bishop from being hit by d4.',
        },
      },
      {
        id: 'e5-ruy', name: 'Against the Ruy Lopez (Spanish)',
        moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3',
        notes: {
          5: 'Ask the bishop what it wants. Bxc6 is no real threat to e5 yet.',
          7: 'Develop with an attack on e4.',
          9: 'Calm and solid: get ready to castle.',
          11: 'Now e4 is defended, so Bxc6 followed by Nxe5 is a real threat — push the bishop away.',
          13: 'Back up e5 and open the c8 bishop.',
        },
      },
      {
        id: 'e5-scotch', name: 'Against the Scotch',
        moves: 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6 e5 Qe7 Qe2 Nd5 c4 Nb6',
        notes: {
          5: 'Take the pawn: you can’t keep a pawn on e5 here.',
          7: 'Develop with an attack on e4.',
          9: 'Take back toward the centre. Your pawns are a little untidy, but you get an open b-file.',
          11: 'Pin the e5 pawn to White’s king: it can’t take your knight, because that would leave the king in check.',
          15: 'The knight retreats to a safe square, still eyeing c4.',
        },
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
        notes: {
          3: 'Decline the gambit and keep your pawn on d5.',
          7: 'Break the pin: once the bishop is on e7, your knight can move freely.',
          9: 'Castle before doing anything else.',
          11: 'Ask the bishop to decide where it goes.',
          13: 'Prepare ...Bb7 to give your light-squared bishop a long diagonal.',
        },
      },
      {
        id: 'qgdb-exchange', name: 'Exchange variation',
        moves: 'd4 d5 c4 e6 cxd5 exd5 Nc3 Nf6 Bg5 c6 e3 Be7 Bd3 O-O',
        notes: {
          5: 'Recapture with the pawn: your light-squared bishop is free now.',
          9: 'Hold d5 firmly with a pawn.',
          13: 'Castle. Your plan: ...Nbd7, ...Re8 and ...Nf8 to defend and regroup.',
        },
      },
      {
        id: 'qgdb-london', name: 'Against the London',
        moves: 'd4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nd2 e6 Ngf3 Bd6 Bg3 O-O Bd3 b6',
        notes: {
          5: 'Hit the centre with the c-pawn — the best way against a London.',
          11: 'Challenge White’s bishop with your own.',
          13: 'Castle first; the bishops can trade whenever.',
          15: 'Prepare ...Bb7 so your light-squared bishop gets into the game.',
        },
      },
    ],
  },
];

export const ALL_LINES = OPENINGS.flatMap(o => o.lines.map(l => ({ ...l, opening: o })));

// What each opening is, before you play it: a sentence or two, its three big
// ideas (each set up on the board with arrows), the plan once the moves run
// out, and one thing to watch for. Shown at the start of Learn (openings.js),
// narrated by the coach. In the coach's voice: plain words, no move notation.
//
// Each idea: { title, text (on screen), say (spoken, short), moves (from the
// start, SAN, the position to show), show (board marks, as in openings-notes.js) }.
// Optional: key (the opening's key square, an idea of its own) and branches
// (what Black might do → the line that handles it, shown as "If Black …").

export const GUIDES = {
  italian: {
    what: 'One of the oldest openings in chess. You take the centre, bring a bishop out to aim at Black’s weakest square, and castle quickly.',
    say: 'The Italian Game. Three big ideas.',
    ideas: [
      { title: 'Take the centre', text: 'Your e-pawn grabs space in the middle and opens lines for your queen and bishop.',
        say: 'One: take the centre with your e-pawn.', moves: 'e4 e5', show: 'e4-d5 e4-f5 *d5 *f5' },
      { title: 'Aim at f7', text: 'The bishop on c4 stares at f7, the square only Black’s king guards. Many quick wins in this opening land there.',
        say: 'Two: aim your bishop at f7, Black’s weak spot.', moves: 'e4 e5 Nf3 Nc6 Bc4', show: 'c4>f7 !f7' },
      { title: 'Build a big centre', text: 'The quiet pawn move to c3 prepares d4, so you get two pawns side by side in the middle.',
        say: 'Three: push c3, then d4, for a big centre.', moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3', show: 'c3-d4 *d4 =e4' },
    ],
    plan: 'Castle, put a rook behind your centre pawns, and keep looking at f7.',
    watch: 'Black often copies you with a bishop on c5, aiming at your f2.',
  },
  london: {
    what: 'A system more than an opening: you set up the same way against almost anything, so there’s very little to memorise.',
    say: 'The London System. The same setup every time.',
    ideas: [
      { title: 'The d-pawn first', text: 'Start with your queen’s pawn. The queen behind it already guards it.',
        say: 'One: start with the d-pawn.', moves: 'd4 d5', show: 'd1+d4 d4-e5 d4-c5' },
      { title: 'Bishop out early', text: 'The London bishop comes out to f4 before your e-pawn moves and locks it in.',
        say: 'Two: get the bishop to f4 before anything else.', moves: 'd4 d5 Bf4', show: 'f4>c7 !c7 *e3' },
      { title: 'The pawn triangle', text: 'Pawns on c3, d4 and e3 make a solid wall that’s very hard to break.',
        say: 'Three: build the pawn triangle on c3, d4 and e3.', moves: 'd4 d5 Bf4 Nf6 e3 e6 Nf3 c5 c3', show: 'c3+d4 e3+d4 =d4 =c3 =e3' },
    ],
    key: { square: 'e5', title: 'The key square: e5', text: 'Don’t let Black push a pawn to e5: that frees their game. Later, put your own knight there, backed up by your pawn, bishop and knight.',
      say: 'The key square is e5. Keep Black’s pawn off it, and later put your knight there.', moves: 'd4 d5 Bf4 Nf6 e3 e6 Nf3', show: 'd4+e5 f4+e5 f3+e5 *e5' },
    branches: [
      { when: 'pushes c5', line: 'london-d5' },
      { when: 'plays g6', line: 'london-kid' },
      { when: 'brings the queen to b6', line: 'london-qb6' },
    ],
    plan: 'Castle, slide the bishop back if Black offers a trade, hop your knight into e5, then push your f-pawn to attack.',
    watch: 'If the queen goes after your b2 pawn early, it may be walking into a trap.',
  },
  qg: {
    what: 'You offer a pawn to pull Black’s centre pawn away. It isn’t a real sacrifice: you almost always get it back.',
    say: 'The Queen’s Gambit. Three big ideas.',
    ideas: [
      { title: 'Challenge d5', text: 'Your c-pawn attacks Black’s pawn on d5. If Black takes it, the centre is yours.',
        say: 'One: attack d5 with your c-pawn.', moves: 'd4 d5 c4', show: 'c4>d5 !d5' },
      { title: 'If Black holds on', text: 'Pile up on d5 and pin the knight that guards it.',
        say: 'Two: if Black holds d5, pile up on it and pin the knight.', moves: 'd4 d5 c4 e6 Nc3 Nf6 Bg5', show: 'g5>f6 c3>d5 !f6 *d8' },
      { title: 'If Black takes', text: 'Open your bishop’s path with e3 and take the pawn back, with the centre to yourself.',
        say: 'Three: if Black takes, win the pawn back with your bishop.', moves: 'd4 d5 c4 dxc4 e3', show: 'f1>c4 !c4' },
    ],
    plan: 'Castle, put your rooks on the open files, and press on Black’s queenside.',
    watch: 'Don’t rush to win the pawn back with your queen. Develop first; it isn’t going anywhere.',
  },
  caro: {
    what: 'A solid defence against the e-pawn. You prepare d5 with your c-pawn, so your centre is backed up and your bishop gets out early.',
    say: 'The Caro-Kann. Three big ideas.',
    ideas: [
      { title: 'Back up d5', text: 'The small move to c6 gets ready to push your d-pawn, with support.',
        say: 'One: c6 gets d5 ready.', moves: 'e4 c6', show: 'c6-d5 *d5' },
      { title: 'Strike the centre', text: 'Now your d-pawn attacks e4, and the c-pawn protects it.',
        say: 'Two: strike at e4 with your d-pawn.', moves: 'e4 c6 d4 d5', show: 'd5>e4 c6+d5 !e4' },
      { title: 'Bishop out first', text: 'Get your light-squared bishop out before your e-pawn locks it in. That’s the big plus of the Caro-Kann.',
        say: 'Three: get your bishop out before e6.', moves: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5', show: 'f5>e4 !e4 *e6' },
    ],
    plan: 'Pawn to e6, knights out, castle. Solid first, then hit back with your c-pawn.',
    watch: 'If White pushes their e-pawn past you, attack their pawn chain from the side with c5.',
  },
  e5: {
    what: 'The classical answer to the e-pawn: meet it with your own and fight for the centre with natural moves.',
    say: 'One e5 for Black. Three big ideas.',
    ideas: [
      { title: 'Meet the centre', text: 'Your e-pawn takes its share of the middle, so White can’t have it all.',
        say: 'One: meet White in the centre.', moves: 'e4 e5', show: 'e5-d4 e5-f4 *e5' },
      { title: 'Defend and develop', text: 'When White attacks e5, guard it with a knight. You defend and bring a piece out in one move.',
        say: 'Two: defend e5 with your knight.', moves: 'e4 e5 Nf3 Nc6', show: 'c6+e5 f3>e5 =e5' },
      { title: 'Bishop out, then castle', text: 'Bring a bishop out, aiming at f2, and castle early. Knights before bishops, king safe soon.',
        say: 'Three: bishop out, then castle.', moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5', show: 'c5>f2 !f2 e8-g8' },
    ],
    plan: 'Back up e5 with your d-pawn, castle, and look for a chance to push d5 later.',
    watch: 'Keep an eye on f7: White’s bishop and queen love to aim there.',
  },
  'qgd-black': {
    what: 'A rock-solid defence to the d-pawn. You hold the centre with your d- and e-pawns and turn down White’s pawn.',
    say: 'The Queen’s Gambit Declined. Three big ideas.',
    ideas: [
      { title: 'Hold the centre', text: 'Put your own d-pawn in the middle, so White’s can’t go any further.',
        say: 'One: hold the centre with your d-pawn.', moves: 'd4 d5', show: 'd5-e4 d5-c4 *d5' },
      { title: 'Turn down the pawn', text: 'When White offers the c-pawn, guard d5 with e6 instead of taking.',
        say: 'Two: guard d5 with e6. Don’t take the pawn.', moves: 'd4 d5 c4 e6', show: 'e6+d5 c4>d5 =d5' },
      { title: 'Unpin and castle', text: 'If White pins your knight, step your bishop in between, then castle.',
        say: 'Three: unpin with the bishop, then castle.', moves: 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7', show: 'e7+f6 =f6 e8-g8' },
    ],
    plan: 'Castle, bring your light-squared bishop out via b7, and free your game with c5 later.',
    watch: 'Your light-squared bishop is the tricky piece. Plan a way out for it early.',
  },
};

/** One sentence on the line you're about to learn. */
export const LINE_INTRO = {
  'italian-giuoco': 'This line is the main Giuoco Piano: you push d4 and fight for the centre straight away.',
  'italian-quiet': 'This line is the calm d3 plan: no early fights, you build up slowly and safely.',
  'london-d5': 'This line is against d5 and c5, the most common way to meet the London.',
  'london-kid': 'This line is against a fianchetto, with Black’s bishop on g7.',
  'london-qb6': 'This line is the trap: Black’s queen goes after your b2 pawn, and gets punished.',
  'qgd': 'This line is when Black declines: you pin, press on d5, and trade into a comfortable game.',
  'qga': 'This line is when Black takes the pawn: you win it back and keep the centre.',
  'caro-classical': 'This line is the classical main line, where your bishop gets chased but stays safe.',
  'caro-advance': 'This line is when White pushes past you and grabs space.',
  'caro-exchange': 'This line is when White trades pawns on d5 for a calm, even game.',
  'e5-italian': 'This line is against the Italian: you keep everything solid.',
  'e5-ruy': 'This line is against the Spanish, the most famous opening of all.',
  'e5-scotch': 'This line is against the Scotch, where White opens the centre at once.',
  'qgdb-main': 'This line is the main line with the pin, met with a solid setup.',
  'qgdb-exchange': 'This line is when White trades on d5, which frees your bishop.',
  'qgdb-london': 'This line is when White plays the London against you: hit the centre early.',
};

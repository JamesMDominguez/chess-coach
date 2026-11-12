// What each opening is, before you play it: a sentence or two, its three big
// ideas (each set up on the board with arrows), the plan once the moves run
// out, and one thing to watch for. Shown at the start of Learn (openings.js),
// narrated by the coach. In the coach's voice: plain words, no move notation.
//
// Each idea: { title, text (on screen), say (spoken, short), why / sayWhy (why it
// works, on screen and spoken), moves (from the start, SAN, the position to show),
// show (board marks, as in openings-notes.js) }.
// planAt: the position the plan leads to (moves from the start) and its marks,
// played out on the board at "After the moves".
// Optional: key (the opening's key square, an idea of its own) and branches
// (what Black might do → the line that handles it, shown as "If Black …").

export const GUIDES = {
  italian: {
    what: 'One of the oldest openings in chess. You take the centre, bring a bishop out to aim at Black’s weakest square, and castle quickly.',
    say: 'The Italian Game. Three big ideas.',
    ideas: [
      { title: 'Take the centre', text: 'Your e-pawn grabs space in the middle and opens lines for your queen and bishop.',
        why: 'Pawns in the middle take squares away from Black’s pieces and give yours room. With e4 played, your bishop and queen can already move.',
        sayWhy: 'It gives your pieces room and takes squares away from Black.',
        say: 'One: take the centre with your e-pawn.', moves: 'e4 e5', show: 'e4-d5 e4-f5 *d5 *f5' },
      { title: 'Aim at f7', text: 'The bishop on c4 stares at f7, right next to Black’s king. Many quick wins in this opening land there.',
        why: 'f7 is guarded only by the king, so it’s the easiest square to attack early. Every extra attacker on it makes Black careful, and careless replies lose a pawn or worse.',
        sayWhy: 'f7 has only the king to guard it, so it’s the easiest target.',
        say: 'Two: aim your bishop at f7, Black’s weak spot.', moves: 'e4 e5 Nf3 Nc6 Bc4', show: 'c4>f7 !f7' },
      { title: 'Build a big centre', text: 'The quiet pawn move to c3 prepares d4, so you get two pawns side by side in the middle.',
        why: 'Two pawns side by side push Black’s pieces back: d4 kicks the bishop on c5, and Black’s knights lose their good squares. Your pieces get the space behind them.',
        sayWhy: 'Two centre pawns push Black’s pieces back and give yours more space.',
        say: 'Three: push c3, then d4, for a big centre.', moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3', show: 'c3-d4 *d4 =e4' },
    ],
    plan: 'Castle, put a rook behind your centre pawns, and keep looking at f7.',
    planAt: { moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O Re1', show: 'e1+e4 c4>f7 =g1 !f7' },   // the plan played out on the board
    watch: 'Black often copies you with a bishop on c5, aiming at your f2.',
  },
  london: {
    what: 'A system more than an opening: you set up the same way against almost anything, so there’s very little to memorise.',
    say: 'The London System. The same setup every time.',
    ideas: [
      { title: 'The d-pawn first', text: 'Start with your queen’s pawn. The queen behind it already guards it.',
        why: 'The queen already protects d4, so it can’t be attacked for free, and it keeps Black’s pieces off e5 and c5.',
        sayWhy: 'It’s safe from move one, and it keeps Black off e5 and c5.',
        say: 'One: start with the d-pawn.', moves: 'd4 d5', show: 'd1+d4 d4-e5 d4-c5' },
      { title: 'Bishop out early', text: 'The London bishop comes out to f4 before your e-pawn moves and locks it in.',
        why: 'Once your e-pawn moves to e3, this bishop is locked behind it for good. Out first, it stays active outside your pawn chain instead of becoming your worst piece.',
        sayWhy: 'Out first, it stays active instead of stuck behind your pawns.',
        say: 'Two: get the bishop to f4 before anything else.', moves: 'd4 d5 Bf4', show: 'f4>c7 !c7 *e3' },
      { title: 'The pawn triangle', text: 'Pawns on c3, d4 and e3 make a solid wall that’s very hard to break.',
        why: 'Each pawn guards another: c3 and e3 both protect d4. Black can’t break your centre with simple attacks, so you can build your attack in peace.',
        sayWhy: 'The pawns protect each other, so your centre can’t be broken easily.',
        say: 'Three: build the pawn triangle on c3, d4 and e3.', moves: 'd4 d5 Bf4 Nf6 e3 e6 Nf3 c5 c3', show: 'c3+d4 e3+d4 =d4 =c3 =e3' },
    ],
    key: { square: 'e5', title: 'The key square: e5', text: 'Keep Black’s pawn off e5. Later, put your own knight there, backed up by your pawn, bishop and knight.',
      why: 'If Black gets a pawn to e5, they free their game and fight for the centre on equal terms. Your knight on e5 does the opposite: no pawn can chase it away, and it eyes f7 and d7.',
      sayWhy: 'Black’s pawn on e5 frees their game. Your knight there is hard to shift.',
      say: 'The key square is e5. Keep Black’s pawn off it, and later put your knight there.', moves: 'd4 d5 Bf4 Nf6 e3 e6 Nf3', show: 'd4+e5 f4+e5 f3+e5 *e5' },
    branches: [
      { when: 'pushes c5', line: 'london-d5' },
      { when: 'plays g6', line: 'london-kid' },
      { when: 'brings the queen to b6', line: 'london-qb6' },
    ],
    plan: 'Castle, slide the bishop back if Black offers a trade, hop your knight into e5, then push your f-pawn to attack.',
    planAt: { moves: 'd4 d5 Bf4 Nf6 e3 e6 Nf3 c5 c3 Nc6 Nbd2 Bd6 Bg3 O-O Bd3 b6 O-O Bb7 Ne5', show: 'e5>f7 e5>c6 f2-f4 *e5' },   // the plan played out on the board
    watch: 'If the queen goes after your b2 pawn early, it may be walking into a trap.',
  },
  qg: {
    what: 'You offer a pawn to pull Black’s centre pawn away. It isn’t a real sacrifice: you almost always get it back.',
    say: 'The Queen’s Gambit. Three big ideas.',
    ideas: [
      { title: 'Challenge d5', text: 'Your c-pawn attacks Black’s pawn on d5. If Black takes it, the centre is yours.',
        why: 'Black’s d-pawn is their main foothold in the centre. You offer a side pawn for it: if Black takes, you get two centre pawns against none.',
        sayWhy: 'You swap a side pawn for Black’s centre pawn.',
        say: 'One: attack d5 with your c-pawn.', moves: 'd4 d5 c4', show: 'c4>d5 !d5' },
      { title: 'If Black holds on', text: 'Pile up on d5 and pin the knight that guards it.',
        why: 'Every piece guarding d5 is tied to it. The pin means the knight can’t move without losing the queen, so d5 has one less real defender.',
        sayWhy: 'Defenders get tied down, and the pin takes one away.',
        say: 'Two: if Black holds d5, pile up on it and pin the knight.', moves: 'd4 d5 c4 e6 Nc3 Nf6 Bg5', show: 'g5>f6 c3>d5 !f6 *d8' },
      { title: 'If Black takes', text: 'Open your bishop’s path with e3 and take the pawn back, with the centre to yourself.',
        why: 'Black spends moves grabbing and holding a pawn while you develop. You win it back with an active bishop and a centre Black can’t match.',
        sayWhy: 'Black spends time on a pawn while you develop and take the centre.',
        say: 'Three: if Black takes, win the pawn back with your bishop.', moves: 'd4 d5 c4 dxc4 e3', show: 'f1>c4 !c4' },
    ],
    plan: 'Castle, put your rooks on the open files, and press on Black’s queenside.',
    planAt: { moves: 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 h6 Bh4 b6 cxd5 Nxd5 Bxe7 Qxe7 Nxd5 exd5 Rc1', show: 'c1>c7 !c7 f1-d3' },   // the plan played out on the board
    watch: 'Don’t rush to win the pawn back with your queen. Develop first; it isn’t going anywhere.',
  },
  caro: {
    what: 'A solid defence against the e-pawn. You prepare d5 with your c-pawn, so your centre is backed up and your bishop gets out early.',
    say: 'The Caro-Kann. Three big ideas.',
    ideas: [
      { title: 'Back up d5', text: 'The small move to c6 gets ready to push your d-pawn, with support.',
        why: 'When d5 comes, it’s protected, so trades in the centre won’t leave you with a weak pawn. And unlike e6, c6 doesn’t block your light-squared bishop.',
        sayWhy: 'd5 will be protected, and your bishop stays free.',
        say: 'One: c6 gets d5 ready.', moves: 'e4 c6', show: 'c6-d5 *d5' },
      { title: 'Strike the centre', text: 'Now your d-pawn attacks e4, and the c-pawn protects it.',
        why: 'White can’t keep both centre pawns for free: they have to defend e4, trade it, or push past. Whichever they choose, you get your share of the middle.',
        sayWhy: 'White has to defend, trade or push, and you get your share of the centre.',
        say: 'Two: strike at e4 with your d-pawn.', moves: 'e4 c6 d4 d5', show: 'd5>e4 c6+d5 !e4' },
      { title: 'Bishop out first', text: 'Get your light-squared bishop out before your e-pawn locks it in. That’s the big plus of the Caro-Kann.',
        why: 'In many defences this bishop is stuck behind its own pawns all game. Getting it out first means every one of your pieces has a job.',
        sayWhy: 'No bad bishop: every piece you have is useful.',
        say: 'Three: get your bishop out before e6.', moves: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5', show: 'f5>e4 !e4 *e6' },
    ],
    plan: 'Pawn to e6, knights out, castle. Solid first, then hit back with your c-pawn.',
    planAt: { moves: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6 Nf3 Nd7 h5 Bh7 Bd3 Bxd3 Qxd3 e6 Bf4 Ngf6 O-O-O Be7', show: 'c6-c5 *c5 c5-d4 e8-g8' },   // the plan played out on the board
    watch: 'If White pushes their e-pawn past you, attack their pawn chain from the side with c5.',
  },
  e5: {
    what: 'The classical answer to the e-pawn: meet it with your own and fight for the centre with natural moves.',
    say: 'One e5 for Black. Three big ideas.',
    ideas: [
      { title: 'Meet the centre', text: 'Your e-pawn takes its share of the middle, so White can’t have it all.',
        why: 'If White gets the centre for free, their pieces take all the good squares. Your pawn on e5 claims half of it and opens lines for your bishop and queen.',
        sayWhy: 'You claim half the centre and open lines for your pieces.',
        say: 'One: meet White in the centre.', moves: 'e4 e5', show: 'e5-d4 e5-f4 *e5' },
      { title: 'Defend and develop', text: 'When White attacks e5, guard it with a knight. You defend and bring a piece out in one move.',
        why: 'One move does two jobs: e5 is safe and a new piece is out. Moves that do two things at once are how you keep up in the opening.',
        sayWhy: 'One move does two jobs.',
        say: 'Two: defend e5 with your knight.', moves: 'e4 e5 Nf3 Nc6', show: 'c6+e5 f3>e5 =e5' },
      { title: 'Bishop out, then castle', text: 'Bring a bishop out, aiming at f2, and castle early. Knights before bishops, king safe soon.',
        why: 'The bishop on c5 points at f2, White’s weak spot, so White has to watch it too. Castling early gets your king away before the centre opens.',
        sayWhy: 'It keeps White busy and gets your king safe before the centre opens.',
        say: 'Three: bishop out, then castle.', moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5', show: 'c5>f2 !f2 e8-g8' },
    ],
    plan: 'Back up e5 with your d-pawn, castle, and look for a chance to push d5 later.',
    planAt: { moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O', show: 'd6+e5 c5>f2 =e5 !f2' },   // the plan played out on the board
    watch: 'Keep an eye on f7: White’s bishop and queen love to aim there.',
  },
  'qgd-black': {
    what: 'A rock-solid defence to the d-pawn. You hold the centre with your d- and e-pawns and turn down White’s pawn.',
    say: 'The Queen’s Gambit Declined. Three big ideas.',
    ideas: [
      { title: 'Hold the centre', text: 'Put your own d-pawn in the middle, so White’s can’t go any further.',
        why: 'A pawn on d5 stops White from simply pushing e4 and taking the whole centre.',
        sayWhy: 'It stops White taking the whole centre.',
        say: 'One: hold the centre with your d-pawn.', moves: 'd4 d5', show: 'd5-e4 d5-c4 *d5' },
      { title: 'Turn down the pawn', text: 'When White offers the c-pawn, guard d5 with e6 instead of taking.',
        why: 'Taking the c-pawn would give up your centre pawn. With e6, d5 stays protected and your position stays solid. The price: your light-squared bishop is shut in for now.',
        sayWhy: 'Your centre stays protected. The price: your bishop is shut in for now.',
        say: 'Two: guard d5 with e6. Don’t take the pawn.', moves: 'd4 d5 c4 e6', show: 'e6+d5 c4>d5 =d5' },
      { title: 'Unpin and castle', text: 'If White pins your knight, step your bishop in between, then castle.',
        why: 'A pinned knight can’t defend properly, so White can pile up on it. With the bishop in between, the knight is free again and your king can castle to safety.',
        sayWhy: 'Your knight is free again and your king gets safe.',
        say: 'Three: unpin with the bishop, then castle.', moves: 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7', show: 'e7+f6 =f6 e8-g8' },
    ],
    plan: 'Castle, bring your light-squared bishop out via b7, and free your game with c5 later.',
    planAt: { moves: 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 h6 Bh4 b6', show: 'c8-b7 c7-c5 *c5' },   // the plan played out on the board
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

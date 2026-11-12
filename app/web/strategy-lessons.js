// A short lesson for each strategy step of the path: what the idea is, three
// key points (each an example position with arrows), and one rule to remember.
// Shown before a step's puzzles the first time, and from the Lesson button after
// (lesson.js). In the coach's voice: plain words, no move notation.
//
// Each point: { title, text (on screen), say (spoken, short), fen, show (board
// marks, as in openings-notes.js: a>b red arrow, a+b green, a-b blue, !s =s *s squares) }.

export const LESSONS = {
  develop: {
    what: 'In the opening, every move should bring a new piece into the game. A piece still at home can’t help you.',
    say: 'Develop your pieces. Three things to know.',
    points: [
      { title: 'Knights and bishops first', text: 'Bring out a knight or a bishop each move, pointing towards the centre.',
        say: 'One: knights and bishops first.', fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3', show: 'f1-c4 b1-c3 *c4 *c3' },
      { title: 'Castle early', text: 'Once the pieces between your king and rook are out, castle. Your king is safe and your rook joins the game.',
        say: 'Two: castle early.', fen: 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w KQkq - 1 5', show: 'e1-g1 *g1' },
      { title: 'Wake up the sleepers', text: 'Look for pieces still on their starting squares: those are the ones to move next. Here, the knight on b1 and the bishop on c1.',
        say: 'Three: move the pieces still at home.', fen: 'r1bq1rk1/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQ1RK1 w - - 3 6', show: '!b1 !c1' },
    ],
    rule: 'Every opening move: bring a new piece out, then castle.',
  },
  centre: {
    what: 'The four middle squares matter most. Pawns and pieces there control the board and give your army room to move.',
    say: 'Take the centre. Three things to know.',
    points: [
      { title: 'The four key squares', text: 'd4, e4, d5 and e5. Whoever controls them usually controls the game.',
        say: 'One: these four squares matter most.', fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', show: '*d4 *e4 *d5 *e5' },
      { title: 'Pawns side by side', text: 'Two pawns side by side in the middle cover four squares in your opponent’s half.',
        say: 'Two: two centre pawns side by side are strong.', fen: 'rnbqkbnr/pppp1ppp/4p3/8/3PP3/8/PPP2PPP/RNBQKBNR b KQkq - 0 2', show: 'd4-e5 d4-c5 e4-d5 e4-f5 =d4 =e4' },
      { title: 'Point pieces at the middle', text: 'Knights on c3 and f3 aim at the centre. A knight on the edge of the board sees only half as much.',
        say: 'Three: point your pieces at the centre.', fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p3/4P3/2N2N2/PPPP1PPP/R1BQKB1R w KQkq - 4 4', show: 'f3>e5 c3-d5 !e5' },
    ],
    rule: 'Take the middle with pawns first, then point your pieces at it.',
  },
  activate: {
    what: 'When there’s no tactic, find your worst piece, the one doing the least, and give it a better job.',
    say: 'Improve your worst piece. Three things to know.',
    points: [
      { title: 'Find the worst piece', text: 'Ask which piece reaches the fewest squares. Here the knight on c3 just bumps into the pawn on d5.',
        say: 'One: find the piece doing the least.', fen: 'r4rk1/pp3ppp/2p5/3p4/3P4/2N1P3/PP3PPP/R4RK1 w - - 0 15', show: '!c3 *d5' },
      { title: 'Give it a better square', text: 'The knight can go to e2 and then f4, where it reaches more squares and presses on d5. Two moves is fine.',
        say: 'Two: find it a better square, even if it takes two moves.', fen: 'r4rk1/pp3ppp/2p5/3p4/3P4/2N1P3/PP3PPP/R4RK1 w - - 0 15', show: 'c3-e2 e2-f4 *f4' },
      { title: 'Bishops blocked by pawns', text: 'A bishop stuck behind its own pawns, on the same colour squares, is a bad bishop. Free it, or trade it off.',
        say: 'Three: a bishop blocked by its own pawns needs a new job.', fen: '6k1/5ppp/4p3/3pP3/3P4/2B5/5PPP/6K1 w - - 0 30', show: '!c3 *d4 *e5' },
    ],
    rule: 'No tactic? Improve your worst piece.',
  },
  files: {
    what: 'Rooks are strongest on open files, the columns with no pawns, where they can push into your opponent’s camp.',
    say: 'Rooks on open files. Three things to know.',
    points: [
      { title: 'Find the open file', text: 'The d-file has no pawns on it at all. That’s where the rooks belong.',
        say: 'One: find the file with no pawns.', fen: '3r2k1/pp3ppp/8/8/8/8/PP3PPP/R5K1 w - - 0 20', show: '*d2 *d3 *d4 *d5 *d6 *d7' },
      { title: 'Get there first', text: 'Black’s rook already eyes the file. Put yours on it too, so Black can’t take it over.',
        say: 'Two: get your rook there before your opponent does.', fen: '3r2k1/pp3ppp/8/8/8/8/PP3PPP/R5K1 w - - 0 20', show: 'a1-d1 d8>d1 *d1' },
      { title: 'The seventh rank', text: 'A rook on the seventh rank attacks pawns from the side and pins the king to the back row.',
        say: 'Three: aim for the seventh rank.', fen: '6k1/pp1R1ppp/8/8/8/8/5PPP/6K1 b - - 0 25', show: 'd7>b7 d7>f7 !b7 !f7' },
    ],
    rule: 'Rooks belong on open files, then on the seventh rank.',
  },
  trade: {
    what: 'When you’re ahead in material, trade pieces. Every trade makes your extra material count for more.',
    say: 'Trade when you’re ahead. Three things to know.',
    points: [
      { title: 'Count first', text: 'Count the material. Here White has an extra rook.',
        say: 'One: count. Are you ahead?', fen: '3r2k1/5ppp/8/8/8/8/1R3PPP/3R2K1 w - - 0 30', show: '=b2' },
      { title: 'Offer trades', text: 'Line your pieces up against theirs. After the rooks swap, your extra rook faces nothing.',
        say: 'Two: when you’re ahead, offer trades.', fen: '3r2k1/5ppp/8/8/8/8/1R3PPP/3R2K1 w - - 0 30', show: 'd1>d8 d8>d1' },
      { title: 'Pieces, not pawns', text: 'Keep your pawns: in the endgame they can become queens. Trade the pieces instead.',
        say: 'Three: trade pieces, keep your pawns.', fen: '6k1/5ppp/8/8/8/8/1R3PPP/6K1 w - - 0 31', show: '=f2 =g2 =h2' },
    ],
    rule: 'Ahead? Trade pieces. Behind? Avoid trades.',
  },
  plan: {
    what: 'Some positions have no tactic and no single idea. Then you look at the whole board and choose a plan.',
    say: 'Find a good plan. Three questions to ask.',
    points: [
      { title: 'What do they want?', text: 'First, your opponent’s idea. Here Black’s bishop aims at f2, next to your king.',
        say: 'One: what does your opponent want?', fen: 'r1bq1rk1/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQ1RK1 w - - 4 6', show: 'c5>f2 !f2' },
      { title: 'What’s doing nothing?', text: 'Then look for your pieces doing nothing. Here the knight on b1 and the bishop on c1 are still at home.',
        say: 'Two: which of your pieces are doing nothing?', fen: 'r1bq1rk1/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQ1RK1 w - - 4 6', show: '!b1 !c1' },
      { title: 'Make the move count', text: 'Choose a move that improves something: the knight to d2, the bishop to g5, or a pawn to c3 to prepare d4.',
        say: 'Three: pick a move that makes something better.', fen: 'r1bq1rk1/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQ1RK1 w - - 4 6', show: 'b1-d2 c1-g5 c2-c3' },
    ],
    rule: 'No tactic? Make every move do something useful.',
  },
  basicmate: {
    what: 'With a queen or a rook against a lone king, push the king to the edge, bring your own king up, then mate.',
    say: 'Basic checkmates. Three steps.',
    points: [
      { title: 'Box the king in', text: 'Your rook cuts off a whole row. The king can’t cross it.',
        say: 'One: cut the king off with your rook.', fen: '8/8/3k4/R7/8/8/8/4K3 b - - 0 1', show: 'a5-h5 *d5 *e5 *c5' },
      { title: 'Bring your king', text: 'A rook can’t mate on its own. Walk your king up to help it.',
        say: 'Two: bring your king up to help.', fen: '3k4/8/8/R7/8/8/8/4K3 w - - 0 1', show: 'e1-e4 e4-d6 *d6' },
      { title: 'Mate on the edge', text: 'With the kings face to face, the rook checks along the edge: checkmate.',
        say: 'Three: kings face to face, then the rook checks on the edge.', fen: '3k4/8/3K4/8/8/8/8/R7 w - - 0 1', show: 'a1-a8 *a8 !d8' },
    ],
    rule: 'Edge, king up, mate. Leave the king a move until the mate, or it’s stalemate.',
  },
  kpawn: {
    what: 'With a king and a pawn against a king, your king leads the way. Get it in front of the pawn.',
    say: 'King and pawn endings. Three things to know.',
    points: [
      { title: 'King in front', text: 'Walk your king up in front of the pawn, not behind it.',
        say: 'One: king in front of the pawn.', fen: '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1', show: 'e1-d3 d3-e4 *e4' },
      { title: 'The opposition', text: 'Kings facing each other with one square between: the side that doesn’t have to move wins the standoff.',
        say: 'Two: kings facing, one square apart. Whoever doesn’t have to move wins.', fen: '4k3/8/4K3/4P3/8/8/8/8 b - - 0 1', show: '*e7 =e6' },
      { title: 'Push when it’s safe', text: 'Keep your king ahead of the pawn, and push only when your king guards the square in front.',
        say: 'Three: push only when your king guards the way.', fen: '4k3/8/4K3/4P3/8/8/8/8 w - - 0 1', show: 'e6-d6 *d6' },
    ],
    rule: 'King first, pawn second.',
  },
};

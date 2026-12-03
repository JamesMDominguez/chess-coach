# Chess Coach

A desktop app for getting better at chess, built like Photo Studio:
a Python server (`app/server.py`, standard library only), plain JS pages
(`app/web/`), a few React pieces on the @ezinputs/ui kit (`app/web/react/`,
built into `app/web/dist/` by `npm run build`) and a small Swift Mac app
(`desktop/`).

- **Play** the computer at your level (9 levels). The coach checks every move,
  pauses on mistakes and explains why, with take-backs and hints.
- **Puzzles** are made from your own mistakes (coach games and imported
  Chess.com games) and come back on a spaced schedule (1, 3, 7, 14, 30, 60 days).
- **Openings**: learn and drill a starter repertoire (Italian, London,
  Queen's Gambit; Caro-Kann, 1…e5, QGD as Black).

## Run it

    npm install && npm run build               # the React pieces (once, and after changing app/web/react)
    open desktop/build/"Chess Coach.app"      # after desktop/build.sh
    # or: /usr/bin/python3 app/server.py   → http://127.0.0.1:8772/

Data: `~/Library/Application Support/Chess Coach/coach.db` (SQLite).
Log: `~/Library/Logs/Chess Coach/server.log`.
Test copy: `CHESS_COACH_PORT=8790 CHESS_COACH_DATA=/some/folder python3 app/server.py`.

Engine: Stockfish 19 at `app/engine/stockfish` (GPL v3, see
`app/engine/STOCKFISH-COPYING.txt`); download `stockfish-macos-universal.tar.gz`
from the official releases if it's missing.

Rules check: `node` can run perft against `app/web/chess.js` (all standard
perft positions pass).

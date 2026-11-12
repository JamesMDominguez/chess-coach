# Chess Coach — handoff

Paste this into a new chat to pick up where we left off:

> Continue work on my Chess Coach Mac app at `~/Desktop/Chess Coach`. Read `HANDOFF.md` first.

Last commit: see `git log -1` (updated 2026-11-11). The working tree is clean. There's no git remote, so don't push unless asked.

**Where we left off:** the user is refining the UI page by page, modelling it on their own app at ezinputs.com (admin Home): a page title with an icon tile, a tinted "needs your attention" card at the top, serif section headings with "See all ›", rows as soft cards (icon circle, title + line under it, status pill on the right, › chevron), and "See all" opening a searchable modal. The last change was Openings Learn as guided play (you move your side, the computer replies). Expect more refinement requests; check each page at the user's window size (about 1000×650 CSS px) in light and dark.

## What the app is
A desktop chess trainer for a casual player (800–1400) who plays on Chess.com. It's built like the user's Photo Studio app and matches its look (M3 tokens, top bar, rail with a sliding tab, serif italic headings, amber).

- **Play the coach:** Stockfish at a chosen level. Includes try-it-yourself on mistakes, Resign / Take back / Hint under the move list, and a game review (summary, eval graph, key moments).
- **Puzzles:** made from your own mistakes (coach games and imported Chess.com games), plus 1,800 Lichess puzzles.
  - Every puzzle teaches a concept: free piece, save your piece, stop the threat, fork, pin, mate, win material, plan.
  - A wrong try is explained ("why not"); Space tries again, H gives a hint, S shows what happens.
  - Hints are a ladder (`hintQuestion` in `coach.js`): a question first (free, no XP cost), then the idea, then the piece. In games: question, piece, arrow. Each rung is spoken. Walk-throughs ("Walk me through it", "Play through the line") are narrated: `walk()` gives each step a spoken `say`, and `narrate()` in `speech.js` resolves when a line ends, so the board moves with the voice. The app decides the rung, so any future voice model should only be given the current rung, never the answer.
  - In games, a good move that follows a strategy idea gets a word of praise on its card with "Practise this idea" (`notePraise` in `play.js`, at most twice per idea per game).
  - The Puzzles page: icon-tile title, a banner (`pathBannerHTML` in `lessons.js`: the step you're on, its level, how close the next is, Continue, and "N due · Solve 10 ›"), then only the skill path (the browse-all catalog was removed; `#puzzles/all` goes to the path). Due puzzles start from Today's plan (`#puzzles/solve`, sittings of 10). Chess.com import lives in Settings (`chesscom.js`). The path: 15 steps in two parts with 5 levels each, levels at 1/3/6/10/15 right-first-time solves. Part 1, Tactics: free piece, save, threat, fork, pin, mate, win. Part 2, Strategy (`strategy.js`): develop, centre, worst piece, open files, trade when ahead, find a good plan (your own quiet-move mistakes), basic checkmates, king and pawn endings. Each part opens at its own first step.
  - Each strategy step has a lesson (`strategy-lessons.js`: what the idea is, three points each with an example position and arrows, a rule to remember), run by `lesson.js` (`runLesson`): narrated, the board follows, points clickable, Start puzzles or Enter. It shows the first time you open a step (remembered in localStorage `cc-lessons-seen`) and from the Lesson button in the puzzle top bar. Lesson arrows are checked like the opening notes.
  - Strategy puzzles show the idea on the board (`strategyVisuals`: pieces at home, centre squares, open files) and afterwards what changed (`strategyAfter`: green dots on squares the piece now reaches); each explanation compares the best idea move with the strongest move that ignores it (`tempt`/`drop`, "X looks natural too, but…"). Your own quiet mistakes whose best move follows an idea are filed under that step (labels v2); missed strategy positions join your puzzles (source `strategy`). Picks are varied (`varied()` in `server.py`: wider pool, unseen first, never the same answer twice in a sitting).
  - Strategy positions come from `app/tools/make_strategy.mjs` (Node, uses `web/chess.js`, `web/strategy.js` and Stockfish) → `app/data/strategy_library.jsonl`, loaded into the `library` table (themes `strategy …`, accepted moves in the `extra` column). Quiet positions: engine games from the opening lines (some start a piece up, for trading), kept when a move following the idea (`ideaOf`) is among the best; every move on the `good` list counts, and any other move is checked by the engine (`close_to_best` in `server.py`, 4 points of winning chances). Endgames are random positions the engine confirms are won; you play them out against the engine (`startPlay` / `checkPlay` in `puzzles.js`), and a slip, stalemate or running out of moves shows why, with Space to take it back. `--only quiet|endgames` remakes one half; `--minutes N` stops the quiet search after N minutes and keeps what it found (it only writes at the end). The current file: ~30 per idea where the strict rule allowed, thin steps (centre, trade) topped up to 20 from the earlier looser set (`git show 71f1150:app/data/strategy_library.jsonl`), 40 basic mates, 40 king and pawn endings.
  - The path (`pathHTML` in `lessons.js`, drawn by `renderPath` in `puzzles.js`) is a snake like a game level map: one row per idea (its hex medallion, then 5 level coins), rows alternating direction with U-turns, a Path master reward at the end. Any coin or medallion of an open idea starts `#puzzles/path/<key>`; locked ones say why. Old step-page links (`#puzzles/lesson/<key>`) go to the path.
- **Openings trainer:** lines with spaced repetition (Leitner boxes 0,1,3,7,14,30,60 days). The page: an icon-tile title, a banner like Puzzles' (`openingsBanner`: the next line's opening medallion, "Next up: …", Learn; or Review when lines are due), then the repertoire as a snake (a medallion per opening, a coin per line: silver new, amber learning, gold known at box 3+, a play button when due). The opening cards grid was removed (the road shows each opening once).
  - **Learn** opens on the opening's guide (`opening-guides.js`, `startIntro` / `tourIntro` / `renderIntro` in `openings.js`): what it is, a sentence on this line (`LINE_INTRO`), its three big ideas set up on the board with arrows one by one, and the plan afterwards with one watch-out. The coach narrates it and the board follows; an idea row can be clicked to see it again; Start playing (or Enter) goes on to the moves. Guide arrows are checked like the notes (moves legal, red/green arrows really attack/defend). A guide can also have a `key` square (its own stop on the board, e.g. the London's e5) and `branches` ("If Black… pushes c5 / plays g6 / brings the queen to b6", chips linking to the line for each). All six openings have them now (the row reads "If White…" for the Black openings), and each opening has a trap line checked with Stockfish: the Fried Liver, the b5 pawn-grab (Queen's Gambit), the queen raid on b2 (London), the Qe2 / Nd6 mate to avoid (Caro-Kann), the early queen (1…e5) and the Elephant Trap (QGD). 26 lines in all. The London notes also name its habits (the pawn pyramid, the slide-back). Lessons from good teaching (a GothamChess London video the user shared): organise by what the opponent does, name a key square and techniques, explain move-order whys, include a trap, show the plan as moves. Use the ideas in our own words; never copy lines.
  - **Learn** is guided play (`startLearn` / `learnMove` / `learnReply` / `learnBack` in `openings.js`): on your turn an arrow and "Your move: knight to f3"; you play it on the board (a wrong move flashes and says what to play); its note is shown and read, `narrate()` waits for it, then the computer's reply comes with its own note. The card keeps the last two notes; Back (← key) returns to your previous move; Restart; "Drill it" at the end. Learn saves nothing; **Drill** (play from memory) records progress.
- **Today** (`home.js`): icon-tile title; a tinted plan card (`planCard`): the goal ring, "Good afternoon. Here's your plan", goal and streak, "10 of 25 badges ›", and a row per step (puzzles, openings, a game) that ticks off with a Done pill once done today (`/api/home` returns `today`, practice counts since local midnight); the next step is outlined. Below, two level columns: How you're doing (accuracy, common mistakes as rows) | Recent games (3 rows) over a compact This week chart. Both sections have "See all" (`listModal` in `modal.js`).
- **Gamification:** XP, a daily goal (20/50/100), a streak with freezes (1 per 7 goal days, max 2), and Daily practice. A puzzle sitting is 10 puzzles with Keep going; the Learn icon shows 99+ at most.
- **Badges:** 24 milestones (`BADGES` in `server.py`), worked out from existing data, stored in the `badges` table. Every XP `state` carries `new_badges`; `announceBadges` in `app.js` shows a snackbar and posts `/api/badges/seen`. There's a link on Today's plan card and a full shelf at `#home/badges`.
- **The ladder:** on the Play page under New game. A rung is cleared by beating that level or any level above it (`ladder_state` in `server.py`, `GET /api/ladder`). Challenge starts a game at the next rung; a new rung gives +50 XP and a note in the game review.

- **Learn tab:** Puzzles and Openings share one rail item, Learn. Their main pages show a Puzzles | Openings switch in the top bar's middle (`learnSwitch` in `app.js`), and the rail item reopens the last one used. The `#puzzles` and `#openings` routes are unchanged.

## How it's built
- `app/server.py` is Python 3.9 standard library only.
  - It serves on port **8772**.
  - Data lives in SQLite at `~/Library/Application Support/Chess Coach/coach.db`.
  - It wraps Stockfish 19 at `app/engine/stockfish`, which is git-ignored and downloaded with the user's approval.
- `app/web/` holds plain ES modules with no build step:
  - `app.js`: router with view transitions, top bar, XP toasts
  - `chess.js`: the **only** place chess rules live (perft-tested); the server never parses moves, so pages send FENs and UCI moves
  - `coach.js`: explanations, `whyNot`, `walk`, puzzle concepts, `libraryConcept` / `defendKind`
  - `puzzles.js`: hub, sessions, path steps, daily practice
  - `lessons.js`: the skill path (`pathState(mk, lib)`, `pathHTML`, `pathProgressHTML`)
  - `openings-notes.js`: a plain-words note for every move of every opening line, with board marks (`a>b` red arrow, `a+b` green, `a-b` blue, `!s` / `=s` / `*s` squares). Learn and Drill show them; keep one note per move.
  - `opening-art.js`: each opening's emblem (`o-*` icons in `icons.js`); `openingBanner` draws its card (app card, emblem as amber line art) on the Openings page and at the top of a line
  - `speech.js`: read-aloud. A speaker button on every explanation (coach cards, opening notes); Auto-read is on by default (Settings can turn it off). In the Mac app the Swift wrapper speaks with AVSpeechSynthesizer (messages `speak`, `stopSpeaking`, `voices`; free, offline; Premium voices are downloaded in System Settings › Accessibility › Spoken Content); in a browser, `speechSynthesis`. Settings keys `speech_auto`, `speech_voice`, `speech_rate`.
  - Kokoro (AI voice, free and offline): `app/tools/install_kokoro.sh` sets up `app/voice/` (git-ignored: a private Python 3.12 via uv, kokoro-onnx, the 326 MB model). `app/voice_worker.py` runs in that Python; the server keeps it running (`Voice`, `GET /api/voice`, `POST /api/speak` → WAV) and warms it up at start. The page plays it a sentence at a time; voice ids `kokoro:af_heart` etc. Speed: the server keeps the last 300 clips (`SPOKEN`), and the page keeps the last 60 and makes lines ahead with `prefetch` (the next opening move; a puzzle's "solved" line and the next puzzle's prompt). The top bar's speaker button toggles Auto-read (`speech_auto`). If it's missing, the Mac voices are used.
  - `opening-guides.js` (each opening's guide before Learn), `strategy-lessons.js` + `lesson.js` (a step's lesson before its puzzles)
  - `snake.js`: the snake road and hex medallions shared by Puzzles' path and Openings' repertoire
  - `strategy.js`: the strategy ideas, `ideaOf`, explanations, board pictures, praise
  - `chesscom.js` (Chess.com import, in Settings), `modal.js` (See all lists), `play.js`, `openings.js`, `home.js`, `board.js`, `sounds.js`, `icons.js`, `dropdown.js`, `settings.js`, `style.css`
- The icon is one drawing, `app/web/logo.svg` (a dark knight in a cream speech bubble on an amber tile): the top bar and favicon use it, and `desktop/make_icon.py` turns it into the Mac icon with `sips`. Change the SVG, then rebuild the app.
- `desktop/` holds the Swift WKWebView wrapper.
  - `desktop/build.sh` builds `desktop/build/Chess Coach.app` (bundle id `coach.chess.mac`).
  - The app starts the server itself.
- Lichess library:
  - `app/data/lichess_library.jsonl` holds the puzzles: CC0, 300 per concept, rated 600–1600.
  - `app/tools/filter_lichess.py` regenerates it.
  - The server loads it into the `library` table on first run.
  - Endpoints:
    - `GET /api/library/pick?concept=&n=`: picks puzzles about 40 above your rating for that step
    - `GET /api/library/progress`: includes `ratings`, your rating per step (`step_ratings`: Elo from first tries, starts at 700, K 48 then 28)
    - `POST /api/library/<id>/answer`: a missed puzzle is added to your own puzzles with source `lichess`

## Working rules (from the user)
- Commit after each change, with the Claude co-author line. Don't push.
- Test against a **copy** of the data on another port, never the user's real DB:
  `CHESS_COACH_DATA=<scratch>/data CHESS_COACH_PORT=8790 python3 app/server.py`.
  Point the browser back at 8772 afterwards (a tab left on a stopped test server looks "stuck").
- After server changes, restart the real server by killing the PID on port 8772 (`lsof -ti tcp:8772 -sTCP:LISTEN`); the app restarts it.
  **Never** `pkill -f server.py`, because that would also kill Photo Studio.
- The coach's voice (written to be read aloud): conversational, second person, short sentences. Puzzles ask a question first and name the pattern after ("That's a fork: …"). Mistakes go: how the position changed → what went wrong → "Instead, …" → one rule to remember (`RULES` in `coach.js`). Vary wording with `pick(options, seed)` (seeded by the position, so a card doesn't change on redraw). The voice doesn't read the card: each card carries its own short spoken line in `data-say` (puzzles: `spokenFor` in `puzzles.js`; games: `explain().say`; wrong tries: `whyNot().say`; openings: the third item of each note in `openings-notes.js`). Mark on-screen-only bits `no-say`.
- Explanations should be plain words, not move notation. Keep secondary text readable and explanations visual (arrows and marks on the board).
- Keep the UI in step with Photo Studio (`style.css` begins with its token block).
- Use line icons from `icons.js` (`ic('name')`), not emoji. Concept icons are `c-<concept>`. Icons are two-tone: a new icon with a main shape also gets an entry in `D` (that shape, tinted under the line by `svg.i .duo`); pure-stroke icons (arrows, ticks) get none. Hand-written SVGs (the rail, theme icons) use `<path class="duo">` the same way. Locked badges and path stops drop the tint. Small details (a pawn, a clock face, a gate, jewels) go in `S` and are drawn solid. Keep at least ~3 units between parallel lines on the 24 grid: icons show at 34px in medals, where closer lines blur together.

## UI building blocks (style.css)
- `.page-title` + `.title-tile` (icon tile beside a page's h1), `.attention` (tinted top card) with `.attention-head`, `.path-banner` (+ `.path-banner-kicker`, `.path-banner-go`), `.rows` / `.row-card` (`rowCard()` in `home.js`), `.pill` (won/lost/draw), `.see-all`, `.section-head`, `.list-modal` (`modal.js`), `.path-head` (heading + bar + level pill).
- Board glows and arrows were redesigned in another session (commits 04fcb34, e8e10be, 1848889): flat tints with inset rings, smooth arrows outlined at the starting piece.

## Ideas suggested but not started
- Strategy: lessons for the tactics steps too (same `lesson.js`, from `CONCEPTS` lessons); endgame method pictures (the king's shrinking box, key squares) and easiest-first drill order; plans longer than one move; more ideas (king's pawn shield, queen out early, same piece twice, knight outposts).
- Play and Settings headings don't have the icon tile yet.
- Gamification: reminder notifications.

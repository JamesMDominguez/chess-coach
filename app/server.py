"""Chess Coach: a local server for the coach pages, backed by Stockfish.

    /usr/bin/python3 server.py          # serves http://127.0.0.1:8772/

The chess rules live in web/chess.js (the pages work out FENs and legal moves);
this server runs the engine, judges moves, keeps your puzzles and progress in
SQLite and fetches your Chess.com games. Python 3.9 standard library only.
"""
import json
import random
import math
import os
import queue
import re
import sqlite3
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import OrderedDict
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HERE = Path(__file__).resolve().parent
WEB = HERE / "web"
STOCKFISH = Path(os.environ.get("CHESS_COACH_ENGINE", HERE / "engine" / "stockfish"))
PORT = int(os.environ.get("CHESS_COACH_PORT", "8772"))
DATA = Path(os.environ.get("CHESS_COACH_DATA", Path.home() / "Library" / "Application Support" / "Chess Coach"))
DB_PATH = DATA / "coach.db"
VERSION = "1.0"

# ---------------------------------------------------------------- the engine


class Engine:
    """One Stockfish process, used by one caller at a time."""

    def __init__(self, name):
        self.name = name
        self.lock = threading.Lock()
        self.proc = None
        self.options = {}

    def _start(self):
        self.proc = subprocess.Popen(
            [str(STOCKFISH)], stdin=subprocess.PIPE, stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL, text=True, bufsize=1)
        self.options = {}
        self._send("uci")
        self._wait("uciok")
        self._set("Threads", 1)
        self._set("Hash", 32)
        self._ready()

    def _send(self, line):
        self.proc.stdin.write(line + "\n")
        self.proc.stdin.flush()

    def _wait(self, prefix):
        while True:
            line = self.proc.stdout.readline()
            if not line:
                raise RuntimeError("Stockfish stopped")
            if line.startswith(prefix):
                return line.strip()

    def _ready(self):
        self._send("isready")
        self._wait("readyok")

    def _set(self, name, value):
        value = str(value).lower() if isinstance(value, bool) else str(value)
        if self.options.get(name) != value:
            self._send("setoption name %s value %s" % (name, value))
            self.options[name] = value

    def _run(self, fn):
        with self.lock:
            for attempt in (1, 2):
                try:
                    if self.proc is None or self.proc.poll() is not None:
                        self._start()
                    return fn()
                except (RuntimeError, BrokenPipeError, OSError):
                    self.proc = None
                    if attempt == 2:
                        raise

    @staticmethod
    def _position(fen, moves):
        cmd = "position fen " + fen
        if moves:
            cmd += " moves " + " ".join(moves)
        return cmd

    def analyse(self, fen, depth=14, movetime=800, multipv=1, moves=None):
        """[{score: {cp|mate}, pv: [uci...], depth}] best first, from the side to move."""
        def go():
            self._set("UCI_LimitStrength", False)
            self._set("Skill Level", 20)
            self._set("MultiPV", multipv)
            self._ready()
            self._send(self._position(fen, moves))
            self._send("go depth %d movetime %d" % (depth, movetime))
            lines = {}
            while True:
                line = self.proc.stdout.readline()
                if not line:
                    raise RuntimeError("Stockfish stopped")
                if line.startswith("bestmove"):
                    break
                if not line.startswith("info") or " pv " not in line or "bound" in line:
                    continue
                t = line.split()
                k = int(t[t.index("multipv") + 1]) if "multipv" in t else 1
                i = t.index("score")
                score = {t[i + 1]: int(t[i + 2])}
                pv = t[t.index("pv") + 1:]
                lines[k] = {"score": score, "pv": pv, "depth": int(t[t.index("depth") + 1])}
            if not lines:   # no legal moves: mated or stalemated
                return []
            return [lines[k] for k in sorted(lines)]
        return self._run(go)

    def play(self, fen, level, moves=None):
        cfg = LEVELS[max(1, min(len(LEVELS), int(level))) - 1]

        def go():
            self._set("MultiPV", 1)
            if cfg.get("elo"):
                self._set("UCI_LimitStrength", True)
                self._set("UCI_Elo", cfg["elo"])
                self._set("Skill Level", 20)
            else:
                self._set("UCI_LimitStrength", False)
                self._set("Skill Level", cfg["skill"])
            self._ready()
            self._send(self._position(fen, moves))
            self._send("go depth %d movetime %d" % (cfg["depth"], cfg["time"]))
            best = self._wait("bestmove").split()
            return best[1] if len(best) > 1 and best[1] != "(none)" else None
        return self._run(go)


# Opponent strengths. The ratings are rough guides, not exact.
LEVELS = [
    {"name": "Level 1", "rating": "~400", "skill": 0, "depth": 1, "time": 50},
    {"name": "Level 2", "rating": "~600", "skill": 1, "depth": 2, "time": 80},
    {"name": "Level 3", "rating": "~800", "skill": 3, "depth": 3, "time": 120},
    {"name": "Level 4", "rating": "~1000", "skill": 5, "depth": 5, "time": 200},
    {"name": "Level 5", "rating": "~1200", "skill": 7, "depth": 7, "time": 300},
    {"name": "Level 6", "rating": "~1400", "elo": 1400, "depth": 12, "time": 400},
    {"name": "Level 7", "rating": "~1600", "elo": 1600, "depth": 14, "time": 500},
    {"name": "Level 8", "rating": "~1800", "elo": 1800, "depth": 16, "time": 600},
    {"name": "Level 9", "rating": "~2100", "elo": 2100, "depth": 18, "time": 800},
]

coach = Engine("coach")          # judging your moves, hints, puzzle answers
player = Engine("player")        # the opponent
background = Engine("import")    # analysing imported games

_cache = OrderedDict()
_cache_lock = threading.Lock()


def analyse_cached(fen, depth=14, movetime=800, engine=coach):
    key = (fen, depth)
    with _cache_lock:
        if key in _cache:
            _cache.move_to_end(key)
            return _cache[key]
    lines = engine.analyse(fen, depth=depth, movetime=movetime)
    with _cache_lock:
        _cache[key] = lines
        while len(_cache) > 2000:
            _cache.popitem(last=False)
    return lines


def win_chance(score):
    """Winning chances 0..100 for the side the score belongs to."""
    if score is None:
        return 50.0
    if "mate" in score:
        return 100.0 if score["mate"] > 0 else 0.0
    return 50 + 50 * (2 / (1 + math.exp(-0.00368208 * score["cp"])) - 1)


def flip(score):
    if score is None:
        return None
    return {k: -v for k, v in score.items()}


def top_score(lines):
    """Score of the side to move; [] means it has no moves (mated / stalemate)."""
    return lines[0]["score"] if lines else None


def judge(fen_before, uci, fen_after, depth=14, movetime=800, engine=coach, mated_after=False):
    """How good was `uci` in `fen_before`? Scores are from the mover's side."""
    before = analyse_cached(fen_before, depth, movetime, engine)
    if not before:
        return None
    best = before[0]
    if mated_after:
        after_score = {"mate": 1}
        reply_pv = []
    else:
        after = analyse_cached(fen_after, depth, movetime, engine)
        after_score = flip(top_score(after)) if after else {"cp": 0}   # stalemate = draw
        reply_pv = after[0]["pv"] if after else []
    wb, wa = win_chance(best["score"]), win_chance(after_score)
    if uci == best["pv"][0]:
        wa = max(wa, wb)
    drop = max(0.0, wb - wa)
    kind = "good"
    if uci == best["pv"][0]:
        kind = "best"
    elif drop >= 15:
        kind = "blunder"
    elif drop >= 10:
        kind = "mistake"
    elif drop >= 5:
        kind = "inaccuracy"
    # A missed short mate is always worth knowing about.
    bm = best["score"].get("mate")
    if bm is not None and 0 < bm <= 3 and not (after_score.get("mate", 0) > 0) and kind in ("good", "inaccuracy"):
        kind = "mistake"
    # Still completely winning, or already lost: don't make a fuss.
    if kind in ("blunder", "mistake") and wa >= 92:
        kind = "inaccuracy"
    if wb <= 8 and kind in ("blunder", "mistake"):
        kind = "inaccuracy"
    return {
        "kind": kind, "drop": round(drop, 1),
        "before": best["score"], "after": after_score,
        "win_before": round(wb, 1), "win_after": round(wa, 1),
        "best_uci": best["pv"][0], "best_pv": best["pv"][:8], "reply_pv": reply_pv[:8],
    }


# ---------------------------------------------------------------- storage

SCHEMA = """
create table if not exists settings (key text primary key, value text);
create table if not exists games (
  id integer primary key, source text, url text unique, played_at real,
  white text, black text, user_color text, result text, pgn text,
  start_fen text, moves text, fens text, level integer, time_class text,
  analysed integer default 0, mistakes integer, blunders integer, inaccuracies integer,
  accuracy real, created real);
create table if not exists puzzles (
  id integer primary key, game_id integer, source text, fen text, move_number integer,
  played_uci text, played_san text, best_uci text, best_pv text, reply_pv text,
  kind text, win_drop real, score_before text, score_after text, win_before real,
  box integer default 0, due real, attempts integer default 0, solved integer default 0,
  last_result text, last_tried real, created real, unique (fen, played_uci));
create table if not exists openings (
  line_id text primary key, box integer default 0, due real, attempts integer default 0,
  correct integer default 0, last_tried real);
create table if not exists activity (
  id integer primary key, at real, kind text, ok integer);
create table if not exists xp (
  id integer primary key, at real, kind text, amount integer, note text);
create table if not exists library (
  id text primary key, fen text, moves text, rating integer, popularity integer, themes text,
  concept text, step text, attempts integer default 0, solved integer default 0, last_tried real);
create table if not exists badges (id text primary key, at real, seen integer default 0);
create table if not exists checks (
  id text primary key, fen text, uci text, safe integer, line text, theme text, rating integer,
  attempts integer default 0, correct integer default 0, last_tried real);
"""

# Leitner boxes: how many days until a puzzle (or opening line) comes back.
INTERVALS = [0, 1, 3, 7, 14, 30, 60]
DAY = 86400


def db():
    DATA.mkdir(parents=True, exist_ok=True)
    con = sqlite3.connect(str(DB_PATH), timeout=10)
    con.row_factory = sqlite3.Row
    con.execute("pragma journal_mode=wal")
    return con


def init_db():
    with db() as con:
        had_badges = con.execute("select 1 from sqlite_master where name = 'badges'").fetchone()
        con.executescript(SCHEMA)
        # Added later: the opponent's move just before each puzzle (shown on the board).
        cols = {r["name"] for r in con.execute("pragma table_info(puzzles)")}
        if "prev_uci" not in cols:
            con.execute("alter table puzzles add column prev_uci text")
        # Also later: puzzles you marked "Not useful" are kept but never shown.
        if "hidden" not in cols:
            con.execute("alter table puzzles add column hidden integer default 0")
        # And later still: strategy positions keep their accepted moves (and more) here.
        if "extra" not in {r["name"] for r in con.execute("pragma table_info(library)")}:
            con.execute("alter table library add column extra text")
        backfill_prev_moves(con)
        load_library(con)
        load_checks(con)
        # XP started later: give earlier practice its XP once, so your streak keeps its history.
        if not con.execute("select 1 from xp limit 1").fetchone():
            for r in con.execute("select at, kind, ok from activity").fetchall():
                amount = XP_FOR.get((r["kind"], bool(r["ok"])), 0)
                if amount:
                    con.execute("insert into xp (at, kind, amount, note) values (?, ?, ?, 'earlier')", (r["at"], r["kind"], amount))
        # Badges started later: what you'd already earned is on your shelf, without a pile of toasts.
        if not had_badges:
            check_badges(con, xp_state(con, badges=False), silent=True)


LIBRARY_FILE = HERE / "data" / "lichess_library.jsonl"
STRATEGY_FILE = HERE / "data" / "strategy_library.jsonl"   # made by tools/make_strategy.mjs


def load_library(con):
    """The puzzle library, loaded into the database: the Lichess selection
    (data/lichess_library.jsonl, CC0) once, and the strategy positions whenever
    that file has some the database doesn't (it can be regenerated)."""
    for path, once in ((LIBRARY_FILE, True), (STRATEGY_FILE, False)):
        if not path.exists():
            continue
        lines = [l for l in path.read_text().splitlines() if l.strip()]
        theirs = "themes like 'strategy%'" if path == STRATEGY_FILE else "themes not like 'strategy%'"
        have = {r[0] for r in con.execute("select id from library where " + theirs)}
        if once and have:
            continue
        if not once:
            ids = {json.loads(l)["id"] for l in lines}
            if ids <= have:
                continue
            # The file was remade: drop old positions you never tried (tried ones keep your history).
            for old in have - ids:
                con.execute("delete from library where id = ? and attempts = 0", (old,))
        for line in lines:
            r = json.loads(line)
            extra = {k: r[k] for k in ("good", "idea", "tempt", "drop", "playout", "mate") if k in r}
            # A remade strategy position you'd already tried keeps your history but takes the new details.
            con.execute("insert into library (id, fen, moves, rating, popularity, themes, concept, step, extra) values (?,?,?,?,?,?,?,?,?)"
                        + ("" if once else " on conflict(id) do update set extra = excluded.extra, rating = excluded.rating") + (" on conflict do nothing" if once else ""),
                        (r["id"], r["fen"], json.dumps(r["moves"]), r["rating"], r["popularity"], r["themes"], r["concept"], r["concept"],
                         json.dumps(extra) if extra else None))


CHECKS_FILE = HERE / "data" / "safety_checks.jsonl"   # made by tools/make_checks.mjs


def load_checks(con):
    """The "Is it safe?" positions, loaded whenever the file has some the database doesn't
    (positions you've tried keep their history when the file is remade)."""
    if not CHECKS_FILE.exists():
        return
    rows = [json.loads(l) for l in CHECKS_FILE.read_text().splitlines() if l.strip()]
    have = {r[0] for r in con.execute("select id from checks where id not like 'P%'")}
    ids = {r["id"] for r in rows}
    if ids <= have:
        return
    for old in have - ids:
        con.execute("delete from checks where id = ? and attempts = 0", (old,))
    for r in rows:
        con.execute("""insert into checks (id, fen, uci, safe, line, theme, rating) values (?,?,?,?,?,?,?)
                       on conflict(id) do update set fen = excluded.fen, uci = excluded.uci, safe = excluded.safe,
                       line = excluded.line, theme = excluded.theme, rating = excluded.rating""",
                    (r["id"], r["fen"], r["uci"], 1 if r["safe"] else 0, json.dumps(r["line"]), r["theme"], r["rating"]))


def backfill_prev_moves(con):
    """Fill in prev_uci for puzzles from imported games (their moves and positions are stored)."""
    rows = con.execute("select id, game_id, fen from puzzles where prev_uci is null and game_id is not null").fetchall()
    games = {}
    for r in rows:
        g = games.get(r["game_id"])
        if g is None:
            g = con.execute("select moves, fens from games where id = ?", (r["game_id"],)).fetchone()
            games[r["game_id"]] = g
        if not g or not g["fens"]:
            continue
        fens, moves = json.loads(g["fens"]), json.loads(g["moves"])
        if r["fen"] in fens:
            i = fens.index(r["fen"])
            if i > 0:
                con.execute("update puzzles set prev_uci = ? where id = ?", (moves[i - 1], r["id"]))


def get_settings(con):
    s = {"chesscom_user": "", "level": 5, "theme": "light", "color": "white", "coach": True, "board": "wood", "sound": "wood", "show_eval": False, "daily_goal": 50, "speech_auto": True, "speech_voice": "", "speech_rate": 1.0}
    for row in con.execute("select key, value from settings"):
        s[row["key"]] = json.loads(row["value"])
    return s


def schedule(box, ok, now):
    box = min(box + 1, len(INTERVALS) - 1) if ok else 0
    # Missed: back tomorrow (and again later in today's session, which the page handles).
    due = now + (INTERVALS[box] * DAY if ok else DAY)
    return box, due


def add_puzzle(con, game_id, source, fen, move_number, played_uci, played_san, j, prev_uci=None):
    now = time.time()
    con.execute(
        """insert or ignore into puzzles (game_id, source, fen, move_number, played_uci, played_san,
           best_uci, best_pv, reply_pv, kind, win_drop, score_before, score_after, win_before, box, due, created, prev_uci)
           values (?,?,?,?,?,?,?,?,?,?,?,?,?,?,0,?,?,?)""",
        (game_id, source, fen, move_number, played_uci, played_san, j["best_uci"], json.dumps(j["best_pv"]),
         json.dumps(j["reply_pv"]), j["kind"], j["drop"], json.dumps(j["before"]), json.dumps(j["after"]),
         j["win_before"], now, now, prev_uci))


def puzzle_json(row):
    d = dict(row)
    for k in ("best_pv", "reply_pv", "score_before", "score_after"):
        d[k] = json.loads(d[k]) if d[k] else None
    return d


def is_worth_a_puzzle(j):
    return j and j["kind"] in ("mistake", "blunder") and j["win_before"] >= 30


# ---------------------------------------------------------------- Chess.com

UA = "ChessCoach/1.0 (personal desktop app)"


def fetch_json(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read().decode("utf-8"))


def chesscom_games(username, count):
    """The newest `count` finished games of a Chess.com player (newest first)."""
    user = urllib.parse.quote(username.strip().lower())
    archives = fetch_json("https://api.chess.com/pub/player/%s/games/archives" % user).get("archives", [])
    games = []
    for url in reversed(archives):
        month = fetch_json(url).get("games", [])
        month = [g for g in month if g.get("rules") == "chess" and g.get("pgn")]
        games.extend(sorted(month, key=lambda g: g.get("end_time", 0), reverse=True))
        if len(games) >= count:
            break
    return games[:count]


# ---------------------------------------------------------------- background analysis

jobs = {"queued": 0, "done": 0, "current": None, "puzzles": 0, "error": None}
work = queue.Queue()


def analyse_game(game_id):
    con = db()
    try:
        g = con.execute("select * from games where id = ?", (game_id,)).fetchone()
        if not g or g["analysed"]:
            return
        fens = json.loads(g["fens"])
        moves = json.loads(g["moves"])
        info = json.loads(g["pgn"]) if g["pgn"] and g["pgn"].startswith("{") else {}
        sans = info.get("sans") or [None] * len(moves)
        mated_last = info.get("mated", False)
        jobs["current"] = "%s vs %s" % (g["white"], g["black"])
        user_turn = "w" if g["user_color"] == "white" else "b"
        counts = {"blunder": 0, "mistake": 0, "inaccuracy": 0}
        losses = []
        for i, uci in enumerate(moves):
            fen = fens[i]
            if fen.split()[1] != user_turn:
                continue
            last = i == len(moves) - 1
            j = judge(fen, uci, fens[i + 1], depth=12, movetime=400, engine=background,
                      mated_after=last and mated_last)
            if not j:
                continue
            losses.append(j["drop"])
            if j["kind"] in counts:
                counts[j["kind"]] += 1
            if is_worth_a_puzzle(j):
                add_puzzle(con, game_id, "chesscom", fen, int(fen.split()[5]), uci, sans[i], j,
                           prev_uci=moves[i - 1] if i > 0 else None)
                jobs["puzzles"] += 1
        acc = accuracy(losses)
        con.execute("update games set analysed = 1, blunders = ?, mistakes = ?, inaccuracies = ?, accuracy = ? where id = ?",
                    (counts["blunder"], counts["mistake"], counts["inaccuracy"], acc, game_id))
        con.commit()
    finally:
        con.close()


def accuracy(losses):
    """A rough 0..100 accuracy from win-chance losses (like Lichess's formula)."""
    if not losses:
        return None
    per = [max(0.0, min(100.0, 103.1668 * math.exp(-0.04354 * d) - 3.1669)) for d in losses]
    return round(sum(per) / len(per), 1)


def worker():
    while True:
        game_id = work.get()
        try:
            analyse_game(game_id)
        except Exception as e:  # keep going with the next game
            jobs["error"] = str(e)
        jobs["done"] += 1
        jobs["current"] = None
        work.task_done()


def queue_unanalysed():
    with db() as con:
        ids = [r["id"] for r in con.execute("select id from games where analysed = 0 and source = 'chesscom' order by played_at desc")]
    for i in ids:
        jobs["queued"] += 1
        work.put(i)


# ---------------------------------------------------------------- HTTP

class Handler(BaseHTTPRequestHandler):
    server_version = "ChessCoach/" + VERSION

    def log_message(self, fmt, *args):
        if os.environ.get("CHESS_COACH_VERBOSE"):
            sys.stderr.write("%s - %s\n" % (self.address_string(), fmt % args))

    def send(self, code, body, ctype="application/json"):
        data = body if isinstance(body, bytes) else json.dumps(body).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def body(self):
        n = int(self.headers.get("Content-Length") or 0)
        return json.loads(self.rfile.read(n) or b"{}") if n else {}

    def do_GET(self):
        self.route("GET")

    def do_POST(self):
        self.route("POST")

    def route(self, method):
        path = urllib.parse.urlparse(self.path).path
        try:
            if path.startswith("/api/"):
                fn = ROUTES.get((method, path))
                m = None
                if not fn:
                    for (meth, pattern), f in PATTERNS:
                        m = re.fullmatch(pattern, path) if meth == method else None
                        if m:
                            fn = f
                            break
                if not fn:
                    return self.send(404, {"error": "not found"})
                args = [self.body()] if method == "POST" else [urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)]
                if m:
                    args += list(m.groups())
                out = fn(*args)
                if isinstance(out, tuple):   # (bytes, content type): audio from /api/speak
                    return self.send(200, out[0], out[1])
                return self.send(200, out)
            return self.static(path)
        except urllib.error.HTTPError as e:
            self.send(502, {"error": "Chess.com answered %s" % e.code})
        except urllib.error.URLError as e:
            self.send(502, {"error": "Couldn't reach Chess.com (%s)" % e.reason})
        except Exception as e:
            import traceback
            traceback.print_exc()
            self.send(500, {"error": str(e)})

    def static(self, path):
        if path in ("", "/"):
            path = "/index.html"
        f = (WEB / path.lstrip("/")).resolve()
        if WEB not in f.parents or not f.is_file():
            return self.send(404, b"Not found", "text/plain")
        types = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
                 ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".woff2": "font/woff2"}
        self.send(200, f.read_bytes(), types.get(f.suffix, "application/octet-stream"))


def api_version(q):
    return {"version": VERSION, "engine": STOCKFISH.exists()}


def api_settings(q):
    with db() as con:
        s = get_settings(con)
    s["levels"] = [{"name": l["name"], "rating": l["rating"]} for l in LEVELS]
    return s


def api_settings_save(b):
    with db() as con:
        for k, v in b.items():
            if k in ("chesscom_user", "level", "theme", "color", "coach", "board", "sound", "show_eval", "daily_goal", "speech_auto", "speech_voice", "speech_rate"):
                con.execute("insert or replace into settings (key, value) values (?, ?)", (k, json.dumps(v)))
    return api_settings(None)


def api_analyse(b):
    lines = coach.analyse(b["fen"], depth=int(b.get("depth", 14)), movetime=int(b.get("movetime", 800)),
                          multipv=int(b.get("multipv", 1)), moves=b.get("moves"))
    return {"lines": lines}


def api_play(b):
    return {"uci": player.play(b["fen"], b.get("level", 5), b.get("moves"))}


def api_judge(b):
    """Judge one of your moves in a coach game; mistakes become puzzles."""
    j = judge(b["fen"], b["uci"], b["fen_after"], mated_after=b.get("mated", False))
    if j and is_worth_a_puzzle(j) and b.get("save", True):
        with db() as con:
            add_puzzle(con, None, "coach", b["fen"], int(b["fen"].split()[5]), b["uci"], b.get("san"), j,
                       prev_uci=b.get("prev_uci"))
        j["saved"] = True
    return j or {"kind": "none"}


def api_prefetch(b):
    """Warm the cache for the position you're thinking about (makes judging instant)."""
    threading.Thread(target=analyse_cached, args=(b["fen"],), daemon=True).start()
    return {"ok": True}


def api_games(q):
    with db() as con:
        rows = con.execute("""select id, source, url, played_at, white, black, user_color, result, level, time_class,
                              analysed, blunders, mistakes, inaccuracies, accuracy from games
                              order by played_at desc limit 200""").fetchall()
    return {"games": [dict(r) for r in rows]}


def api_game_save(b):
    """A finished game against the coach."""
    now = time.time()
    with db() as con:
        won = (b["result"] == "1-0" and b["user_color"] == "white") or (b["result"] == "0-1" and b["user_color"] == "black")
        best_won = ladder_state(con)["best"]
        cur = con.execute(
            """insert into games (source, url, played_at, white, black, user_color, result, pgn, start_fen, moves, fens,
               level, analysed, blunders, mistakes, inaccuracies, accuracy, created)
               values ('coach', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?)""",
            ("coach:%f" % now, now, b["white"], b["black"], b["user_color"], b["result"], b["pgn"], b.get("start_fen"),
             json.dumps(b.get("moves", [])), json.dumps(b.get("fens", [])), b.get("level"),
             b.get("blunders", 0), b.get("mistakes", 0), b.get("inaccuracies", 0), accuracy(b.get("losses", [])), now))
        con.execute("insert into activity (at, kind, ok) values (?, 'game', ?)", (now, 1))
        x = award(con, "game", 20)
        new_level = won and (b.get("level") or 0) > best_won
        if new_level:
            y = award(con, "level", 50, "first win at level %s" % b.get("level"))
            x = {"xp": x["xp"] + y["xp"], "goal_reached": x["goal_reached"] or y["goal_reached"]}
        x["new_level"] = bool(new_level)
        x["ladder"] = ladder_state(con)
        x["state"] = xp_state(con)
    return {"id": cur.lastrowid, **x}


# ---------------------------------------------------------------- the ladder
#
# Climb the coach's levels: a rung is cleared by beating that level or any
# level above it. Your record at each level is shown alongside.

WON = "((result = '1-0' and user_color = 'white') or (result = '0-1' and user_color = 'black'))"


def ladder_state(con):
    rows = {r["level"]: r for r in con.execute(
        """select level, count(*) played, sum(%s) won, sum(result = '1/2-1/2') drawn,
                  min(case when %s then played_at end) first_win
           from games where source = 'coach' and level is not null group by level""" % (WON, WON))}
    best = max([lv for lv, r in rows.items() if r["won"]] or [0])
    rungs = []
    for i, l in enumerate(LEVELS, start=1):
        r = rows.get(i)
        played, won, drawn = (r["played"], r["won"] or 0, r["drawn"] or 0) if r else (0, 0, 0)
        rungs.append({"level": i, "name": l["name"], "rating": l["rating"], "played": played, "won": won, "drawn": drawn,
                      "lost": played - won - drawn, "first_win": r["first_win"] if r else None,
                      "state": "cleared" if i <= best else "next" if i == best + 1 else "ahead"})
    return {"rungs": rungs, "best": best, "next": best + 1 if best < len(LEVELS) else None}


def api_ladder(q):
    with db() as con:
        return ladder_state(con)


def api_chesscom_fetch(b):
    """Your newest Chess.com games that aren't imported yet (the page turns them into moves)."""
    user = (b.get("username") or "").strip()
    if not user:
        return {"error": "Add your Chess.com username first."}
    games = chesscom_games(user, int(b.get("count", 20)))
    with db() as con:
        have = {r["url"] for r in con.execute("select url from games where source = 'chesscom'")}
    out = []
    for g in games:
        if g.get("url") in have:
            continue
        out.append({"url": g.get("url"), "pgn": g["pgn"], "end_time": g.get("end_time"),
                    "time_class": g.get("time_class"), "white": g["white"]["username"], "black": g["black"]["username"]})
    return {"games": out, "total": len(games)}


def api_chesscom_import(b):
    """Store parsed games and queue them for analysis."""
    ids = []
    with db() as con:
        for g in b.get("games", []):
            info = {"sans": g.get("sans"), "mated": g.get("mated", False)}
            try:
                cur = con.execute(
                    """insert into games (source, url, played_at, white, black, user_color, result, pgn, start_fen,
                       moves, fens, time_class, analysed, created) values ('chesscom', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)""",
                    (g["url"], g.get("end_time") or time.time(), g["white"], g["black"], g["user_color"], g.get("result"),
                     json.dumps(info), g.get("start_fen"), json.dumps(g["moves"]), json.dumps(g["fens"]),
                     g.get("time_class"), time.time()))
            except sqlite3.IntegrityError:
                continue
            ids.append(cur.lastrowid)
    # Queue only once the games are committed, so the worker can read them.
    for i in ids:
        jobs["queued"] += 1
        work.put(i)
    return {"added": len(ids), "jobs": jobs}


def api_jobs(q):
    return dict(jobs, waiting=work.unfinished_tasks)


def due_puzzles(con, now):
    return con.execute("select * from puzzles where due <= ? and not hidden order by due, id limit 200", (now,)).fetchall()


def api_puzzles(q):
    now = time.time()
    with db() as con:
        due = [puzzle_json(r) for r in due_puzzles(con, now)]
        total = con.execute("select count(*) n from puzzles where not hidden").fetchone()["n"]
        boxes = {r["box"]: r["n"] for r in con.execute("select box, count(*) n from puzzles where not hidden group by box")}
        mastered = con.execute("select count(*) n from puzzles where box >= 4 and not hidden").fetchone()["n"]
        next_due = con.execute("select min(due) d from puzzles where due > ? and not hidden", (now,)).fetchone()["d"]
    return {"due": due, "total": total, "boxes": boxes, "mastered": mastered, "next_due": next_due}


def api_mistakes(q):
    """Every saved mistake, for the mistake themes on Today and practising one theme.
    ?hidden=1 also lists the ones marked "Not useful" (for the catalog)."""
    with db() as con:
        where = "" if q.get("hidden") else "where not hidden"
        rows = con.execute("select * from puzzles %s order by created desc limit 2000" % where).fetchall()
    return {"mistakes": [puzzle_json(r) for r in rows], "now": time.time()}


def api_prev_missing(q):
    """Puzzles without the opponent's last move, and the coach games they may come from
    (the page replays those games to find it: the server has no chess rules)."""
    with db() as con:
        pz = [dict(r) for r in con.execute("select id, fen from puzzles where prev_uci is null")]
        games = [{"start_fen": r["start_fen"], "moves": json.loads(r["moves"] or "[]")}
                 for r in con.execute("select start_fen, moves from games where source = 'coach'")] if pz else []
    return {"puzzles": pz, "games": games}


def api_prev_save(b):
    with db() as con:
        for it in b.get("items", []):
            con.execute("update puzzles set prev_uci = ? where id = ? and prev_uci is null", (it["prev_uci"], int(it["id"])))
    return {"ok": True}


def api_puzzle_hide(b, pid):
    """"Not useful": hide a puzzle (or bring it back with hidden=false)."""
    with db() as con:
        con.execute("update puzzles set hidden = ? where id = ?", (1 if b.get("hidden", True) else 0, int(pid)))
    return {"ok": True}


# ---------------------------------------------------------------- the puzzle library (Lichess)

def library_row(r):
    d = dict(r)
    d["moves"] = json.loads(d["moves"])
    d["extra"] = json.loads(d["extra"]) if d.get("extra") else None
    return d


def step_ratings(con):
    """Your puzzle rating for each path step, worked out like a chess rating from your
    first tries at library puzzles (rated by Lichess), oldest first: starts at 700, goes
    up more for solving a harder puzzle, down more for missing an easier one.
    Returns {step: {rating, tries, week_ago}}."""
    week_ago = time.time() - 7 * DAY
    out = {}
    for r in con.execute("select step, rating, solved, last_tried from library where attempts > 0 and step is not null order by last_tried"):
        st = out.setdefault(r["step"], {"rating": 700.0, "tries": 0, "week_ago": 700.0})
        expected = 1 / (1 + 10 ** ((r["rating"] - st["rating"]) / 400))
        k = 48 if st["tries"] < 10 else 28
        st["rating"] += k * ((1 if r["solved"] else 0) - expected)
        st["tries"] += 1
        if (r["last_tried"] or 0) < week_ago:
            st["week_ago"] = st["rating"]
    return {k: {"rating": round(v["rating"]), "tries": v["tries"], "week_ago": round(v["week_ago"])} for k, v in out.items()}


def api_library_pick(q):
    """Library puzzles for a path step, near your level: a little above your rating for
    that step (700 to start). Save your piece and Stop the threat both draw from the
    "defend" puzzles (the page tells them apart)."""
    step = (q.get("concept") or [""])[0]
    n = int((q.get("n") or ["5"])[0])
    pool = "defend" if step in ("save", "threat") else step
    with db() as con:
        mine = step_ratings(con).get(step, {"rating": 700})["rating"]
        target = max(650, min(1550, mine + 40))
        rows = con.execute("""select * from library where concept = ? and solved = 0 and attempts < 2
                              order by attempts, abs(rating - ?), popularity desc limit ?""",
                           (pool, target, n * 4 if pool in STRATEGY_POOLS else n)).fetchall()
    if pool in STRATEGY_POOLS:
        rows = varied(rows, n)
    return {"puzzles": [library_row(r) for r in rows], "target": target, "rating": mine}


STRATEGY_POOLS = {"develop", "centre", "activate", "files", "trade", "basicmate", "kpawn"}


def varied(rows, n):
    """A few strategy positions from a wider pool near your level, shuffled, and not
    the same answer twice (strategy steps have many positions with the same idea move)."""
    rows = list(rows)
    random.shuffle(rows)
    rows.sort(key=lambda r: r["attempts"])   # ones you haven't seen first (the sort keeps the shuffle otherwise)
    out, answers = [], set()
    for r in rows:
        idea = (json.loads(r["extra"]) if r["extra"] else {}).get("idea")
        if idea and idea in answers:
            continue
        answers.add(idea)
        out.append(r)
        if len(out) == n:
            break
    return out


TACTIC_POOLS = {"hanging", "defend", "fork", "pin", "mate", "win"}
QUIET_POOLS = {"develop", "centre", "activate", "files", "trade"}


def api_library_mixed(q):
    """A mixed sitting: puzzles from the steps you've opened (steps=a,b,c), shuffled, so
    nothing tells you what to look for. About a third are quiet positions where there's
    no tactic and a good, safe move is the answer."""
    steps = [x for x in (q.get("steps") or [""])[0].split(",") if x]
    n = int((q.get("n") or ["10"])[0])
    pools = {}
    for st in steps:
        pool = "defend" if st in ("save", "threat") else st
        if pool in TACTIC_POOLS or pool in QUIET_POOLS:
            pools.setdefault(pool, st)
    tactics = [p for p in pools if p in TACTIC_POOLS]
    quiet = [p for p in pools if p in QUIET_POOLS]
    if not tactics:
        return {"puzzles": []}
    n_quiet = round(n / 3) if quiet else 0
    random.shuffle(tactics)
    random.shuffle(quiet)
    want = {}
    for i in range(n - n_quiet):
        p = random.choice(tactics) if i >= len(tactics) else tactics[i]
        want[p] = want.get(p, 0) + 1
    for i in range(n_quiet):
        p = quiet[i % len(quiet)]
        want[p] = want.get(p, 0) + 1
    out = []
    with db() as con:
        ratings = step_ratings(con)
        for pool, k in want.items():
            mine = ratings.get(pools[pool], {"rating": 700})["rating"]
            target = max(650, min(1550, mine + 40))
            rows = con.execute("""select * from library where concept = ? and solved = 0 and attempts < 2
                                  and (extra is null or extra not like '%"playout": true%')
                                  order by attempts, abs(rating - ?), popularity desc limit ?""",
                               (pool, target, k * 4)).fetchall()
            out += varied(rows, k) if pool in QUIET_POOLS else random.sample(list(rows), min(k, len(rows)))
    random.shuffle(out)
    return {"puzzles": [library_row(r) for r in out]}


# ---------------------------------------------------------------- Is it safe?

def check_json(r):
    return {"id": r["id"], "fen": r["fen"], "uci": r["uci"], "safe": bool(r["safe"]), "line": json.loads(r["line"] or "[]"),
            "theme": r["theme"], "rating": r["rating"], "attempts": r["attempts"], "mine": r["id"].startswith("P")}


def api_checks_pick(q):
    """A sitting of "Is it safe?": about half the moves are safe. Up to three of the
    unsafe ones are blunders from your own games. Ones you haven't seen come first,
    then ones you got wrong more than a day ago."""
    n = int((q.get("n") or ["10"])[0])
    now = time.time()
    with db() as con:
        # Your own blunders join the drill (the move you actually played, from the position before it).
        for p in con.execute("""select id, fen, played_uci, reply_pv from puzzles where kind = 'blunder' and hidden = 0
                                and played_uci is not null and win_before >= 30""").fetchall():
            con.execute("insert or ignore into checks (id, fen, uci, safe, line, theme, rating) values (?,?,?,0,?,'mine',0)",
                        ("P%d" % p["id"], p["fen"], p["played_uci"], p["reply_pv"] or "[]"))
        fresh = "(attempts = 0 or (correct < attempts and last_tried < ?))"
        mine = con.execute("select * from checks where id like 'P%' and " + fresh + " order by attempts, random() limit 3",
                           (now - DAY,)).fetchall()
        n_safe = n // 2 + random.choice((-1, 0, 0, 1))
        safe = con.execute("select * from checks where safe = 1 and " + fresh + " order by attempts, random() limit ?",
                           (now - DAY, n_safe)).fetchall()
        unsafe = con.execute("select * from checks where safe = 0 and id not like 'P%' and " + fresh + " order by attempts, random() limit ?",
                             (now - DAY, max(0, n - n_safe - len(mine)))).fetchall()
        rows = list(mine) + list(safe) + list(unsafe)
        if len(rows) < n:   # you've seen them all: the ones you've seen least come back
            have = {r["id"] for r in rows}
            rows += [r for r in con.execute("select * from checks order by attempts, random() limit ?", (n * 2,)) if r["id"] not in have][:n - len(rows)]
        stats = con.execute("select coalesce(sum(attempts), 0) a, coalesce(sum(correct), 0) r from checks").fetchone()
    random.shuffle(rows)
    return {"checks": [check_json(r) for r in rows], "tried": stats["a"], "right": stats["r"]}


def api_checks_answer(b, cid):
    """Your call on a move (safe or not). Right first time: +5 XP. Returns the engine's
    view of the move so the page can say why."""
    now = time.time()
    with db() as con:
        r = con.execute("select * from checks where id = ?", (cid,)).fetchone()
        if not r:
            return {"error": "no such position"}
        right = bool(b.get("safe")) == bool(r["safe"])
        con.execute("update checks set attempts = attempts + 1, correct = correct + ?, last_tried = ? where id = ?",
                    (1 if right else 0, now, cid))
        con.execute("insert into activity (at, kind, ok) values (?, 'check', ?)", (now, 1 if right else 0))
        x = award(con, "check", 5, "safety " + cid) if right else {"xp": 0, "goal_reached": False}
        x["state"] = xp_state(con)
    j = judge(r["fen"], r["uci"], b["fen_after"], mated_after=b.get("mated", False)) if b.get("fen_after") else None
    return {"right": right, "safe": bool(r["safe"]), "judge": j, **x}


def api_library_progress(q):
    """Right-first-time library solves per path step (they count toward levels), and your rating for each step."""
    with db() as con:
        rows = con.execute("select step, sum(solved) s from library group by step").fetchall()
        left = con.execute("select concept, count(*) n from library where solved = 0 and attempts < 2 group by concept").fetchall()
        ratings = step_ratings(con)
    return {"solved": {r["step"]: r["s"] for r in rows if r["s"]}, "available": {r["concept"]: r["n"] for r in left},
            "ratings": ratings}


def api_library_answer(b, lid):
    """A library answer (the page checks it against the solution). A wrong first try is
    explained (the engine's answer to it) and the puzzle joins your own puzzles."""
    now = time.time()
    with db() as con:
        row = con.execute("select * from library where id = ?", (lid,)).fetchone()
        if not row:
            return {"error": "no such puzzle"}
        first = not b.get("second_try")
        step = b.get("step") or row["step"]
        strategy = (row["themes"] or "").startswith("strategy")
        also = False
        if b.get("correct") is None and b.get("fen_after"):
            # A strategy move that isn't on the list: right if it keeps nearly as much as the best move.
            ok = also = close_to_best(b["fen"], b["fen_after"], b.get("mated", False))
        else:
            ok = bool(b.get("correct"))
        if first:
            con.execute("update library set attempts = attempts + 1, solved = solved + ?, last_tried = ?, step = ? where id = ?",
                        (1 if ok else 0, now, step, lid))
            con.execute("insert into activity (at, kind, ok) values (?, 'puzzle', ?)", (now, 1 if ok else 0))
        x = {"xp": 0, "goal_reached": False}
        if ok and first:
            x = award(con, "puzzle", 5 if b.get("hinted") else 10, "lichess " + lid)
        out = {"correct": ok, "also_good": also, **x}
        if not ok and b.get("fen") and b.get("fen_after") and b.get("uci"):
            j = judge(b["fen"], b["uci"], b["fen_after"], mated_after=b.get("mated", False))
            if j:
                out["refutation"] = {"after": j["after"], "reply_pv": j["reply_pv"], "win_after": j["win_after"]}
                out["best"] = j["before"]
                if first:   # it joins your own puzzles, so it comes back on the spaced schedule
                    add_puzzle(con, None, "strategy" if strategy else "lichess", b["fen"], int(b["fen"].split()[5]), b["uci"], b.get("san"), j,
                               prev_uci=b.get("prev_uci"))
                    out["added"] = True
        out["step_rating"] = step_ratings(con).get(step)
        out["state"] = xp_state(con)
    return out


def close_to_best(fen, fen_after, mated=False, tol=4):
    """Is the move that led from fen to fen_after within `tol` points of winning chances of the best move?"""
    if mated:
        return True
    before, after = analyse_cached(fen), analyse_cached(fen_after)
    if not before:
        return False
    best = win_chance(top_score(before))
    mine = win_chance(flip(top_score(after))) if after else 50.0
    return mine >= best - tol


def api_puzzle_answer(b, pid):
    """Check an answer: the engine's move, or one that's just as good."""
    now = time.time()
    with db() as con:
        p = con.execute("select * from puzzles where id = ?", (int(pid),)).fetchone()
        if not p:
            return {"error": "no such puzzle"}
        ok = b["uci"] == p["best_uci"]
        also = False
        refutation = None   # for a wrong try: the opponent's best answer to it, so the page can say why
        if not ok and b.get("fen_after"):
            mated = b.get("mated", False)
            if mated:
                ok = also = True
            else:
                after = analyse_cached(b["fen_after"])
                mine = win_chance(flip(top_score(after))) if after else 50.0
                if after:
                    refutation = {"after": flip(after[0]["score"]), "reply_pv": after[0]["pv"][:8], "win_after": round(mine, 1)}
                # How close to the best counts: 4 points of winning chances, more for "plan" puzzles.
                tol = max(2, min(12, float(b.get("tolerance", 4))))
                if mine >= p["win_before"] - tol and mine > 40:
                    ok = also = True
        first_try = not b.get("retry")
        if first_try:
            box, due = schedule(p["box"], ok, now)
            con.execute("""update puzzles set box = ?, due = ?, attempts = attempts + 1, solved = solved + ?,
                           last_result = ?, last_tried = ? where id = ?""",
                        (box, due, 1 if ok else 0, "ok" if ok else "miss", now, p["id"]))
            con.execute("insert into activity (at, kind, ok) values (?, 'puzzle', ?)", (now, 1 if ok else 0))
        x = {"xp": 0, "goal_reached": False}
        if ok and (first_try or b.get("practice")) and not b.get("second_try"):
            x = award(con, "puzzle", 5 if (b.get("hinted") or b.get("practice")) else 10)
        x["state"] = xp_state(con)
        p = con.execute("select * from puzzles where id = ?", (int(pid),)).fetchone()
    return {"correct": ok, "also_good": also, "puzzle": puzzle_json(p), "refutation": None if ok else refutation, **x}


def api_openings(q):
    with db() as con:
        rows = con.execute("select * from openings").fetchall()
    return {"progress": {r["line_id"]: dict(r) for r in rows}, "now": time.time()}


def api_opening_result(b):
    now = time.time()
    with db() as con:
        row = con.execute("select * from openings where line_id = ?", (b["line_id"],)).fetchone()
        box = row["box"] if row else 0
        box, due = schedule(box, bool(b["correct"]), now)
        con.execute("""insert into openings (line_id, box, due, attempts, correct, last_tried) values (?, ?, ?, 1, ?, ?)
                       on conflict(line_id) do update set box = excluded.box, due = excluded.due,
                       attempts = attempts + 1, correct = correct + excluded.correct, last_tried = excluded.last_tried""",
                    (b["line_id"], box, due, 1 if b["correct"] else 0, now))
        con.execute("insert into activity (at, kind, ok) values (?, 'opening', ?)", (now, 1 if b["correct"] else 0))
        x = award(con, "opening", 10 if b["correct"] else 4)
        x["state"] = xp_state(con)
    return {**api_openings(None), **x}


# ---------------------------------------------------------------- XP, daily goal and streak
#
# XP for learning (not clicks); a day counts for the streak once its XP reaches
# your daily goal. Every 7 goal days in a row earn a streak freeze (up to 2),
# which covers one missed day by itself.

XP_FOR = {("puzzle", True): 10, ("opening", True): 10, ("opening", False): 4, ("game", True): 20}
XP_CLIENT = {"fix": 5, "perfect": 10, "levelup": 20}   # from the page: a fixed game mistake, a perfect session, a path level
GOALS = (20, 50, 100)


def local_day(t):
    import datetime
    return datetime.date.fromtimestamp(t).isoformat()


def award(con, kind, amount, note=None):
    """Add XP; returns {xp, goal_reached} (goal_reached: this award completed today's goal)."""
    goal = int(get_settings(con).get("daily_goal", 50))
    now = time.time()
    before = today_xp(con)
    con.execute("insert into xp (at, kind, amount, note) values (?, ?, ?, ?)", (now, kind, amount, note))
    return {"xp": amount, "goal_reached": before < goal <= before + amount}


def today_xp(con):
    import datetime
    start = time.mktime(datetime.date.today().timetuple())
    return con.execute("select coalesce(sum(amount), 0) n from xp where at >= ?", (start,)).fetchone()["n"]


def xp_state(con, badges=True):
    import datetime
    goal = int(get_settings(con).get("daily_goal", 50))
    per_day = {}
    for r in con.execute("select at, amount from xp"):
        d = local_day(r["at"])
        per_day[d] = per_day.get(d, 0) + r["amount"]
    today = datetime.date.today()
    days = {}   # date → done / frozen / missed
    streak = best = freezes = 0
    if per_day:
        d = datetime.date.fromisoformat(min(per_day))
        while d < today:
            k = d.isoformat()
            if per_day.get(k, 0) >= goal:
                streak += 1
                days[k] = "done"
                if streak % 7 == 0 and freezes < 2:
                    freezes += 1
            elif streak and freezes:
                freezes -= 1
                days[k] = "frozen"
            else:
                if streak:
                    days[k] = "missed"
                streak = 0
            best = max(best, streak)
            d += datetime.timedelta(days=1)
    t = today.isoformat()
    done_today = per_day.get(t, 0) >= goal
    if done_today:
        streak += 1
        days[t] = "done"
    best = max(best, streak)
    cal = []
    for i in range(34, -1, -1):
        k = (today - datetime.timedelta(days=i)).isoformat()
        cal.append({"date": k, "xp": per_day.get(k, 0), "state": days.get(k, "")})
    out = {"today": per_day.get(t, 0), "goal": goal, "done_today": done_today, "streak": streak, "best_streak": best,
           "freezes": freezes, "calendar": cal, "week": cal[-7:], "total": sum(per_day.values()),
           "goal_days": sum(1 for v in per_day.values() if v >= goal)}
    if badges:   # every answer that earns XP carries the badges it just earned
        out["new_badges"] = check_badges(con, out)
    return out


def api_xp(q):
    with db() as con:
        return xp_state(con)


def api_xp_award(b):
    """XP for things the page knows about: a mistake fixed in a game, a perfect session."""
    kind = b.get("kind")
    if kind not in XP_CLIENT:
        return {"error": "unknown"}
    with db() as con:
        # A path level pays out once, however often the page reports it.
        if kind == "levelup" and con.execute("select 1 from xp where kind = 'levelup' and note = ?", (b.get("note"),)).fetchone():
            return {"xp": 0, "goal_reached": False, "state": xp_state(con)}
        r = award(con, kind, XP_CLIENT[kind], b.get("note"))
        r["state"] = xp_state(con)
    return r


# ---------------------------------------------------------------- badges
#
# Milestones worked out from what's already recorded (puzzles, games, XP, the
# path), so nothing extra needs tracking. A badge is stored when first earned;
# "seen" turns on once the page has announced it.

BADGES = [
    # id, group, name, what it's for, icon, measure, target
    ("first_puzzle", "Puzzles", "First solve", "Solve a puzzle", "puzzle", "solved", 1),
    ("puzzles_10", "Puzzles", "Sharp eye", "Solve 10 puzzles", "target", "solved", 10),
    ("puzzles_50", "Puzzles", "Tactician", "Solve 50 puzzles", "bolt", "solved", 50),
    ("puzzles_100", "Puzzles", "Puzzle hunter", "Solve 100 puzzles", "star", "solved", 100),
    ("puzzles_250", "Puzzles", "Puzzle master", "Solve 250 puzzles", "crown", "solved", 250),
    ("perfect", "Puzzles", "Flawless", "Get every puzzle right in a Daily practice", "check", "perfect", 1),
    ("fix_1", "Puzzles", "Second chance", "Fix one of your own mistakes during a game", "repeat", "fixes", 1),
    ("fix_25", "Puzzles", "Quick learner", "Fix 25 of your own mistakes during games", "repeat", "fixes", 25),
    ("goal_1", "Streak", "Goal getter", "Reach your daily goal", "target", "goal_days", 1),
    ("streak_3", "Streak", "On a roll", "Reach your goal 3 days in a row", "flame", "best_streak", 3),
    ("streak_7", "Streak", "Week strong", "Reach your goal 7 days in a row", "flame", "best_streak", 7),
    ("streak_30", "Streak", "Habit formed", "Reach your goal 30 days in a row", "flame", "best_streak", 30),
    ("xp_1000", "Streak", "1,000 XP", "Earn 1,000 XP in all", "star", "xp", 1000),
    ("first_game", "Games", "First game", "Finish a game against the coach", "pawn", "games", 1),
    ("first_win", "Games", "First win", "Beat the coach", "trophy", "wins", 1),
    ("wins_10", "Games", "Ten wins", "Beat the coach 10 times", "trophy", "wins", 10),
    ("climber", "Games", "Climber", "Climb the ladder to level 5", "medal", "top_win", 5),
    ("ladder_top", "Games", "Top of the ladder", "Beat the coach at level 9", "crown", "top_win", 9),
    ("clean", "Games", "Clean game", "Finish a game of 20+ moves with no mistakes or blunders", "shield", "clean", 1),
    ("imported", "Games", "Bring your games", "Import your Chess.com games", "download", "imported", 1),
    ("levelup", "Path", "Level up", "Reach level 1 on a skill path step", "coach", "levelups", 1),
    ("mastered", "Path", "Mastered", "Reach level 5 on a skill path step", "medal", "mastered", 1),
    ("path_done", "Path", "Whole path", "Master all 15 skill path steps", "crown", "mastered", 15),
    ("openings_1", "Openings", "First line", "Learn an opening line (remember it after a week)", "book", "openings", 1),
    ("openings_5", "Openings", "Repertoire", "Learn 5 opening lines", "book", "openings", 5),
]


def badge_measures(con, xs):
    one = lambda sql: con.execute(sql).fetchone()[0] or 0
    won = "((result = '1-0' and user_color = 'white') or (result = '0-1' and user_color = 'black'))"
    clean = 0
    for r in con.execute("select moves from games where source = 'coach' and coalesce(blunders, 0) = 0 and coalesce(mistakes, 0) = 0"):
        try:
            clean += len(json.loads(r["moves"] or "[]")) >= 40
        except ValueError:
            pass
    return {
        "solved": one("select count(*) from activity where kind = 'puzzle' and ok = 1"),
        "perfect": one("select count(*) from xp where kind = 'perfect'"),
        "fixes": one("select count(*) from xp where kind = 'fix'"),
        "goal_days": xs["goal_days"], "best_streak": xs["best_streak"], "xp": xs["total"],
        "games": one("select count(*) from games where source = 'coach'"),
        "wins": one("select count(*) from games where source = 'coach' and " + won),
        "top_win": one("select max(level) from games where source = 'coach' and " + won),
        "clean": clean,
        "imported": one("select count(*) from games where source = 'chesscom'"),
        "levelups": one("select count(*) from xp where kind = 'levelup'"),
        "mastered": one("select count(distinct note) from xp where kind = 'levelup' and note like '% level 5'"),
        "openings": one("select count(*) from openings where box >= 3"),
    }


def badge_json(b, at=None, have=None):
    bid, group, name, desc, icon, measure, target = b
    d = {"id": bid, "group": group, "name": name, "desc": desc, "icon": icon, "target": target, "earned": at}
    if have is not None:
        d["have"] = min(have, target)
    return d


def check_badges(con, xs, silent=False):
    """Store badges just earned; return the ones the page hasn't announced yet."""
    earned = {r["id"] for r in con.execute("select id from badges")}
    if len(earned) < len(BADGES):
        m = badge_measures(con, xs)
        now = time.time()
        for b in BADGES:
            if b[0] not in earned and m[b[5]] >= b[6]:
                con.execute("insert or ignore into badges (id, at, seen) values (?, ?, ?)", (b[0], now, 1 if silent else 0))
    unseen = {r["id"]: r["at"] for r in con.execute("select id, at from badges where seen = 0")}
    return [badge_json(b, unseen[b[0]]) for b in BADGES if b[0] in unseen]


def api_badges(q):
    """Every badge: earned ones with the date, the rest with how far along you are."""
    with db() as con:
        xs = xp_state(con)
        m = badge_measures(con, xs)
        at = {r["id"]: r["at"] for r in con.execute("select id, at from badges")}
    return {"badges": [badge_json(b, at.get(b[0]), m[b[5]]) for b in BADGES], "new_badges": xs["new_badges"]}


def api_badges_seen(b):
    with db() as con:
        con.executemany("update badges set seen = 1 where id = ?", [(i,) for i in b.get("ids", [])])
    return {"ok": True}


# ---------------------------------------------------------------- read aloud (Kokoro)
#
# A natural-sounding voice for Read aloud, free and offline: Kokoro-82M, run by
# voice_worker.py in its own Python (app/voice/.venv; tools/install_kokoro.sh
# sets it up). Started on first use and kept running. Without it, the page
# uses the Mac's own voices.

VOICE_DIR = HERE / "voice"
VOICE_PY = VOICE_DIR / ".venv" / "bin" / "python"
# The voices offered in Settings (Kokoro has more): name, accent, and how it sounds.
KOKORO_VOICES = [
    ("af_heart", "Heart", "US", "warm, clear"), ("af_bella", "Bella", "US", "bright"),
    ("af_sarah", "Sarah", "US", "calm"), ("am_michael", "Michael", "US", "steady"),
    ("am_fenrir", "Fenrir", "US", "deep"), ("bf_emma", "Emma", "UK", "gentle"),
    ("bf_isabella", "Isabella", "UK", "crisp"), ("bm_george", "George", "UK", "classic"),
]


class Voice:
    def __init__(self):
        self.proc = None
        self.lock = threading.Lock()

    def installed(self):
        return VOICE_PY.exists() and (VOICE_DIR / "kokoro-v1.0.onnx").exists() and (VOICE_DIR / "voices-v1.0.bin").exists()

    def _start(self):
        self.proc = subprocess.Popen([str(VOICE_PY), "-I", str(HERE / "voice_worker.py")], cwd=str(HERE),
                                     stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True, bufsize=1)
        ready = json.loads(self.proc.stdout.readline() or "{}")
        if not ready.get("ready"):
            self.proc = None
            raise RuntimeError("the voice didn't start")

    def speak(self, text, voice, speed):
        with self.lock:
            for attempt in (1, 2):   # restart once if it died
                try:
                    if not self.proc or self.proc.poll() is not None:
                        self._start()
                    self.proc.stdin.write(json.dumps({"text": text, "voice": voice, "speed": speed}) + "\n")
                    self.proc.stdin.flush()
                    out = json.loads(self.proc.stdout.readline() or "{}")
                    if "wav" in out:
                        import base64
                        return base64.b64decode(out["wav"])
                    raise RuntimeError(out.get("error") or "no audio")
                except (BrokenPipeError, ValueError):
                    self.proc = None
                    if attempt == 2:
                        raise


voice = Voice()
SPOKEN = OrderedDict()   # (text, voice, speed) → WAV, the most recent 300: repeated lines play at once


def spoken(text, v, speed):
    key = (text, v, round(speed, 2))
    if key in SPOKEN:
        SPOKEN.move_to_end(key)
        return SPOKEN[key]
    wav = voice.speak(text, v, speed)
    SPOKEN[key] = wav
    while len(SPOKEN) > 300:
        SPOKEN.popitem(last=False)
    return wav


def api_voice(q):
    """Whether the Kokoro voice is set up, and its voices for Settings."""
    return {"installed": voice.installed(),
            "voices": [{"id": "kokoro:" + v, "name": n, "accent": a, "about": d} for v, n, a, d in KOKORO_VOICES]}


def api_speak(b):
    """Speak a sentence or two with Kokoro: the audio as WAV."""
    text = (b.get("text") or "").strip()[:600]
    if not text or not voice.installed():
        return {"error": "no voice"}
    v = (b.get("voice") or "kokoro:af_heart").split(":")[-1]
    if v not in {k for k, *_ in KOKORO_VOICES}:
        v = "af_heart"
    speed = max(0.7, min(1.4, float(b.get("speed") or 1.0)))
    return spoken(text, v, speed), "audio/wav"


def api_home(q):
    now = time.time()
    with db() as con:
        due = con.execute("select count(*) n from puzzles where due <= ? and not hidden", (now,)).fetchone()["n"]
        total = con.execute("select count(*) n from puzzles").fetchone()["n"]
        games = con.execute("""select id, source, played_at, white, black, user_color, result, blunders, mistakes,
                               inaccuracies, accuracy, analysed from games order by played_at desc limit 30""").fetchall()
        week = con.execute("select kind, count(*) n, sum(ok) ok from activity where at > ? group by kind", (now - 7 * DAY,)).fetchall()
        # Today's practice so far (since local midnight), for Today's plan.
        import datetime
        midnight = datetime.datetime.combine(datetime.date.today(), datetime.time.min).timestamp()
        today = {r["kind"]: r["n"] for r in con.execute("select kind, count(*) n from activity where at >= ? group by kind", (midnight,))}
        days = [r["d"] for r in con.execute("select distinct date(at, 'unixepoch', 'localtime') d from activity order by d desc limit 60")]
        kinds = {r["kind"]: r["n"] for r in con.execute("select kind, count(*) n from puzzles group by kind")}
    # Streak: consecutive days with any practice, ending today or yesterday.
    streak = 0
    import datetime
    day = datetime.date.today()
    if days and days[0] != day.isoformat():
        day -= datetime.timedelta(days=1)
    for d in days:
        if d == day.isoformat():
            streak += 1
            day -= datetime.timedelta(days=1)
        elif d < day.isoformat():
            break
    with db() as con:
        xs = xp_state(con)
    return {"puzzles_due": due, "puzzles_total": total, "games": [dict(g) for g in games],
            "week": {r["kind"]: {"n": r["n"], "ok": r["ok"] or 0} for r in week}, "today": today, "streak": xs["streak"],
            "xp": xs, "puzzle_kinds": kinds, "jobs": api_jobs(None)}


ROUTES = {
    ("GET", "/api/version"): api_version,
    ("GET", "/api/settings"): api_settings,
    ("POST", "/api/settings"): api_settings_save,
    ("POST", "/api/analyse"): api_analyse,
    ("POST", "/api/play"): api_play,
    ("POST", "/api/judge"): api_judge,
    ("POST", "/api/prefetch"): api_prefetch,
    ("GET", "/api/games"): api_games,
    ("POST", "/api/games"): api_game_save,
    ("POST", "/api/chesscom/fetch"): api_chesscom_fetch,
    ("POST", "/api/chesscom/import"): api_chesscom_import,
    ("GET", "/api/jobs"): api_jobs,
    ("GET", "/api/puzzles"): api_puzzles,
    ("GET", "/api/mistakes"): api_mistakes,
    ("GET", "/api/puzzles/prev-missing"): api_prev_missing,
    ("POST", "/api/puzzles/prev"): api_prev_save,
    ("GET", "/api/openings"): api_openings,
    ("POST", "/api/openings"): api_opening_result,
    ("GET", "/api/home"): api_home,
    ("GET", "/api/xp"): api_xp,
    ("GET", "/api/library/pick"): api_library_pick,
    ("GET", "/api/library/progress"): api_library_progress,
    ("GET", "/api/library/mixed"): api_library_mixed,
    ("GET", "/api/checks/pick"): api_checks_pick,
    ("POST", "/api/xp"): api_xp_award,
    ("GET", "/api/badges"): api_badges,
    ("GET", "/api/ladder"): api_ladder,
    ("GET", "/api/voice"): api_voice,
    ("POST", "/api/speak"): api_speak,
    ("POST", "/api/badges/seen"): api_badges_seen,
}
PATTERNS = [
    (("POST", r"/api/puzzles/(\d+)/answer"), api_puzzle_answer),
    (("POST", r"/api/puzzles/(\d+)/hide"), api_puzzle_hide),
    (("POST", r"/api/library/(\w+)/answer"), api_library_answer),
    (("POST", r"/api/checks/(\w+)/answer"), api_checks_answer),
]


def main():
    if not STOCKFISH.exists():
        print("Stockfish is missing: expected it at %s" % STOCKFISH, file=sys.stderr)
    init_db()
    threading.Thread(target=worker, daemon=True).start()
    if voice.installed():   # load the Read aloud voice now, so the first sentence isn't slow
        threading.Thread(target=lambda: voice.speak("Ready.", "af_heart", 1.0), daemon=True).start()
    queue_unanalysed()
    srv = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    srv.daemon_threads = True
    print("Chess Coach on http://127.0.0.1:%d/" % PORT, flush=True)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()

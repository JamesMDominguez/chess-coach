"""Keep a small, well-liked set of Lichess puzzles for the skill path.

    curl -s https://database.lichess.org/lichess_db_puzzle.csv.zst | zstd -dc \\
      | python3 tools/filter_lichess.py > library.jsonl

Reads the Lichess puzzle CSV (CC0) from stdin and writes one JSON object per
line: {id, fen, moves, rating, popularity, themes, concept}. Keeps up to PER_BAND
puzzles per path step in each rating band, and stops reading as soon as every
band is full (so the download can end early).
"""
import csv
import json
import sys

BANDS = [(600, 800), (800, 1000), (1000, 1200), (1200, 1400), (1400, 1600)]
PER_BAND = 60

# Lichess theme → path step. Checked in this order (a puzzle goes to the first match).
CONCEPT_OF = [
    ("mate", {"mateIn1", "mateIn2", "backRankMate"}),
    ("fork", {"fork"}),
    ("pin", {"pin", "skewer"}),
    ("hanging", {"hangingPiece"}),
    ("win", {"discoveredAttack", "deflection", "attraction", "capturingDefender", "doubleCheck"}),
    ("defend", {"defensiveMove"}),   # split into Save your piece / Stop the threat by the app
]


def main():
    want = {c: [0] * len(BANDS) for c, _ in CONCEPT_OF}
    total = 0
    seen = 0
    reader = csv.reader(sys.stdin)
    for row in reader:
        seen += 1
        if row[0] == "PuzzleId":
            continue
        try:
            pid, fen, moves, rating, dev, pop, plays, themes = row[0], row[1], row[2], int(row[3]), int(row[4]), int(row[5]), int(row[6]), row[7]
        except (ValueError, IndexError):
            continue
        if dev > 100 or pop < 80 or plays < 500:
            continue
        ms = moves.split()
        if len(ms) > 7:          # the opponent's move + at most 3 of yours
            continue
        band = next((i for i, (lo, hi) in enumerate(BANDS) if lo <= rating < hi), None)
        if band is None:
            continue
        tags = set(themes.split())
        if "mate" in tags and not tags & {"mateIn1", "mateIn2"}:
            continue             # longer mates are too long for this level
        concept = next((c for c, ts in CONCEPT_OF if tags & ts), None)
        if concept is None or want[concept][band] >= PER_BAND:
            continue
        want[concept][band] += 1
        total += 1
        print(json.dumps({"id": pid, "fen": fen, "moves": ms, "rating": rating, "popularity": pop,
                          "themes": themes, "concept": concept}), flush=False)
        if all(n >= PER_BAND for bands in want.values() for n in bands):
            break
    sys.stdout.flush()
    print("kept %d puzzles after reading %d rows: %s" % (total, seen, json.dumps(want)), file=sys.stderr)


if __name__ == "__main__":
    main()

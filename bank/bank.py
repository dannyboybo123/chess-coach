"""Cut the lichess puzzle database (CC0) down to a themed bank at his level: site/data/bank/<theme>.json."""
import csv
import io
import json
from collections import defaultdict
from itertools import zip_longest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "data" / "bank" / "lichess_db_puzzle.csv.zst"
OUT = ROOT / "site" / "data" / "bank"
THEMES = ["mateIn1", "mateIn2", "fork", "pin", "skewer", "discoveredAttack", "hangingPiece", "trappedPiece",
          "backRankMate", "deflection", "attraction", "capturingDefender", "exposedKing", "defensiveMove", "advantage"]


def select(rows, themes=THEMES, per_theme=300, lo=800, hi=2000, min_pop=80, min_plays=500) -> dict:
    """keep good puzzles in [lo, hi], spread evenly over 100-point rating bands, at most per_theme each."""
    pool: dict = defaultdict(lambda: defaultdict(list))
    want = set(themes)
    for r in rows:
        rating = int(r["Rating"])
        if not lo <= rating <= hi or int(r["Popularity"]) < min_pop or int(r["NbPlays"]) < min_plays:
            continue
        tags = r["Themes"].split()
        for t in want.intersection(tags):
            band = pool[t][rating // 100]
            if len(band) < per_theme:
                band.append({"id": r["PuzzleId"], "fen": r["FEN"], "moves": r["Moves"].split(),
                             "rating": rating, "themes": tags})
    out = {}
    for t in themes:
        bands = [pool[t][b] for b in sorted(pool[t])]
        picked = [x for row in zip_longest(*bands) for x in row if x]   # round-robin over bands
        out[t] = picked[:per_theme]
    return out


def main() -> None:
    import zstandard
    with open(SRC, "rb") as f:
        text = io.TextIOWrapper(zstandard.ZstdDecompressor().stream_reader(f), encoding="utf-8")
        out = select(csv.DictReader(text))
    OUT.mkdir(parents=True, exist_ok=True)
    for t, items in out.items():
        (OUT / f"{t}.json").write_text(json.dumps(items, separators=(",", ":")), encoding="utf-8")
        print(t, len(items))


if __name__ == "__main__":
    main()

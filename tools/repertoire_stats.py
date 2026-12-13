"""Which openings he really plays: his most common first moves as White, and his answers to 1.e4 and 1.d4, with scores.

Run: py -I tools/repertoire_stats.py  (reads data/lichess.json and data/chesscom.json)."""
import json
import sys
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from fetch.fetch import normalise_chesscom, normalise_lichess  # noqa: E402


def result(o, site, color):
    if site == "lichess":
        w = o.get("winner")
        return 0.5 if not w else (1.0 if w[0] == color else 0.0)
    me = o["white" if color == "w" else "black"]["result"]
    return 1.0 if me == "win" else 0.5 if me in ("agreed", "repetition", "stalemate", "insufficient", "50move", "timevsinsufficient") else 0.0


def main():
    data = ROOT / "data"
    games = []
    for site, f, norm in (("lichess", "lichess.json", normalise_lichess), ("chesscom", "chesscom.json", normalise_chesscom)):
        for o in json.loads((data / f).read_text(encoding="utf-8")):
            g = norm(o)
            if g:
                games.append((g, result(o, site, g.color)))
    recent = sorted(games, key=lambda x: x[0].played_ms)[-1500:]
    for label, pick in (("WHITE", lambda g: g.color == "w"),
                        ("BLACK vs 1.e4", lambda g: g.color == "b" and g.pgn_moves[:1] == ["e4"]),
                        ("BLACK vs 1.d4", lambda g: g.color == "b" and g.pgn_moves[:1] == ["d4"])):
        sel = [(g, r) for g, r in recent if pick(g) and len(g.pgn_moves) >= 10]
        print(f"\n{label}: {len(sel)} of his last 1500 games")
        for depth in (2, 4, 6, 8):
            c, s = Counter(), defaultdict(float)
            for g, r in sel:
                k = " ".join(g.pgn_moves[:depth]); c[k] += 1; s[k] += r
            print(f"  first {depth} plies:", "; ".join(f"{k} {n} ({100 * s[k] / n:.0f}%)" for k, n in c.most_common(5)))


if __name__ == "__main__":
    main()

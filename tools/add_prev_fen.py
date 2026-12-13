"""One-off (13 Dec 2026): give every puzzle built before then its prev_fen, the position before the opponent's move,
so the page can play that move out like lichess. Rebuilt from the downloaded games; a puzzle whose game is missing
or does not match is left without it (the page then opens it as before).

Run: py -I tools/add_prev_fen.py   (rewrites data/puzzles_full.json and site/data/puzzles.json)"""
import json
import sys
from pathlib import Path

import chess

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))


def prev_fen_for(game, ply: int, fen: str, last_move: str | None) -> str | None:
    """fen before move `ply - 1` of the game, if playing last_move there gives the puzzle's fen."""
    if not last_move or ply < 1 or ply > len(game.pgn_moves):
        return None
    b = chess.Board()
    for san in game.pgn_moves[: ply - 1]:
        b.push_san(san)
    prev = b.fen()
    try:
        m = chess.Move.from_uci(last_move)
    except ValueError:
        return None
    if m not in b.legal_moves:
        return None
    b.push(m)
    return prev if b.fen() == fen else None


def main():
    from fetch.fetch import normalise_chesscom, normalise_lichess
    from publish.nightly import trim
    data = ROOT / "data"
    games = {}
    for f, norm in (("lichess.json", normalise_lichess), ("chesscom.json", normalise_chesscom)):
        for o in json.loads((data / f).read_text(encoding="utf-8")):
            g = norm(o)
            if g:
                games[g.id] = g
    full = json.loads((data / "puzzles_full.json").read_text(encoding="utf-8"))
    found = 0
    for p in full:
        if p.get("prev_fen"):
            found += 1; continue
        gid, ply = p["id"].rsplit("-", 1)
        g = games.get(gid)
        pf = prev_fen_for(g, int(ply), p["fen"], p.get("last_move")) if g else None
        if pf:
            p["prev_fen"] = pf; found += 1
    (data / "puzzles_full.json").write_text(json.dumps(full, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    site = ROOT / "site" / "data" / "puzzles.json"
    site.write_text(json.dumps([trim(p) if "answers" in p else p for p in full], ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{found} of {len(full)} puzzles have prev_fen")


if __name__ == "__main__":
    main()

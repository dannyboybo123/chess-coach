"""Build the drill data the page reads (13 Dec 2026): opening lines with where he usually leaves them, positions from
his lost games where he was +3, and the basic endgames, each checked by Stockfish.

Run: py -I -m drills.build   (writes site/data/openings.json, wins.json, endgames.json)"""
import datetime as dt
import json
import sys
from collections import Counter
from pathlib import Path

import chess
import chess.engine

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
LINES = ROOT / "drills" / "lines.json"
ENDGAMES = ROOT / "drills" / "endgames.json"
LI_USER = "danielzakharov97"
WIN_MIN, WIN_MAX = 300, 900          # +3 to +9: clearly winning, not yet a forced mate


def group(line: dict) -> str:
    return "w" if line["side"] == "w" else f"b-{line['moves'][0]}"


def interleave(lines: list) -> list:
    """new lines come White, Black vs 1.e4, Black vs 1.d4, White, ... so each day mixes all three."""
    groups: dict[str, list] = {}
    for l in lines:
        groups.setdefault(group(l), []).append(l)
    order = [g for g in ("w", "b-e4", "b-d4") if g in groups] + [g for g in groups if g not in ("w", "b-e4", "b-d4")]
    out = []
    while any(groups[g] for g in order):
        for g in order:
            if groups[g]:
                out.append(groups[g].pop(0))
    return out


def leave_point(line: dict, games: list, min_n: int = 3) -> dict | None:
    """his first move in the line that he plays in under half of his games reaching it (games = SAN lists, his colour)."""
    mine = 0 if line["side"] == "w" else 1
    for ply in range(mine, len(line["moves"]), 2):
        reach = [g for g in games if len(g) > ply and g[:ply] == line["moves"][:ply]]
        if len(reach) < min_n:
            return None
        kept = sum(g[ply] == line["moves"][ply] for g in reach)
        if kept * 2 < len(reach):
            played = Counter(g[ply] for g in reach if g[ply] != line["moves"][ply]).most_common(1)[0][0]
            return {"ply": ply, "played": played, "n": len(reach)}
    return None


def _cp(a: dict) -> int | None:
    return a.get("eval") if "eval" in a else None


def _spot(gid: str, moves: list, color: str, after: list, url: str, played_ms: int, min_ply: int) -> dict | None:
    """first position (his move, after move 8) where he was +3..+9; after[i] = cp from White's side after move i."""
    sign = 1 if color == "w" else -1
    b = chess.Board()
    prev_fen, last = None, None
    for i, san in enumerate(moves):
        mine = (i % 2 == 0) == (color == "w")
        if mine and i >= min_ply and i - 1 < len(after):
            cp = after[i - 1]
            if cp is not None and WIN_MIN <= sign * cp <= WIN_MAX:
                return {"id": f"{gid}-{i}", "fen": b.fen(), "prev_fen": prev_fen, "last_move": last, "side": color,
                        "cp": sign * cp, "played": san, "game_url": url,
                        "date": dt.datetime.fromtimestamp(played_ms / 1000).strftime("%Y-%m-%d")}
        prev_fen = b.fen()
        m = b.push_san(san)
        last = m.uci()
    return None


def win_spot(o: dict, user: str = LI_USER, min_ply: int = 16) -> dict | None:
    """from a raw lichess game with lichess's analysis, in a game he did not win."""
    an, moves = o.get("analysis"), o.get("moves", "").split()
    if not an or not moves:
        return None
    color = "w" if o["players"]["white"].get("user", {}).get("id") == user else "b"
    if o.get("winner") == ("white" if color == "w" else "black"):
        return None
    return _spot(o["id"], moves, color, [_cp(a) for a in an], f"https://lichess.org/{o['id']}", o["createdAt"], min_ply)


def win_spot_game(g, after: list | None, min_ply: int = 16) -> dict | None:
    """from a nightly game (either site) with the scores the nightly already computed."""
    if g.won or not after:
        return None
    return _spot(g.id, g.pgn_moves, g.color, after, g.url, g.played_ms, min_ply)


def check_endgame(e: dict, eng, ms: int = 1500) -> bool:
    """mate/promote goals must be winning for him, hold goals must be a draw with best play (PC Stockfish)."""
    b = chess.Board(e["fen"])
    info = eng.sf.analyse(b, chess.engine.Limit(time=ms / 1000))
    cp = info["score"].pov(chess.WHITE if e["side"] == "w" else chess.BLACK).score(mate_score=10000)
    return cp >= 500 if e["goal"] in ("mate", "promote") else abs(cp) <= 100


def main():
    from fetch.fetch import normalise_chesscom, normalise_lichess
    data = ROOT / "data"
    li_raw = json.loads((data / "lichess.json").read_text(encoding="utf-8"))
    games = [g for g in (normalise_lichess(o) for o in li_raw) if g]
    games += [g for g in (normalise_chesscom(o) for o in json.loads((data / "chesscom.json").read_text(encoding="utf-8"))) if g]
    recent = sorted(games, key=lambda g: g.played_ms)[-1500:]
    lines = interleave(json.loads(LINES.read_text(encoding="utf-8")))
    for l in lines:
        l["leave"] = leave_point(l, [g.pgn_moves for g in recent if g.color == l["side"]])
    out = ROOT / "site" / "data"
    (out / "openings.json").write_text(json.dumps(lines, ensure_ascii=False), encoding="utf-8")

    wins = [s for s in (win_spot(o) for o in li_raw) if s]
    wins.sort(key=lambda s: s["date"], reverse=True)           # his recent habits first
    (out / "wins.json").write_text(json.dumps(wins, ensure_ascii=False), encoding="utf-8")

    from engine.engine import Engine
    ends = json.loads(ENDGAMES.read_text(encoding="utf-8"))
    with Engine() as eng:
        bad = [e["id"] for e in ends if not check_endgame(e, eng)]
    if bad:
        raise SystemExit(f"endgames not the result they claim: {bad}")
    (out / "endgames.json").write_text(json.dumps(ends, ensure_ascii=False), encoding="utf-8")
    print(f"{len(lines)} lines ({sum(1 for l in lines if l['leave'])} with a leave point), {len(wins)} win positions, {len(ends)} endgames")


if __name__ == "__main__":
    main()

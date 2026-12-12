"""Progress lines for the page: ratings over time and simple drops per game, written to site/data/progress.json."""
import datetime as dt
import json
import urllib.request
from collections import defaultdict
from pathlib import Path

import chess

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "site" / "data" / "progress.json"
VALUE = {chess.PAWN: 1, chess.KNIGHT: 3, chess.BISHOP: 3, chess.ROOK: 5, chess.QUEEN: 9, chess.KING: 0}


def _day(ms: int) -> str:
    return dt.datetime.fromtimestamp(ms / 1000).strftime("%Y-%m-%d")


def lichess_series(history: list, name: str) -> list:
    for h in history:
        if h["name"] == name:
            return sorted([f"{y:04d}-{m + 1:02d}-{d:02d}", r] for y, m, d, r in h["points"])
    return []


def site_series(rows: list, site: str, speed: str) -> list:
    """last rating of each day."""
    per_day = {}
    for r in sorted(rows, key=lambda r: r["played_ms"]):
        if r["site"] == site and r["speed"] == speed and r.get("rating"):
            per_day[_day(r["played_ms"])] = r["rating"]
    return [[d, v] for d, v in sorted(per_day.items())]


def weekly_drops(rows: list) -> list:
    weeks = defaultdict(list)
    for r in rows:
        if r.get("drops") is None:
            continue
        d = dt.date.fromisoformat(_day(r["played_ms"]))
        weeks[(d - dt.timedelta(days=d.weekday())).isoformat()].append(r["drops"])
    return [[w, round(sum(v) / len(v), 2)] for w, v in sorted(weeks.items())]


def _loose(board: chess.Board, color: chess.Color) -> set:
    """his pieces (not pawns/king) attacked and either undefended or attacked by a cheaper piece."""
    out = set()
    for sq, pc in board.piece_map().items():
        if pc.color != color or pc.piece_type in (chess.KING, chess.PAWN):
            continue
        att = board.attackers(not color, sq)
        if att and (not board.attackers(color, sq) or min(VALUE[board.piece_at(s).piece_type] for s in att) < VALUE[pc.piece_type]):
            out.add(sq)
    return out


def is_simple_drop(err) -> bool:
    """the 12 Dec diagnosis rule: he moved a piece onto an attacked square, or left an attacked piece there."""
    board = chess.Board(err.fen_before)
    me = board.turn
    before = _loose(board, me)
    move = chess.Move.from_uci(err.played)
    board.push(move)
    after = _loose(board, me)
    return move.to_square in after or bool(after & before)


def fetch_history(user: str = "danielzakharov97") -> list:
    req = urllib.request.Request(f"https://lichess.org/api/user/{user}/rating-history",
                                 headers={"User-Agent": "personal-chess-study-script"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read().decode("utf-8"))


def build(history: list, rows: list) -> dict:
    # lichess's rating-history endpoint returned [] for him on 12 Dec 2026: fall back to his game records
    return {"lichess_rapid": lichess_series(history, "Rapid") or site_series(rows, "lichess", "rapid"),
            "lichess_blitz": lichess_series(history, "Blitz") or site_series(rows, "lichess", "blitz"),
            "chesscom_rapid": site_series(rows, "chesscom", "rapid"), "drops_per_game": weekly_drops(rows)}


def write(history: list, rows: list, out: Path = OUT) -> None:
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(build(history, rows), separators=(",", ":")), encoding="utf-8")

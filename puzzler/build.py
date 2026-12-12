"""Turn one of his errors into a puzzle whose every legal answer is judged in advance.

Theme labels come from lichess-puzzler's tagger (vendor/lichess_puzzler, AGPL-3.0)."""
import datetime as dt
import sys
from pathlib import Path

import chess
import chess.engine
import chess.pgn

from engine.engine import Engine, ErrorPos, wc, MATE_CP

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "vendor" / "lichess_puzzler" / "tagger"))
from cook import cook  # noqa: E402
from model import Puzzle as LPuzzle  # noqa: E402

OK_LOSS, KEEP_PLAYED, MAX_OK = 0.1, 0.2, 3
DEPTH = 12  # fixed depth, not time: same answers every run


def judge_moves(board: chess.Board, eng: Engine, depth: int = DEPTH) -> dict:
    """every legal move -> {"cp": from the mover's side, "loss": wc lost vs best, "pv": [uci]}."""
    n = board.legal_moves.count()
    fresh = object()  # a new game object makes python-chess send ucinewgame: empty hash, same answers every run
    info = eng.sf.analyse(board, chess.engine.Limit(depth=depth), multipv=n, game=fresh)
    out = {}
    for i in info:
        if not i.get("pv"):
            continue
        out[i["pv"][0].uci()] = {"cp": i["score"].pov(board.turn).score(mate_score=MATE_CP),
                                 "pv": [m.uci() for m in i["pv"]]}
    for m in board.legal_moves:      # safety net: evaluate any move multipv did not return
        if m.uci() not in out:
            r = eng.sf.analyse(board, chess.engine.Limit(depth=depth), root_moves=[m], game=fresh)
            out[m.uci()] = {"cp": r["score"].pov(board.turn).score(mate_score=MATE_CP), "pv": [x.uci() for x in r.get("pv", [m])]}
    best = max(v["cp"] for v in out.values())
    for v in out.values():
        v["loss"] = round(wc(best) - wc(v["cp"]), 3)
    return out


def tags_for(fen: str, line: list[str], solver_cp: int) -> list[str]:
    """lichess tagger on a line whose first move is the trigger and the rest is the solver's answer."""
    if len(line) < 2:
        return []
    line = line[: len(line) if len(line) % 2 == 0 else len(line) - 1]
    g = chess.pgn.Game()
    g.setup(chess.Board(fen))
    node = g
    for u in line:
        node = node.add_variation(chess.Move.from_uci(u))
    try:
        return sorted(set(cook(LPuzzle("x", g, max(solver_cp, 1)))))
    except Exception:
        return []


def build_puzzle(err: ErrorPos, eng: Engine) -> dict | None:
    board = chess.Board(err.fen_before)
    moves = judge_moves(board, eng)
    played = moves.get(err.played)
    ok = [u for u, v in moves.items() if v["loss"] < OK_LOSS]
    if not played or played["loss"] < KEEP_PLAYED or len(ok) > MAX_OK:
        return None
    best = max(moves, key=lambda u: moves[u]["cp"])
    answers = {}
    for u, v in moves.items():
        a = {"ok": v["loss"] < OK_LOSS, "loss": v["loss"], "refutation": [], "tags": []}
        if v["loss"] >= KEEP_PLAYED:
            a["refutation"] = v["pv"][1:4] if len(v["pv"]) >= 4 else v["pv"][1:2]
            a["tags"] = tags_for(err.fen_before, [u] + a["refutation"], -v["cp"])
        answers[u] = a
    kind = "missed" if err.missed_win and err.fen_prev and err.last_move else "avoid"
    if kind == "missed":
        line = [err.last_move] + moves[best]["pv"][:3]
        tags = tags_for(err.fen_prev, line, moves[best]["cp"])
    else:
        tags = answers[err.played]["tags"]
    return {"id": f"{err.game_id}-{err.ply}", "fen": err.fen_before, "side": "w" if board.turn else "b",
            "last_move": err.last_move, "kind": kind, "best": best, "answers": answers, "tags": tags,
            "played": err.played, "game_url": "", "date": dt.date.today().isoformat()}

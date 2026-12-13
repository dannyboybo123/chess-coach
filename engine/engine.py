"""Find his mistakes and blunders in a game (lichess thresholds on winning chances)."""
import math
import os
import shutil
from dataclasses import dataclass
from pathlib import Path

import chess
import chess.engine

ROOT = Path(__file__).resolve().parent.parent
MATE_CP = 10000
START_CP = 20


def wc(cp: int) -> float:
    """lichess winning chances in [-1, 1] from the side the cp is for."""
    return 2 / (1 + math.exp(-0.00368208 * cp)) - 1


def judge(drop: float) -> str | None:
    return "blunder" if drop >= 0.3 else "mistake" if drop >= 0.2 else None


def stockfish_path() -> str | None:
    p = os.environ.get("STOCKFISH")
    env = ROOT / ".env"
    if not p and env.exists():
        for line in env.read_text(encoding="utf-8").splitlines():
            if line.startswith("STOCKFISH="):
                p = line.split("=", 1)[1].strip()
    if p and Path(p).exists():
        return p
    return shutil.which("stockfish")


def _cp(score: chess.engine.PovScore, pov: chess.Color) -> int:
    return score.pov(pov).score(mate_score=MATE_CP)


class Engine:
    def __init__(self, path: str | None = None):
        self.path = path or stockfish_path()
        if not self.path:
            raise FileNotFoundError("Stockfish not found (set STOCKFISH in .env)")

    def __enter__(self):
        self.sf = chess.engine.SimpleEngine.popen_uci(self.path)
        return self

    def __exit__(self, *exc):
        self.sf.quit()

    def multipv(self, board: chess.Board, n: int, ms: int) -> list[tuple[chess.Move, int]]:
        """best n moves with cp from the side to move."""
        info = self.sf.analyse(board, chess.engine.Limit(time=ms / 1000), multipv=n)
        return [(i["pv"][0], _cp(i["score"], board.turn)) for i in info if i.get("pv")]

    def eval(self, board: chess.Board, ms: int) -> int:
        """cp from White's side."""
        if board.is_game_over():
            o = board.outcome()
            return 0 if o.winner is None else (MATE_CP if o.winner else -MATE_CP)
        return _cp(self.sf.analyse(board, chess.engine.Limit(time=ms / 1000))["score"], chess.WHITE)


@dataclass
class ErrorPos:
    game_id: str
    ply: int
    fen_before: str
    played: str
    best: str
    drop: float
    kind: str
    missed_win: bool
    last_move: str | None = None
    fen_prev: str | None = None


def _lichess_cp(a: dict) -> int:
    if "eval" in a:
        return a["eval"]
    return MATE_CP if a["mate"] > 0 else -MATE_CP


def evals(game, eng: Engine | None, ms: int = 150) -> list | None:
    """cp from White's side after each move: lichess's analysis when the game has it, else Stockfish."""
    board = chess.Board()
    moves = [board.push_san(san) for san in game.pgn_moves]
    n = len(moves)
    an = game.lichess_evals
    if an and len(an) >= n - 1:
        return [_lichess_cp(an[i]) if i < len(an) else None for i in range(n)]
    if eng:
        b = chess.Board()
        after = []
        for m in moves:
            b.push(m)
            after.append(eng.eval(b, ms))
        return after
    return None


def find_errors(game, eng: Engine | None, ms: int = 150, after: list | None = None) -> list[ErrorPos]:
    board = chess.Board()
    moves = []
    for san in game.pgn_moves:
        moves.append(board.push_san(san))
    an = game.lichess_evals
    after = after if after is not None else evals(game, eng, ms)
    if after is None:
        return []
    mine = chess.WHITE if game.color == "w" else chess.BLACK
    out: list[ErrorPos] = []
    board = chess.Board()
    prev_drop = 0.0
    fen_prev = None
    for i, m in enumerate(moves):
        before_cp = START_CP if i == 0 else after[i - 1]
        if after[i] is None or before_cp is None:
            fen_prev = board.fen()
            board.push(m); continue
        sign = 1 if board.turn == chess.WHITE else -1
        drop = wc(sign * before_cp) - wc(sign * after[i])
        kind = judge(drop)
        if board.turn == mine and kind:
            best = (an[i].get("best") if an and i < len(an) else None)
            if not best and eng:
                best = eng.multipv(board, 1, ms)[0][0].uci()
            if best and best != m.uci():
                out.append(ErrorPos(game.id, i, board.fen(), m.uci(), best, round(drop, 3), kind,
                                    prev_drop >= 0.2 and wc(sign * before_cp) >= 0.3,
                                    moves[i - 1].uci() if i else None, fen_prev))
        prev_drop = drop
        fen_prev = board.fen()
        board.push(m)
    return out

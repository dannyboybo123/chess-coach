import chess
import pytest

from engine.engine import Engine, ErrorPos, stockfish_path

pytestmark = [pytest.mark.engine, pytest.mark.skipif(not stockfish_path(), reason="Stockfish not installed")]

from puzzler.build import build_puzzle, judge_moves  # noqa: E402

# 1.e4 d5 2.exd5 Qxd5 3.Nc3 Qa5 4.d4 Nf6 5.Nf3 Bg4 6.h3 Bxf3 — White must recapture.
PREV = "rn2kb1r/ppp1pppp/5n2/q7/3P2b1/2N2N1P/PPP2PP1/R1BQKB1R b KQkq - 0 6"
FEN = "rn2kb1r/ppp1pppp/5n2/q7/3P4/2N2b1P/PPP2PP1/R1BQKB1R w KQkq - 0 7"


def _err(played: str, fen=FEN, prev=PREV, last="g4f3", missed=False) -> ErrorPos:
    return ErrorPos("g1", 12, fen, played, "d1f3", 0.6, "blunder", missed, last, prev)


@pytest.fixture(scope="module")
def eng():
    with Engine() as e:
        yield e


def test_not_recapturing_is_an_avoid_puzzle(eng):
    p = build_puzzle(_err("a2a3"), eng)
    assert p["kind"] == "avoid" and p["side"] == "w" and p["last_move"] == "g4f3"
    assert not p["answers"]["a2a3"]["ok"]
    assert p["answers"]["a2a3"]["cp"] < p["answers"]["d1f3"]["cp"]
    assert p["answers"]["a2a3"]["refutation"]          # black's punishing line
    assert p["answers"]["a2a3"]["tags"]                # lichess tagger labelled it
    assert p["tags"] == p["answers"]["a2a3"]["tags"]


# From his game qIwOHVbY: his bishop on c5 is attacked by the d6 pawn; two retreats keep it.
G18 = ErrorPos("qIwOHVbY", 18, "r1bqk2r/ppp3p1/2np4/2B1p1pp/2B1P1n1/2NP4/PPP2PPP/R2Q1RK1 w kq - 0 10", "d1f3", "c5e3",
               0.706, "blunder", False, "f6g5", "r1bqk2r/ppp3p1/2np1p2/2B1p1Np/2B1P1n1/2NP4/PPP2PPP/R2Q1RK1 b kq - 0 9")
G20 = ErrorPos("qIwOHVbY", 20, "r1bqk2r/ppp3p1/2np1n2/2B1p1pp/2B1P3/2NP1Q2/PPP2PPP/R4RK1 w kq - 2 11", "c5b4", "c5a3",
               0.648, "blunder", False, "g4f6", "r1bqk2r/ppp3p1/2np4/2B1p1pp/2B1P1n1/2NP1Q2/PPP2PPP/R4RK1 b kq - 1 10")


def test_also_good_move_ok(eng):
    p = build_puzzle(G18, eng)
    ok = {u for u, a in p["answers"].items() if a["ok"]}
    assert ok == {"c5e3", "c5a3"}                      # both safe retreats count as correct


def test_hanging_piece_avoid(eng):
    p = build_puzzle(G20, eng)
    assert p["kind"] == "avoid" and "hangingPiece" in p["answers"]["c5b4"]["tags"]


def test_too_many_ok_moves_rejected(eng):
    fen = "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2"
    assert build_puzzle(ErrorPos("g2", 2, fen, "f1a6", "g1f3", 0.4, "blunder", False, "e7e5", None), eng) is None


def test_promotion_uci(eng):
    keys = judge_moves(chess.Board("8/4P3/8/8/8/8/k7/4K3 w - - 0 1"), eng)
    assert {"e7e8q", "e7e8n"} <= set(keys)

"""Data for the drills added on 13 Dec 2026: opening lines, positions he was winning, basic endgames."""
import json

import chess
import pytest

from drills.build import interleave, leave_point, win_spot, check_endgame, LINES, ENDGAMES
from engine.engine import stockfish_path, Engine


def test_every_opening_line_is_legal():
    for line in json.loads(LINES.read_text(encoding="utf-8")):
        b = chess.Board()
        for san in line["moves"]:
            b.push_san(san)                       # raises on an illegal or ambiguous move
        assert line["side"] in ("w", "b") and line["name"]


def test_new_lines_alternate_white_black_e4_black_d4():
    lines = [{"id": i, "side": s, "moves": m} for i, s, m in
             [("w1", "w", ["e4"]), ("w2", "w", ["e4"]), ("e1", "b", ["e4"]), ("d1", "b", ["d4"]), ("e2", "b", ["e4"])]]
    assert [x["id"] for x in interleave(lines)] == ["w1", "e1", "d1", "w2", "e2"]


def test_leave_point_is_where_he_usually_plays_something_else():
    line = {"side": "w", "moves": ["e4", "e5", "Nf3", "Nc6", "Bb5", "Nf6", "O-O"]}
    games = [["e4", "e5", "Nf3", "Nc6", "Bb5", "Nf6", "Bxc6"]] * 4 + [["e4", "e5", "Nf3", "Nc6", "Bb5", "Nf6", "O-O"]]
    assert leave_point(line, games) == {"ply": 6, "played": "Bxc6", "n": 5}
    assert leave_point(line, [["e4", "e5", "Nf3", "Nc6", "Bb5", "Nf6", "O-O"]] * 4) is None


def _game(moves, evals, color="w", winner="black"):
    return {"id": "g1", "createdAt": 1765584000000, "winner": winner, "moves": " ".join(moves),
            "analysis": [{"eval": e} for e in evals], "players": {"white": {"user": {"id": "danielzakharov97" if color == "w" else "x"}},
                                                                 "black": {"user": {"id": "x" if color == "w" else "danielzakharov97"}}}}


MOVES = ["e4", "e5", "Nf3", "Nc6", "Bc4", "Nd4", "Nxe5", "Qg5", "Nxf7", "Qxg2", "Rf1", "Qxe4+", "Be2", "Nf3#"]


def test_win_spot_is_the_first_position_where_he_was_three_up_in_a_game_he_lost():
    evals = [20, 30, 25, 30, 40, 200, 350, 500, 450, 400, 100, -200, -900, -10000]
    s = win_spot(_game(MOVES, evals), "danielzakharov97", min_ply=4)
    # white's turns before ply 4, 6 were under +3; before ply 8 (Nxf7) the eval after Black's Qg5 was +5
    b = chess.Board()
    for m in MOVES[:8]:
        b.push_san(m)
    assert s["fen"] == b.fen() and s["side"] == "w" and s["cp"] == 500 and s["played"] == "Nxf7"
    assert s["last_move"] == b.peek().uci() and s["id"] == "g1-8"


def test_no_win_spot_in_a_won_game_or_without_three_up():
    evals = [20, 30, 25, 30, 40, 200, 350, 500, 450, 400, 100, -200, -900, -10000]
    assert win_spot(_game(MOVES, evals, winner="white"), "danielzakharov97", min_ply=4) is None
    assert win_spot(_game(MOVES, [20] * 14), "danielzakharov97", min_ply=4) is None


@pytest.mark.engine
@pytest.mark.skipif(not stockfish_path(), reason="Stockfish not installed")
def test_every_endgame_is_the_result_it_claims():
    with Engine() as eng:
        for e in json.loads(ENDGAMES.read_text(encoding="utf-8")):
            assert check_endgame(e, eng), e["id"]


def test_win_spot_from_a_nightly_game_uses_the_engine_scores():
    from drills.build import win_spot_game
    from fetch.fetch import Game
    evals = [20, 30, 25, 30, 40, 200, 350, 500, 450, 400, 100, -200, -900, -10000]
    g = Game("chesscom", "123", 1765584000000, "w", MOVES, "blitz", None, "https://www.chess.com/game/live/123", won=False)
    s = win_spot_game(g, evals, min_ply=4)
    assert s["id"] == "123-8" and s["cp"] == 500 and s["played"] == "Nxf7"
    assert s["game_url"] == "https://www.chess.com/game/live/123" and s["date"] == "2025-12-13"
    g.won = True
    assert win_spot_game(g, evals, min_ply=4) is None
    g.won = False
    assert win_spot_game(g, None, min_ply=4) is None

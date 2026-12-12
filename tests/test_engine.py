import json
from pathlib import Path

import chess
import pytest

from engine.engine import wc, judge, find_errors, Engine, stockfish_path
from fetch.fetch import normalise_lichess

FX = Path(__file__).parent / "fixtures"
GAME = normalise_lichess(json.loads((FX / "lichess_3.ndjson").read_text(encoding="utf-8").splitlines()[0]))


def test_wc_values():
    assert wc(0) == 0
    assert round(wc(300), 3) == 0.502
    assert wc(-300) == -wc(300)


def test_threshold_mistake():
    assert judge(0.35) == "blunder"
    assert judge(0.25) == "mistake"
    assert judge(0.15) is None


def test_find_errors_from_lichess_evals():
    errs = find_errors(GAME, None)
    by_ply = {e.ply: e for e in errs}
    assert set(by_ply) == {31, 35}          # his moves only (he is black): Qg4 mistake, Qxg2+ blunder
    assert by_ply[35].kind == "blunder" and by_ply[31].kind == "mistake"
    b = chess.Board(by_ply[35].fen_before)
    assert b.turn == chess.BLACK and b.san(chess.Move.from_uci(by_ply[35].played)) == "Qxg2+"
    assert by_ply[35].best and by_ply[35].best != by_ply[35].played
    prev = chess.Board(by_ply[35].fen_prev)
    prev.push_uci(by_ply[35].last_move)
    assert prev.fen() == by_ply[35].fen_before


@pytest.mark.engine
@pytest.mark.skipif(not stockfish_path(), reason="Stockfish not installed")
def test_find_errors_with_engine_on_hung_knight():
    from fetch.fetch import Game
    g = Game("lichess", "t1", 0, "w", ["e4", "e5", "Nf3", "d6", "Nxe5", "dxe5"], "blitz", None, "")
    with Engine() as eng:
        errs = find_errors(g, eng)
    assert [e.ply for e in errs] == [4] and errs[0].kind == "blunder"

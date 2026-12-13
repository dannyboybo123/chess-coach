import copy, json
from pathlib import Path

from fetch.fetch import normalise_lichess, normalise_chesscom

FX = Path(__file__).parent / "fixtures"
LI = [json.loads(l) for l in (FX / "lichess_3.ndjson").read_text(encoding="utf-8").splitlines() if l.strip()]
CC = json.loads((FX / "chesscom_month.json").read_text(encoding="utf-8"))["games"]


def test_lichess_normalised():
    g = normalise_lichess(LI[0])
    assert g.site == "lichess" and g.id == "AjWgcOI4"
    assert len(g.pgn_moves) == 37
    assert g.color == "b"  # white is xstcrs, so he is black
    assert g.lichess_evals and "eval" in g.lichess_evals[0]
    assert normalise_lichess(LI[1]).lichess_evals is None
    assert g.rating == LI[0]["players"]["black"]["rating"]


def test_chesscom_pgn_parsed():
    g = normalise_chesscom(CC[0], "odin_valkiri123")
    assert g.site == "chesscom" and g.color in ("w", "b")
    assert len(g.pgn_moves) > 5 and g.pgn_moves[0][0] in "abcdefghNBRQKO"
    assert g.lichess_evals is None
    assert g.rating == CC[0]["white" if g.color == "w" else "black"]["rating"]


def test_skips_variants_and_empty():
    v = copy.deepcopy(LI[0]); v["variant"] = "chess960"
    e = copy.deepcopy(LI[0]); e["moves"] = ""
    a = copy.deepcopy(LI[0]); a["status"] = "aborted"
    assert normalise_lichess(v) is None
    assert normalise_lichess(e) is None
    assert normalise_lichess(a) is None
    r = copy.deepcopy(CC[0]); r["rules"] = "chess960"
    d = copy.deepcopy(CC[0]); d["time_class"] = "daily"
    n = copy.deepcopy(CC[0]); n["pgn"] = ""
    assert normalise_chesscom(r, "odin_valkiri123") is None
    assert normalise_chesscom(d, "odin_valkiri123") is None
    assert normalise_chesscom(n, "odin_valkiri123") is None


def test_games_know_whether_he_won():
    assert normalise_lichess(LI[0]).won is False            # he is black, white won
    assert normalise_lichess(LI[1]).won is False            # he is white, black won
    assert normalise_chesscom(CC[0], "odin_valkiri123").won is False   # he was checkmated
    w = copy.deepcopy(LI[0]); w["winner"] = "black"
    assert normalise_lichess(w).won is True

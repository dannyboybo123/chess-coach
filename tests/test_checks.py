from fetch.fetch import Game
from progress.checks import opening_check, game_check, merge_checks

RUY = {"id": "ruy", "side": "w", "moves": "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6".split()}
BERLIN = {"id": "berlin", "side": "w", "moves": "e4 e5 Nf3 Nc6 Bb5 Nf6 O-O".split()}
SCOTCH = {"id": "scotch", "side": "b", "moves": "e4 e5 Nf3 Nc6 d4 exd4 Nxd4".split()}
LINES = [RUY, BERLIN, SCOTCH]


def test_he_left_the_line_on_his_own_move():
    c = opening_check("e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6".split(), "w", LINES)
    assert c == {"lines": ["ruy"], "left": True, "ply": 6, "played": "Bxc6"}


def test_the_opponent_leaving_the_line_is_not_his_mistake():
    c = opening_check("e4 e5 Nf3 Nc6 Bb5 d6 c3".split(), "w", LINES)
    assert c["left"] is False and set(c["lines"]) == {"ruy", "berlin"}


def test_a_line_played_to_its_end_is_kept():
    c = opening_check("e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O".split(), "w", LINES)
    assert c == {"lines": ["ruy"], "left": False, "ply": 8}


def test_only_lines_of_his_colour_and_at_least_two_moves_in():
    assert opening_check("d4 d5".split(), "w", LINES) is None
    assert opening_check("e4 c5".split(), "w", LINES) is None          # one move in common is any 1.e4 game
    assert opening_check("e4 e5 Nf3 Nc6 d4 Nf6".split(), "b", LINES)["played"] == "Nf6"


def test_a_game_row_has_what_the_page_needs():
    g = Game("chesscom", "77", 1765000000000, "w", "e4 e5 Nf3 Nc6 Bb5 a6 Bxc6".split(), "rapid", None, "u", 900, won=False)
    after = [20, 30, 25, 40, 310, 50, -200]                           # +3.1 once, then lost
    r = game_check(g, after, ["fork", "short", "fork"], 1, LINES, {"fork", "pin"})
    assert r["site"] == "chesscom" and r["id"] == "77" and r["ms"] == 1765000000000
    assert r["up3"] is True and r["won"] is False and r["drops"] == 1
    assert r["tags"] == ["fork"]                                       # only puzzle themes, once each
    assert r["opening"]["left"] is True
    black = Game("lichess", "b1", 1, "b", ["e4"], "blitz", None, "u", 900, won=True)
    assert game_check(black, [310], [], 0, LINES, set())["up3"] is False   # +3 for White is -3 for him
    assert game_check(black, None, [], 0, LINES, set())["up3"] is None     # no scores: unknown


def test_merge_keeps_one_row_per_game_and_drops_old_ones():
    old = [{"site": "lichess", "id": "a", "ms": 100, "v": 1}, {"site": "lichess", "id": "x", "ms": 1}]
    new = [{"site": "lichess", "id": "a", "ms": 100, "v": 2}, {"site": "chesscom", "id": "b", "ms": 200}]
    out = merge_checks(old, new, oldest_ms=50)
    assert [(r["id"], r.get("v")) for r in out] == [("a", 2), ("b", None)]

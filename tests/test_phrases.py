import copy, json
from pathlib import Path

from phrases.phrases import phrase, attach, pick_tag

P20, P18 = json.loads((Path(__file__).parent / "fixtures" / "puzzles_2.json").read_text(encoding="utf-8"))


def test_hanging_phrase():
    # his game qIwOHVbY: Bb4 is taken by the knight on c6
    assert phrase(P20, "c5b4") == "Bb4 leaves your bishop on b4 undefended — Nxb4 takes it."


def test_ok_phrases():
    assert phrase(P18, "c5e3") == "✓ Best."
    assert phrase(P18, "c5a3") == "✓ Also good. Best was Be3."


def test_specific_tag_wins():
    assert pick_tag(["advantage", "fork", "short"]) == "fork"
    assert pick_tag(["short", "mateIn2", "fork"]) == "mate"
    assert pick_tag(["short", "long"]) is None


def test_fallback():
    p = copy.deepcopy(P18)
    p["answers"]["d1f3"]["tags"] = []
    s = phrase(p, "d1f3")
    assert s.startswith("Qf3 loses about ") and s.endswith(" pawns — Be3 was safer.")


def test_attach_fills_every_answer():
    p = attach(copy.deepcopy(P20))
    assert all("phrase" in a for a in p["answers"].values())
    assert p["best_phrase"]


def test_rank_names_are_proper_ordinals():
    from phrases.phrases import ordinal
    assert [ordinal(n) for n in (1, 2, 3, 4, 8)] == ["1st", "2nd", "3rd", "4th", "8th"]


def test_pin_tag_without_a_pin_after_the_reply_does_not_print_the_move_list():
    p = copy.deepcopy(P20)
    p["answers"]["c5b4"]["tags"] = ["pin"]            # the pin is not on the board right after Nxb4
    s = phrase(p, "c5b4")
    assert "walks into a pin on the" not in s and s.startswith("Bb4 loses about ")

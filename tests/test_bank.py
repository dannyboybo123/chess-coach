import csv
from pathlib import Path

from bank.bank import select, THEMES

ROWS = list(csv.DictReader(open(Path(__file__).parent / "fixtures" / "puzzles_20.csv", encoding="utf-8")))


def test_filter_and_cap():
    out = select(ROWS, themes=THEMES, per_theme=2, lo=800, hi=2000, min_pop=80, min_plays=500)
    for theme, items in out.items():
        assert theme in THEMES and len(items) <= 2
        for it in items:
            src = next(r for r in ROWS if r["PuzzleId"] == it["id"])
            assert 800 <= it["rating"] <= 2000
            assert int(src["Popularity"]) >= 80 and int(src["NbPlays"]) >= 500
            assert theme in it["themes"] and it["moves"] == src["Moves"].split()


def test_spread_across_rating_bands():
    rows = [dict(PuzzleId=str(i), FEN="8/8/8/8/8/8/8/K6k w - - 0 1", Moves="a1a2 h1h2", Rating=str(r),
                 Popularity="90", NbPlays="900", Themes="fork") for i, r in enumerate([810, 820, 830, 1510, 1990])]
    out = select(rows, themes=["fork"], per_theme=3, lo=800, hi=2000, min_pop=80, min_plays=500)
    bands = {it["rating"] // 100 for it in out["fork"]}
    assert len(out["fork"]) == 3 and bands == {8, 15, 19}

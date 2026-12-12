import datetime as dt
import sys
from pathlib import Path

from progress.progress import lichess_series, site_series, weekly_drops, is_simple_drop, build

sys.path.insert(0, str(Path(__file__).parent))
from test_puzzler import G18, G20  # noqa: E402  (positions from his game qIwOHVbY)

HISTORY = [{"name": "Rapid", "points": [[2026, 11, 3, 1290], [2022, 0, 5, 1330]]},   # month is 0-based
           {"name": "Blitz", "points": [[2026, 7, 10, 1143]]}]


def ms(day: str) -> int:
    return int(dt.datetime.fromisoformat(day).timestamp() * 1000)


def test_progress_shape():
    assert lichess_series(HISTORY, "Rapid") == [["2022-01-05", 1330], ["2026-12-03", 1290]]
    rows = [{"site": "chesscom", "speed": "rapid", "played_ms": ms("2026-12-02"), "rating": 931},
            {"site": "chesscom", "speed": "rapid", "played_ms": ms("2026-12-01"), "rating": 920},
            {"site": "chesscom", "speed": "blitz", "played_ms": ms("2026-12-01"), "rating": 640}]
    assert site_series(rows, "chesscom", "rapid") == [["2026-12-01", 920], ["2026-12-02", 931]]


def test_drops_averaged_per_iso_week():
    rows = [{"played_ms": ms("2026-12-07"), "drops": 2}, {"played_ms": ms("2026-12-09"), "drops": 0},
            {"played_ms": ms("2026-12-14"), "drops": 1}, {"played_ms": ms("2026-12-15"), "drops": None}]
    assert weekly_drops(rows) == [["2026-12-07", 1.0], ["2026-12-14", 1.0]]


def test_simple_drop_rule():
    assert is_simple_drop(G20) is True     # Bb4: moved the bishop onto a square the knight takes
    assert is_simple_drop(G18) is True     # Qf3: left the attacked bishop on c5


def test_build_writes_all_series():
    out = build(HISTORY, [])
    assert set(out) == {"lichess_rapid", "lichess_blitz", "chesscom_rapid", "drops_per_game"}


def test_lichess_lines_fall_back_to_game_records():
    rows = [{"site": "lichess", "speed": "blitz", "played_ms": ms("2026-08-10"), "rating": 1143}]
    assert build([], rows)["lichess_blitz"] == [["2026-08-10", 1143]]

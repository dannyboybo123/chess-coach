import datetime as dt

from publish.nightly import run, merge_puzzles


def _site(tmp_path):
    (tmp_path / "site" / "data").mkdir(parents=True)
    (tmp_path / "data").mkdir()
    f = tmp_path / "site" / "data" / "puzzles.json"
    f.write_text('[{"id": "old-1"}]', encoding="utf-8")
    return f


def test_past_deadline_builds_nothing(tmp_path):
    f = _site(tmp_path)
    now = dt.datetime(2026, 12, 13, 0, 6)
    called = []
    r = run(now, now.replace(minute=5), root=tmp_path, fetcher=lambda since: called.append(1) or [],
            engine_path=lambda: "sf", publish=False)
    assert r.reason == "deadline" and not called
    assert f.read_text(encoding="utf-8") == '[{"id": "old-1"}]'


def test_missing_stockfish_leaves_site_unchanged(tmp_path):
    f = _site(tmp_path)
    now = dt.datetime(2026, 12, 12, 23, 0)
    r = run(now, now + dt.timedelta(minutes=65), root=tmp_path, fetcher=lambda since: [],
            engine_path=lambda: None, publish=False)
    assert r.reason == "no-stockfish"
    assert f.read_text(encoding="utf-8") == '[{"id": "old-1"}]'
    assert "no-stockfish" in (tmp_path / "data" / "nightly.log").read_text(encoding="utf-8")


def test_merge_dedupes_by_id_new_wins():
    out = merge_puzzles([{"id": "a", "v": 1}, {"id": "b"}], [{"id": "a", "v": 2}, {"id": "c"}])
    assert [p["id"] for p in out] == ["a", "b", "c"] and out[0]["v"] == 2


import pytest  # noqa: E402
from engine.engine import stockfish_path  # noqa: E402
from fetch.fetch import Game  # noqa: E402
import publish.nightly as nightly  # noqa: E402


def test_fetch_failure_ends_cleanly(tmp_path):
    f = _site(tmp_path)
    now = dt.datetime(2026, 12, 12, 23, 0)

    def boom(since):
        raise OSError("chess.com 429")
    r = run(now, now + dt.timedelta(minutes=65), root=tmp_path, fetcher=boom, engine_path=lambda: "sf", publish=False)
    assert r.reason == "fetch-failed" and "429" in " ".join(r.notes)
    assert f.read_text(encoding="utf-8") == '[{"id": "old-1"}]'


@pytest.mark.engine
@pytest.mark.skipif(not stockfish_path(), reason="Stockfish not installed")
def test_one_bad_game_does_not_stop_the_night(tmp_path):
    _site(tmp_path)
    bad = Game("chesscom", "bad", 1, "w", ["e4", "Kz9"], "blitz", None, "u")       # unreadable move
    good = Game("lichess", "good", 2, "w", ["e4", "e5"], "blitz", None, "u", 1100)
    now = dt.datetime(2026, 12, 12, 23, 0)
    r = run(now, now + dt.timedelta(minutes=65), root=tmp_path, fetcher=lambda since: [bad, good], publish=False,
            history_fetcher=lambda: [])
    assert r.games == 1 and any("bad" in n for n in r.notes)
    assert (tmp_path / "data" / "state.json").read_text() == '{"last_ms": 2}'
    assert (tmp_path / "site" / "data" / "progress.json").exists()


def test_publish_never_prompts_and_refuses_without_puzzles(tmp_path, monkeypatch):
    calls = []

    class R:
        def __init__(self, out=""):
            self.stdout, self.returncode = out, 0

    def fake(args, **kw):
        calls.append((args, kw))
        if args[1] == "ls-files":
            return R("")                       # puzzles.json not tracked
        return R("abc")
    monkeypatch.setattr(nightly.subprocess, "run", fake)
    assert nightly._publish(tmp_path) is False
    assert not any(a[1] == "push" for a, _ in calls)
    assert all(kw["env"]["GIT_TERMINAL_PROMPT"] == "0" and kw["timeout"] for _, kw in calls)


def test_published_puzzle_is_trimmed_to_what_the_page_uses():
    import json as _json
    from pathlib import Path as _P
    full = _json.loads((_P(__file__).parent / "fixtures" / "puzzles_2.json").read_text(encoding="utf-8"))[0]
    for a in full["answers"].values():
        a["phrase"] = "x"
    t = nightly.trim(full)
    assert set(t) == {"id", "fen", "side", "last_move", "kind", "best", "tags", "date", "game_url", "answers"}
    assert all(set(a) == {"ok", "phrase"} for a in t["answers"].values())
    assert len(_json.dumps(t)) < len(_json.dumps(full)) / 2

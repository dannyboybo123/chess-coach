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

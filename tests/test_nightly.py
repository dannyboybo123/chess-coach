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
    (tmp_path / "data" / "state.json").write_text('{"lichess": 0, "chesscom": 0}')
    r = run(now, now + dt.timedelta(minutes=65), root=tmp_path, fetcher=lambda since: [bad, good], publish=False,
            history_fetcher=lambda: [])
    assert r.games == 1 and any("bad" in n for n in r.notes)
    import json as _j
    st = _j.loads((tmp_path / "data" / "state.json").read_text())
    assert st["lichess"] == 2 and st["chesscom"] == 1      # the unreadable game is not retried every night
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
    assert set(t) == {"id", "fen", "prev_fen", "side", "last_move", "kind", "best", "tags", "date", "game_url", "answers"}
    assert all(set(a) == {"ok", "phrase"} for a in t["answers"].values())
    assert len(_json.dumps(t)) < len(_json.dumps(full)) / 2


def _real_game():
    import json as _j
    from pathlib import Path as _P
    from fetch.fetch import normalise_lichess
    return normalise_lichess(_j.loads((_P(__file__).parent / "fixtures" / "lichess_qIwOHVbY.json").read_text(encoding="utf-8")))


def test_a_fresh_lock_stops_a_second_run(tmp_path):
    f = _site(tmp_path)
    (tmp_path / "data" / "nightly.lock").write_text(dt.datetime.now().isoformat())
    now = dt.datetime(2026, 12, 12, 23, 0)
    r = run(now, now + dt.timedelta(minutes=65), root=tmp_path, fetcher=lambda s: [], engine_path=lambda: "sf", publish=False)
    assert r.reason == "locked" and f.read_text(encoding="utf-8") == '[{"id": "old-1"}]'


def test_a_stale_lock_is_ignored_and_removed(tmp_path):
    _site(tmp_path)
    lock = tmp_path / "data" / "nightly.lock"
    lock.write_text((dt.datetime.now() - dt.timedelta(hours=4)).isoformat())
    now = dt.datetime(2026, 12, 12, 23, 0)
    r = run(now, now + dt.timedelta(minutes=65), root=tmp_path, fetcher=lambda s: [], engine_path=lambda: None, publish=False)
    assert r.reason == "no-stockfish" and not lock.exists()


def test_without_state_the_run_starts_three_days_back(tmp_path):
    _site(tmp_path)
    seen = []
    now = dt.datetime(2026, 12, 12, 23, 0)

    def fetcher(since):
        seen.append(since)
        raise OSError("stop here")
    run(now, now + dt.timedelta(minutes=65), root=tmp_path, fetcher=fetcher, engine_path=lambda: "sf", publish=False)
    three = int((now - dt.timedelta(days=3)).timestamp() * 1000)
    assert seen == [{"lichess": three, "chesscom": three}]


def test_old_state_format_is_read_for_both_sites(tmp_path):
    _site(tmp_path)
    (tmp_path / "data" / "state.json").write_text('{"last_ms": 77}')
    assert nightly._state(tmp_path, dt.datetime(2026, 12, 12)) == {"lichess": 77, "chesscom": 77}


def test_game_rows_are_deduplicated_when_read(tmp_path):
    p = tmp_path / "games.jsonl"
    p.write_text('{"site":"lichess","id":"a","drops":1}\n{"site":"lichess","id":"a","drops":2}\n{"site":"chesscom","id":"a","drops":0}\n')
    rows = nightly.read_rows(p)
    assert len(rows) == 2 and next(r for r in rows if r["site"] == "lichess")["drops"] == 2


@pytest.mark.engine
@pytest.mark.skipif(not stockfish_path(), reason="Stockfish not installed")
def test_real_game_makes_published_puzzles(tmp_path):
    _site(tmp_path)
    g = _real_game()
    now = dt.datetime(2026, 12, 12, 23, 0)
    r = run(now, now + dt.timedelta(minutes=65), root=tmp_path, fetcher=lambda s: [g], publish=False, history_fetcher=lambda: [])
    import json as _j
    site = _j.loads((tmp_path / "site" / "data" / "puzzles.json").read_text(encoding="utf-8"))
    ids = {p["id"] for p in site}
    assert r.games == 1 and r.puzzles >= 2 and {"qIwOHVbY-18", "qIwOHVbY-20"} <= ids
    p20 = next(p for p in site if p["id"] == "qIwOHVbY-20")
    assert p20["game_url"] == "https://lichess.org/qIwOHVbY" and set(p20["answers"]["c5b4"]) == {"ok", "phrase"}
    # the page opens the puzzle one move earlier and plays the opponent's move (13 Dec 2026)
    assert p20["prev_fen"] == "r1bqk2r/ppp3p1/2np4/2B1p1pp/2B1P1n1/2NP1Q2/PPP2PPP/R4RK1 b kq - 1 10"


@pytest.mark.engine
@pytest.mark.skipif(not stockfish_path(), reason="Stockfish not installed")
def test_deadline_reached_mid_run_keeps_what_was_done(tmp_path):
    _site(tmp_path)
    g1 = _real_game()
    g2 = Game("lichess", "late", g1.played_ms + 1, "w", ["e4", "e5"], "blitz", None, "u", 1100)
    now = dt.datetime(2026, 12, 12, 23, 0)
    ticks = iter([now, now + dt.timedelta(hours=2)])      # second check is past 00:05
    r = run(now, now + dt.timedelta(minutes=65), root=tmp_path, fetcher=lambda s: [g1, g2], publish=False,
            history_fetcher=lambda: [], clock=lambda: next(ticks))
    assert r.games == 1 and "stopped at the deadline" in r.notes and r.puzzles >= 2


def test_backfill_finds_the_position_before_the_opponent_move():
    # puzzles published before 13 Dec 2026 have no prev_fen; tools/add_prev_fen.py rebuilds it from the game
    from tools.add_prev_fen import prev_fen_for
    g = _real_game()
    fen = "r1bqk2r/ppp3p1/2np1n2/2B1p1pp/2B1P3/2NP1Q2/PPP2PPP/R4RK1 w kq - 2 11"
    assert prev_fen_for(g, 20, fen, "g4f6") == "r1bqk2r/ppp3p1/2np4/2B1p1pp/2B1P1n1/2NP1Q2/PPP2PPP/R4RK1 b kq - 1 10"
    assert prev_fen_for(g, 20, fen, "a2a3") is None          # a puzzle that does not match its game is left alone



def test_new_win_positions_go_first_without_repeats():
    out = nightly.merge_wins([{"id": "a", "v": 1}, {"id": "b"}], [{"id": "c"}, {"id": "a", "v": 2}])
    assert [w["id"] for w in out] == ["c", "a", "b"] and out[1]["v"] == 2


@pytest.mark.engine
@pytest.mark.skipif(not stockfish_path(), reason="Stockfish not installed")
def test_the_night_adds_win_positions_from_lost_games(tmp_path):
    import json as _j
    _site(tmp_path)
    (tmp_path / "site" / "data" / "wins.json").write_text('[{"id": "old-9"}]', encoding="utf-8")
    (tmp_path / "data" / "state.json").write_text('{"lichess": 0, "chesscom": 0}')
    moves = "e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O Re1 a6 Bb3 Ba7 h3 h6 Nbd2 Re8 Nf1 Be6".split()
    evals = [{"eval": 400 if i == 15 else 20} for i in range(len(moves))]   # +4 before his 9th move (ply 16)
    lost = Game("lichess", "g1", 5, "w", moves, "blitz", evals, "https://lichess.org/g1", 1100, won=False)
    now = dt.datetime(2026, 12, 12, 23, 0)
    r = run(now, now + dt.timedelta(minutes=65), root=tmp_path, fetcher=lambda s: [lost], publish=False,
            history_fetcher=lambda: [])
    wins = _j.loads((tmp_path / "site" / "data" / "wins.json").read_text(encoding="utf-8"))
    assert [w["id"] for w in wins] == ["g1-16", "old-9"] and r.wins == 1


@pytest.mark.engine
@pytest.mark.skipif(not stockfish_path(), reason="Stockfish not installed")
def test_the_night_checks_each_new_game(tmp_path):
    import json as _j
    _site(tmp_path)
    (tmp_path / "site" / "data" / "openings.json").write_text(
        '[{"id": "ruy", "side": "w", "moves": ["e4", "e5", "Nf3", "Nc6", "Bb5", "a6", "Ba4"]}]', encoding="utf-8")
    now = dt.datetime(2026, 12, 12, 23, 0)
    t = int(now.timestamp() * 1000) - 3600000                              # a game an hour before the run
    (tmp_path / "site" / "data" / "checks.json").write_text(f'[{{"site": "lichess", "id": "old", "ms": {t - 1}}}]',
                                                            encoding="utf-8")
    (tmp_path / "data" / "state.json").write_text('{"lichess": 0, "chesscom": 0}')
    moves = "e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6 O-O f6 d4 exd4 Nxd4 c5 Ne2 Qxd1 Rxd1 Bd7".split()
    evals = [{"eval": 20} for _ in moves]
    g = Game("lichess", "g1", t, "w", moves, "blitz", evals, "https://lichess.org/g1", 1100, won=False)
    run(now, now + dt.timedelta(minutes=65), root=tmp_path, fetcher=lambda s: [g], publish=False,
        history_fetcher=lambda: [])
    rows = _j.loads((tmp_path / "site" / "data" / "checks.json").read_text(encoding="utf-8"))
    assert [r["id"] for r in rows] == ["old", "g1"]
    assert rows[1]["opening"] == {"lines": ["ruy"], "left": True, "ply": 6, "played": "Bxc6"}
    assert rows[1]["up3"] is False and rows[1]["won"] is False

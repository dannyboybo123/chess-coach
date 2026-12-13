"""The nightly build: new games -> his errors -> puzzles with phrases -> progress -> push the site to gh-pages.

Runs from the Windows task "Chess builder" at 23:00 and stops starting new games at 00:05 (PC sleeps 00:15).
`--backfill` builds from the downloaded history once (last 500 games + every lichess game with evals), no deadline."""
import argparse
import os
import datetime as dt
import json
import subprocess
import time
from dataclasses import dataclass, asdict, field
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


@dataclass
class Report:
    reason: str = "ok"
    games: int = 0
    errors: int = 0
    puzzles: int = 0
    wins: int = 0
    published: bool = False
    notes: list = field(default_factory=list)


KEEP = ("id", "fen", "prev_fen", "side", "last_move", "kind", "best", "tags", "date", "game_url")


def trim(p: dict) -> dict:
    """the published copy: only what the page reads; the full puzzle stays in data/puzzles_full.json."""
    t = {k: p.get(k) for k in KEEP}
    t["answers"] = {u: {"ok": a["ok"], "phrase": a.get("phrase", "")} for u, a in p["answers"].items()}
    return t


def merge_puzzles(old: list, new: list) -> list:
    byid = {p["id"]: p for p in old}
    order = [p["id"] for p in old]
    for p in new:
        if p["id"] not in byid:
            order.append(p["id"])
        byid[p["id"]] = p
    return [byid[i] for i in order]


def merge_wins(old: list, new: list) -> list:
    """new positions first (his recent habits), no id twice."""
    ids = {w["id"] for w in new}
    return new + [w for w in old if w["id"] not in ids]


def _log(root: Path, r: Report, started: dt.datetime) -> None:
    (root / "data").mkdir(parents=True, exist_ok=True)
    with open(root / "data" / "nightly.log", "a", encoding="utf-8") as f:
        f.write(json.dumps({"at": started.isoformat(timespec="seconds"), **asdict(r)}) + "\n")


SITES = ("lichess", "chesscom")
LOCK_STALE = dt.timedelta(hours=3)
CHECK_DAYS = 120                                        # game checks kept for the page


def _state(root: Path, now: dt.datetime | None = None) -> dict:
    """last game time per site (ms). No file yet: start three days back, not from his first game."""
    p = root / "data" / "state.json"
    if p.exists():
        st = json.loads(p.read_text())
        if "last_ms" in st:                                 # the format before 12 Dec
            return {s: st["last_ms"] for s in SITES}
        return {s: st.get(s, 0) for s in SITES}
    start = int(((now or dt.datetime.now()) - dt.timedelta(days=3)).timestamp() * 1000)
    return {s: start for s in SITES}


def read_rows(path: Path) -> list:
    """games.jsonl, one row per (site, id): a repeated or crashed run must not count a game twice."""
    if not path.exists():
        return []
    rows = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        if line.strip():
            r = json.loads(line)
            rows[(r["site"], r["id"])] = r
    return list(rows.values())


def _publish(root: Path) -> bool:
    env = {**os.environ, "GIT_TERMINAL_PROMPT": "0", "GCM_INTERACTIVE": "never"}   # never wait for a sign-in at night
    git = lambda *a: subprocess.run(["git", *a], cwd=root, capture_output=True, text=True, env=env, timeout=300)
    git("add", "site")
    if not git("ls-files", "site/data/puzzles.json").stdout.strip():
        return False                                   # never push a site without its puzzles
    git("commit", "-m", f"data: nightly {dt.date.today().isoformat()}", "--", "site")
    split = git("subtree", "split", "--prefix", "site", "HEAD").stdout.strip()
    return bool(split) and git("push", "-f", "origin", f"{split}:refs/heads/gh-pages").returncode == 0


def run(now: dt.datetime, deadline: dt.datetime | None, root: Path = ROOT, **kw) -> Report:
    """one run at a time: a fresh lock file (under 3 h old) means another run is busy."""
    if deadline and now >= deadline:
        r = Report(reason="deadline"); _log(root, r, now); return r
    lock = root / "data" / "nightly.lock"
    lock.parent.mkdir(parents=True, exist_ok=True)
    if lock.exists():
        try:
            age = dt.datetime.now() - dt.datetime.fromisoformat(lock.read_text().strip())
        except ValueError:
            age = LOCK_STALE
        if age < LOCK_STALE:
            r = Report(reason="locked"); _log(root, r, now); return r
    lock.write_text(dt.datetime.now().isoformat())
    try:
        return _run(now, deadline, root, **kw)
    finally:
        lock.unlink(missing_ok=True)


def _run(now, deadline, root, fetcher=None, engine_path=None, publish=True, games=None, history_fetcher=None,
         clock=None) -> Report:
    r = Report()
    t_start = time.monotonic()
    clock = clock or (lambda: now + dt.timedelta(seconds=time.monotonic() - t_start))
    from engine.engine import stockfish_path
    path = (engine_path or stockfish_path)()
    if not path:
        r.reason = "no-stockfish"; _log(root, r, now); return r

    from engine.engine import Engine, find_errors, evals
    from drills.build import win_spot_game
    from puzzler.build import build_puzzle
    from phrases.phrases import attach
    from progress.progress import is_simple_drop, write as write_progress, fetch_history
    from progress.checks import game_check, merge_checks

    if games is None:
        from fetch.fetch import fetch_new
        try:
            games = (fetcher or fetch_new)(_state(root, now))
        except Exception as ex:
            r.reason = "fetch-failed"; r.notes.append(str(ex)); _log(root, r, now); return r
    rows_file = root / "data" / "games.jsonl"
    puzzles_file = root / "site" / "data" / "puzzles.json"
    new_puzzles, new_wins, last_ms = [], [], _state(root, now)
    wins_file = root / "site" / "data" / "wins.json"
    old_wins = json.loads(wins_file.read_text(encoding="utf-8")) if wins_file.exists() else []
    checks_file = root / "site" / "data" / "checks.json"
    old_checks = json.loads(checks_file.read_text(encoding="utf-8")) if checks_file.exists() else []
    lines_file = root / "site" / "data" / "openings.json"
    lines = json.loads(lines_file.read_text(encoding="utf-8")) if lines_file.exists() else []
    themes = {f.stem for f in (root / "site" / "data" / "bank").glob("*.json")}
    new_checks, oldest_ms = [], int((now - dt.timedelta(days=CHECK_DAYS)).timestamp() * 1000)
    full_file = root / "data" / "puzzles_full.json"
    src = full_file if full_file.exists() else puzzles_file
    old = json.loads(src.read_text(encoding="utf-8")) if src.exists() else []

    def checkpoint():   # save what is done so far: a crash or the 70-minute kill loses at most 25 games
        merged = merge_puzzles(old, new_puzzles)
        full_file.write_text(json.dumps(merged, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        puzzles_file.parent.mkdir(parents=True, exist_ok=True)
        puzzles_file.write_text(json.dumps([trim(p) if "answers" in p else p for p in merged], ensure_ascii=False,
                                           separators=(",", ":")), encoding="utf-8")
        if new_wins:
            wins_file.write_text(json.dumps(merge_wins(old_wins, new_wins[::-1]), ensure_ascii=False), encoding="utf-8")
        if new_checks:
            checks_file.write_text(json.dumps(merge_checks(old_checks, new_checks, oldest_ms), ensure_ascii=False,
                                              separators=(",", ":")), encoding="utf-8")
        (root / "data" / "state.json").write_text(json.dumps(last_ms))

    with Engine(path) as eng, open(rows_file, "a", encoding="utf-8") as rows_out:
        for k, g in enumerate(games, 1):
            if deadline and clock() >= deadline:
                r.notes.append("stopped at the deadline"); break
            try:
                after = evals(g, eng)
                errs = find_errors(g, eng, after=after)
                spot = win_spot_game(g, after)
                built = []
                for e in errs:
                    p = build_puzzle(e, eng)
                    if p:
                        p["game_url"] = g.url
                        p["date"] = dt.datetime.fromtimestamp(g.played_ms / 1000).strftime("%Y-%m-%d")
                        built.append(attach(p))
            except Exception as ex:
                r.notes.append(f"skipped {g.site} {g.id}: {type(ex).__name__}: {ex}")
                last_ms[g.site] = max(last_ms[g.site], g.played_ms)   # unreadable now = unreadable tomorrow
                continue
            r.games += 1; r.errors += len(errs)
            new_puzzles += built
            if spot:
                new_wins.append(spot)
            drops = sum(is_simple_drop(e) for e in errs)
            new_checks.append(game_check(g, after, [t for p in built for t in p.get("tags", [])], drops, lines, themes))
            rows_out.write(json.dumps({"site": g.site, "id": g.id, "played_ms": g.played_ms, "speed": g.speed,
                                       "rating": g.rating, "drops": drops}) + "\n")
            last_ms[g.site] = max(last_ms[g.site], g.played_ms)
            if k % 25 == 0:
                rows_out.flush(); checkpoint()
    checkpoint()
    r.puzzles = len(new_puzzles)
    r.wins = len(new_wins)
    rows = read_rows(rows_file)
    try:
        history = (history_fetcher or fetch_history)()
    except Exception as ex:
        history = []; r.notes.append(f"rating history: {ex}")
    write_progress(history, rows, root / "site" / "data" / "progress.json")
    if publish:
        r.published = _publish(root)
    _log(root, r, now)
    return r


def backfill_games(root: Path = ROOT, last: int = 500) -> list:
    from fetch.fetch import normalise_chesscom, normalise_lichess
    data = root / "data"
    cc = [g for g in (normalise_chesscom(x) for x in json.loads((data / "chesscom.json").read_text(encoding="utf-8"))) if g]
    li = [g for g in (normalise_lichess(x) for x in json.loads((data / "lichess.json").read_text(encoding="utf-8"))) if g]
    recent = sorted(cc + li, key=lambda g: g.played_ms)[-last:]
    seen = {(g.site, g.id) for g in recent}
    analysed = [g for g in li if g.lichess_evals and ("lichess", g.id) not in seen]
    return sorted(recent + analysed, key=lambda g: g.played_ms)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--backfill", action="store_true")
    ap.add_argument("--no-publish", action="store_true")
    a = ap.parse_args()
    now = dt.datetime.now()
    if a.backfill:
        rep = run(now, None, games=backfill_games(), publish=not a.no_publish)
    else:
        stop = (now + dt.timedelta(days=1 if now.hour >= 12 else 0)).replace(hour=0, minute=5, second=0, microsecond=0)
        rep = run(now, stop, publish=not a.no_publish)
    print(json.dumps(asdict(rep)))

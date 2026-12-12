"""The nightly build: new games -> his errors -> puzzles with phrases -> progress -> push the site to gh-pages.

Runs from the Windows task "Chess builder" at 23:00 and stops starting new games at 00:05 (PC sleeps 00:15).
`--backfill` builds from the downloaded history once (last 500 games + every lichess game with evals), no deadline."""
import argparse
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
    published: bool = False
    notes: list = field(default_factory=list)


def merge_puzzles(old: list, new: list) -> list:
    byid = {p["id"]: p for p in old}
    order = [p["id"] for p in old]
    for p in new:
        if p["id"] not in byid:
            order.append(p["id"])
        byid[p["id"]] = p
    return [byid[i] for i in order]


def _log(root: Path, r: Report, started: dt.datetime) -> None:
    (root / "data").mkdir(parents=True, exist_ok=True)
    with open(root / "data" / "nightly.log", "a", encoding="utf-8") as f:
        f.write(json.dumps({"at": started.isoformat(timespec="seconds"), **asdict(r)}) + "\n")


def _state(root: Path) -> int:
    p = root / "data" / "state.json"
    return json.loads(p.read_text())["last_ms"] if p.exists() else 0


def _publish(root: Path) -> bool:
    git = lambda *a: subprocess.run(["git", *a], cwd=root, capture_output=True, text=True)
    git("add", "site")
    git("commit", "-m", f"data: nightly {dt.date.today().isoformat()}")
    split = git("subtree", "split", "--prefix", "site", "HEAD").stdout.strip()
    return bool(split) and git("push", "-f", "origin", f"{split}:refs/heads/gh-pages").returncode == 0


def run(now: dt.datetime, deadline: dt.datetime | None, root: Path = ROOT, fetcher=None, engine_path=None,
        publish: bool = True, games=None) -> Report:
    r = Report()
    clock = lambda: now + dt.timedelta(seconds=time.monotonic() - t_start)
    t_start = time.monotonic()
    if deadline and now >= deadline:
        r.reason = "deadline"; _log(root, r, now); return r
    from engine.engine import stockfish_path
    path = (engine_path or stockfish_path)()
    if not path:
        r.reason = "no-stockfish"; _log(root, r, now); return r

    from engine.engine import Engine, find_errors
    from puzzler.build import build_puzzle
    from phrases.phrases import attach
    from progress.progress import is_simple_drop, write as write_progress, fetch_history

    if games is None:
        from fetch.fetch import fetch_new
        games = (fetcher or fetch_new)(_state(root))
    rows_file = root / "data" / "games.jsonl"
    puzzles_file = root / "site" / "data" / "puzzles.json"
    new_puzzles, last_ms = [], _state(root)
    with Engine(path) as eng, open(rows_file, "a", encoding="utf-8") as rows_out:
        for g in games:
            if deadline and clock() >= deadline:
                r.notes.append("stopped at the deadline"); break
            errs = find_errors(g, eng)
            r.games += 1; r.errors += len(errs)
            rows_out.write(json.dumps({"site": g.site, "id": g.id, "played_ms": g.played_ms, "speed": g.speed,
                                       "rating": g.rating, "drops": sum(is_simple_drop(e) for e in errs)}) + "\n")
            for e in errs:
                p = build_puzzle(e, eng)
                if p:
                    p["game_url"] = g.url
                    p["date"] = dt.datetime.fromtimestamp(g.played_ms / 1000).strftime("%Y-%m-%d")
                    new_puzzles.append(attach(p))
            last_ms = max(last_ms, g.played_ms)
    old = json.loads(puzzles_file.read_text(encoding="utf-8")) if puzzles_file.exists() else []
    puzzles_file.parent.mkdir(parents=True, exist_ok=True)
    puzzles_file.write_text(json.dumps(merge_puzzles(old, new_puzzles), ensure_ascii=False, separators=(",", ":")),
                            encoding="utf-8")
    r.puzzles = len(new_puzzles)
    rows = [json.loads(l) for l in rows_file.read_text(encoding="utf-8").splitlines() if l.strip()]
    try:
        history = fetch_history()
    except Exception as ex:
        history = []; r.notes.append(f"rating history: {ex}")
    write_progress(history, rows)
    (root / "data" / "state.json").write_text(json.dumps({"last_ms": last_ms}))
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

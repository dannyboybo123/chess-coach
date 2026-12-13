"""One-off (13 Dec 2026): the game check for the last 30 days of games on both sites, so the Progress page has a
"before the drills" side. Mistake themes come from the puzzles already built from each game, drops from games.jsonl.
Run: py -I tools/seed_checks.py"""
import datetime as dt
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from fetch.fetch import fetch_new  # noqa: E402
from engine.engine import Engine, evals  # noqa: E402
from progress.checks import game_check, merge_checks  # noqa: E402
from publish.nightly import read_rows, CHECK_DAYS  # noqa: E402

data = ROOT / "site" / "data"
since = int((dt.datetime.now() - dt.timedelta(days=30)).timestamp() * 1000)
games = fetch_new({"lichess": since, "chesscom": since})
lines = json.loads((data / "openings.json").read_text(encoding="utf-8"))
themes = {f.stem for f in (data / "bank").glob("*.json")}
tags = {}
for p in json.loads((data / "puzzles.json").read_text(encoding="utf-8")):
    tags.setdefault(p.get("game_url"), []).extend(p.get("tags", []))
drops = {(r["site"], r["id"]): r.get("drops") for r in read_rows(ROOT / "data" / "games.jsonl")}
rows = []
with Engine() as eng:
    for g in games:
        rows.append(game_check(g, evals(g, eng, ms=80), tags.get(g.url, []), drops.get((g.site, g.id)), lines, themes))
f = data / "checks.json"
old = json.loads(f.read_text(encoding="utf-8")) if f.exists() else []
oldest = int((dt.datetime.now() - dt.timedelta(days=CHECK_DAYS)).timestamp() * 1000)
out = merge_checks(old, rows, oldest)
f.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
up = [r for r in rows if r["up3"]]
op = [r for r in rows if r["opening"]]
print(f"{len(games)} games, {len(up)} at +3 ({sum(r['won'] for r in up)} won), {len(op)} in a line "
      f"({sum(not r['opening']['left'] for r in op)} stayed), checks.json {len(old)} -> {len(out)}")

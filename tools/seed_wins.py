"""One-off (13 Dec 2026): add Win positions from the last 30 days of games on both sites, which the nightly had
already passed before it learned to collect them. Run: py -I tools/seed_wins.py"""
import datetime as dt
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from fetch.fetch import fetch_new  # noqa: E402
from engine.engine import Engine, evals  # noqa: E402
from drills.build import win_spot_game  # noqa: E402
from publish.nightly import merge_wins  # noqa: E402

since = int((dt.datetime.now() - dt.timedelta(days=30)).timestamp() * 1000)
games = [g for g in fetch_new({"lichess": since, "chesscom": since}) if not g.won]
spots = []
with Engine() as eng:
    for g in games:
        s = win_spot_game(g, evals(g, eng))
        if s:
            spots.append(s)
spots.sort(key=lambda s: s["date"], reverse=True)
f = ROOT / "site" / "data" / "wins.json"
old = json.loads(f.read_text(encoding="utf-8"))
out = merge_wins(old, spots)
f.write_text(json.dumps(out, ensure_ascii=False), encoding="utf-8")
print(f"{len(games)} games not won, {len(spots)} win positions, wins.json {len(old)} -> {len(out)}")

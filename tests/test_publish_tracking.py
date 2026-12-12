import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def test_site_data_is_not_ignored():
    # `data/` in .gitignore once hid site/data, so the nightly push sent a site with no puzzles
    for f in ("site/data/puzzles.json", "site/data/progress.json", "site/data/bank/fork.json"):
        r = subprocess.run(["git", "check-ignore", "-q", f], cwd=ROOT)
        assert r.returncode == 1, f"{f} is ignored by git"


def test_raw_data_stays_ignored():
    for f in ("data/chesscom.json", ".env"):
        assert subprocess.run(["git", "check-ignore", "-q", f], cwd=ROOT).returncode == 0

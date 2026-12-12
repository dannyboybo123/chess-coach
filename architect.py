"""Gather every module's HANDOFF.md into ARCHITECT.md; exit 1 if a module's code is newer than its notes."""
import datetime as dt
import sys
from pathlib import Path

CODE = {".py", ".js", ".mjs", ".html", ".css", ".sql", ".ps1"}
ROOT = Path(__file__).resolve().parent


def _modules(root: Path) -> list[Path]:
    return sorted(p for p in root.iterdir() if p.is_dir() and (p / "HANDOFF.md").exists())


def _code_mtime(mod: Path) -> float:
    return max((f.stat().st_mtime for f in mod.rglob("*") if f.suffix in CODE and "__pycache__" not in f.parts), default=0.0)


def scan(root: Path) -> list[tuple[str, bool]]:
    return [(m.name, _code_mtime(m) > (m / "HANDOFF.md").stat().st_mtime) for m in _modules(root)]


def _next(handoff: Path) -> str:
    lines = handoff.read_text(encoding="utf-8").splitlines()
    for i, l in enumerate(lines):
        if l.strip().lower() == "## next":
            for n in lines[i + 1:]:
                if n.strip():
                    return n.strip("- ").strip()
    return "-"


def main() -> int:
    day = lambda t: dt.datetime.fromtimestamp(t).strftime("%Y-%m-%d %H:%M") if t else "-"
    rows = ["| module | code changed | notes changed | stale | next |", "|---|---|---|---|---|"]
    stale_any = False
    for m in _modules(ROOT):
        h = m / "HANDOFF.md"
        c = _code_mtime(m)
        stale = c > h.stat().st_mtime
        stale_any |= stale
        rows.append(f"| {m.name} | {day(c)} | {day(h.stat().st_mtime)} | {'YES' if stale else 'no'} | {_next(h)} |")
    (ROOT / "ARCHITECT.md").write_text(
        f"# Architect · {dt.datetime.now():%Y-%m-%d %H:%M}\n\nWritten by `py architect.py` from each module's HANDOFF.md.\n\n"
        + "\n".join(rows) + "\n", encoding="utf-8")
    print("\n".join(rows))
    return 1 if stale_any else 0


if __name__ == "__main__":
    sys.exit(main())

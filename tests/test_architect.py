import os, time
from pathlib import Path

import architect


def _module(root: Path, code_newer: bool) -> None:
    m = root / "m"
    m.mkdir()
    h, c = m / "HANDOFF.md", m / "x.py"
    h.write_text("# m\n## Next\n- do it\n---\n", encoding="utf-8")
    c.write_text("x = 1\n", encoding="utf-8")
    old, new = time.time() - 100, time.time()
    os.utime(h, (new, new) if not code_newer else (old, old))
    os.utime(c, (new, new) if code_newer else (old, old))


def test_stale_module_flagged(tmp_path):
    _module(tmp_path, code_newer=True)
    assert architect.scan(tmp_path) == [("m", True)]


def test_fresh_module_ok(tmp_path):
    _module(tmp_path, code_newer=False)
    assert architect.scan(tmp_path) == [("m", False)]

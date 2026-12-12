# phrases

One plain English sentence per answer, from lichess theme tags + the engine's line. Free, no Claude.

- `phrases/table.json`: tag priority `order`, `wrong` templates per tag, `small`, `fallback`, `ok_best`, `ok_other`, `best_missed`, `best_avoid`, `reasons`. Edit wording here only.
- `phrases/phrases.py`: `pick_tag(tags)`, `phrase(puzzle, uci) -> str`, `attach(puzzle)` adds `answers[u].phrase` and `best_phrase`.
- Example (his game qIwOHVbY): "Bb4 leaves your bishop on b4 undefended — Nxb4 takes it."
- Tests: `tests/test_phrases.py` (fixture `tests/fixtures/puzzles_2.json`, built by puzzler from his game).

## Next
- used by publish/nightly.py (Task 11); page shows `phrase` (Task 7)

---
## Log
- 2026-12-12 built (Task 5). Ruling: answers carry `cp` (puzzler) for the "loses about N pawns" fallback; added `small` row for weaker-but-not-losing moves.
- 2026-12-12 ordinal() for rank names; pin sentence only when a pin is on the board after the reply, else the fallback.

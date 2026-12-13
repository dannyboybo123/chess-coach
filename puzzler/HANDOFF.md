# puzzler

Turns one of his errors into a puzzle where every legal answer is judged in advance.

- `puzzler/build.py`: `judge_moves(board, eng, depth=12) -> {uci: {cp, loss, pv}}` (multipv over all legal moves, fresh engine state each call so results repeat); `tags_for(fen, line, solver_cp)` runs lichess-puzzler's `cook()`; `build_puzzle(err, eng) -> dict | None`.
- Keep rule: his move loses ≥0.2 wc and at most 3 moves are within 0.1 wc of best (`OK_LOSS, KEEP_PLAYED, MAX_OK`).
- Kinds: `avoid` (tags = tagger on the punishing line after his move), `missed` (tags = tagger on his best line after the opponent's error).
- Vendored: `vendor/lichess_puzzler/tagger/` (cook.py, model.py, util.py, zugzwang.py) + AGPL `LICENSE`, commit in `vendor/lichess_puzzler/COMMIT`, unmodified.
- Yield check 12 Dec: 60 analysed games → 5 puzzles (the ≤3-good-moves rule is strict).
- Tests: `tests/test_puzzler.py` (engine).

## Next
- phrases (Task 5) reads `answers[uci].refutation/tags`

---
## Log
- 2026-12-12 built (Task 4). Rulings: fixed depth 12 instead of 100 ms; ErrorPos gained last_move/fen_prev; tests use positions from his game qIwOHVbY.
- 2026-12-12 answers carry cp (for the phrase fallback); judge_moves uses a fresh engine game per call.
- 2026-12-13: each puzzle carries `prev_fen` = the position before the opponent's last move (from ErrorPos.fen_prev); older puzzles got it from `tools/add_prev_fen.py`.

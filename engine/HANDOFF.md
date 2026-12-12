# engine

Finds his mistakes/blunders in a game. Thresholds = lichess: winning-chances drop ≥0.3 blunder, ≥0.2 mistake.

- `engine/engine.py`: `wc(cp)`, `judge(drop)`, `stockfish_path()` (STOCKFISH in `.env`, else PATH), `Engine` (context manager: `multipv(board,n,ms)` cp from side to move; `eval(board,ms)` cp from White), `find_errors(game, eng|None, ms=150) -> list[ErrorPos]`.
- Uses lichess's own evals when the game has them, otherwise Stockfish at 150 ms/position.
- Stockfish 19 installed 12 Dec via winget (`Stockfish.Stockfish`); path in `.env`.
- Tests: `tests/test_engine.py` (engine test marked `engine`).

## Next
- used by puzzler (Task 4) and progress drops (Task 10)

---
## Log
- 2026-12-12 built (Task 3). Ruling: missed_win = opponent's previous move dropped ≥0.2 and he stood ≥0.3 wc before his move.
- 2026-12-12 ErrorPos gained last_move + fen_prev (for the tagger and the page).

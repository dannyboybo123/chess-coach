# fetch

Downloads his new games from lichess (`danielzakharov97`) and chess.com (`odin_valkiri123`), public APIs, no sign-in.

- `fetch/fetch.py`: `fetch_new(since_ms) -> list[Game]`; `normalise_lichess`, `normalise_chesscom` (skip variants, daily/correspondence, aborted, empty); state `data/state.json` `{"last_ms"}` via `load_state/save_state`.
- `Game(site, id, played_ms, color "w"/"b", pgn_moves SAN, speed, lichess_evals|None, url)`.
- Try: `py -X utf8 -m fetch.fetch --since 2026-12-01` (12 Dec: 134 chess.com, 0 lichess — last lichess game 10 Aug 2026).
- Tests: `tests/test_fetch.py`.

## Next
- used by publish/nightly.py (Task 11)

---
## Log
- 2026-12-12 built (Task 2); Ruling: added `url` to Game for the puzzle's game link.
- 2026-12-12 Game gained rating (his rating in that game) for the progress lines.
- 2026-12-12 fetch_new(since) takes {"lichess": ms, "chesscom": ms} (an int means both).

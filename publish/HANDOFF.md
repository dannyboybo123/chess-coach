# publish

The nightly build and the website.

- `publish/nightly.py`: `run(now, deadline, root, fetcher, engine_path, publish, games) -> Report` — fetch new games (since `data/state.json`) → `find_errors` → `build_puzzle` + `attach` → merge into `site/data/puzzles.json` (dedupe by id) → append `data/games.jsonl` (rating, simple drops) → new Win positions merged into `site/data/wins.json` (newest first, `Report.wins`) → `progress.write` → push `site/` to `gh-pages` (`git subtree split` + force push). Stops starting new games at the deadline; missing Stockfish → logs `no-stockfish`, site untouched. Log: `data/nightly.log` (JSON per run), console `data/nightly-console.log`.
- `--backfill`: last 500 games + every lichess game with evals (826 on 12 Dec), no deadline. `--no-publish` skips the push.
- Windows task **Chess builder**: daily 23:00 (StartBoundary zone-free), `publish/run-nightly.ps1`, 70-min limit; created 12 Dec with his yes (`publish/install-task.ps1`).
- Repo: https://github.com/dannyboybo123/chess-coach (public, created 12 Dec with his yes; AGPL-3.0 because of vendored lichess-puzzler). Site: **https://dannyboybo123.github.io/chess-coach/** (gh-pages). Verified 12 Dec on that URL: loads, no console errors, asks for the device key.

## Next
- first 23:00 run OK on 12 Dec (13 chess.com games, 42 puzzles, published). `chess_attempts` still empty on 13 Dec (no practice since the probe rows were deleted): check his first real answer lands.
- check the first night with `wins` > 0 in `data/nightly.log`

---
## Log
- 2026-12-12 built (Task 11).
- 2026-12-12 review fixes: `.gitignore` is `/data/` (was `data/`, which hid `site/data` — nothing had been published); `_publish` runs git with GIT_TERMINAL_PROMPT=0 / GCM_INTERACTIVE=never / 300 s timeout, commits only `site/`, refuses to push without tracked `site/data/puzzles.json`; each game in try/except (notes in the log), fetch failure → `reason: fetch-failed`; checkpoint every 25 games; full puzzles in `data/puzzles_full.json`, trimmed copy (answers: ok + phrase only) in `site/data/puzzles.json`; `run(history_fetcher=...)`.
- 2026-12-12 minor fixes: lock `data/nightly.lock` (busy if under 3 h old, removed at the end); `state.json` = `{"lichess": ms, "chesscom": ms}` (old `{"last_ms"}` still read), no file → 3 days back; unreadable games advance the state; `read_rows()` dedupes games.jsonl by site+id; `run(clock=...)` for tests.
- 2026-12-12 backfill ran on the old code: its untrimmed site/data/puzzles.json was split by hand (full → data/puzzles_full.json, trim() → site), then published. state.json is still the old {"last_ms"} form; tonight's run reads it and rewrites it per site.
- 2026-12-13: published puzzles keep `prev_fen` (trim KEEP) so the page plays the opponent's move out.
- 2026-12-13: each game also gets a check row (progress.checks.game_check: opening line, up3/won, drops, mistake themes) merged into site/data/checks.json at each checkpoint, kept 120 days (CHECK_DAYS).

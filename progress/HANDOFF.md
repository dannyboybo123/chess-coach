# progress

Progress lines for the page → `site/data/progress.json`.

- `progress/progress.py`: `lichess_series(history, name)`, `site_series(rows, site, speed)` (last rating per day), `weekly_drops(rows)` (ISO weeks, games with `drops` only), `is_simple_drop(err)` (the 12 Dec diagnosis rule: moved onto an attacked square or left an attacked piece), `fetch_history()`, `build(history, rows)`, `write(history, rows)`.
- lichess's `/api/user/<u>/rating-history` returned `[]` for him on 12 Dec (account fine: rapid 1133, blitz 1135, puzzle 1625 from 3,623 puzzles), so lichess lines come from game records.
- `fetch.Game` now carries `rating` (his rating in that game).
- Page: `site/progress.js` `themeShares`, `sparkPath`, `renderProgress` — tiles: puzzle rating, lichess rapid (goal 2000), lichess blitz, chess.com rapid, simple drops per game, missed most this week. Header link "Progress" / "Today".
- First file built 12 Dec from the downloads: lichess rapid 151 days (last 2025-01-14, 1190), blitz 779 (last 2026-08-10, 1143), chess.com rapid 271 (last 2026-11-18, 931); drops empty until the nightly run analyses games.

## Next
- nightly (Task 11) keeps `data/games.jsonl` and rewrites progress.json

---
## Log
- 2026-12-12 built (Task 10).
- 2026-12-12 write(history, rows, out) takes the output path (nightly passes root/site/data/progress.json).
- 2026-12-13 `checks.py`: opening_check / game_check / merge_checks — the nightly's per-game check (site/data/checks.json), read by site/day.js and the Progress page's before/after box. Seed: tools/seed_checks.py (309 games, 13 Dec).

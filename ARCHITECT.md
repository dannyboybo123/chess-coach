# Architect · 2026-12-12 17:35

Written by `py architect.py` from each module's HANDOFF.md.

| module | code changed | notes changed | stale | next |
|---|---|---|---|---|
| bank | 2026-12-12 13:52 | 2026-12-12 13:52 | no | page reads the bank files (Task 7/8) |
| engine | 2026-12-12 04:27 | 2026-12-12 04:26 | YES | used by puzzler (Task 4) and progress drops (Task 10) |
| fetch | 2026-12-12 16:57 | 2026-12-12 03:49 | YES | used by publish/nightly.py (Task 11) |
| page | - | 2026-12-12 17:35 | no | Task 8: session queue (repeats, rating) and saving to Supabase replace the simple queue in app.js |
| phrases | 2026-12-12 04:32 | 2026-12-12 04:32 | no | used by publish/nightly.py (Task 11); page shows `phrase` (Task 7) |
| progress | 2026-12-12 17:32 | 2026-12-12 17:00 | YES | nightly (Task 11) keeps `data/games.jsonl` and rewrites progress.json |
| publish | 2026-12-12 17:33 | 2026-12-12 17:35 | no | after the backfill: publish, Daniel enters his key on phone + PC, check one answer lands in `chess_attempts` |
| puzzler | 2026-12-12 04:31 | 2026-12-12 04:30 | YES | phrases (Task 5) reads `answers[uci].refutation/tags` |
| store | 2026-12-12 13:59 | 2026-12-12 16:54 | no | live check with his key on GitHub Pages (Task 11) |

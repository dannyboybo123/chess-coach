# Architect · 2026-12-14 00:06

Written by `py architect.py` from each module's HANDOFF.md.

| module | code changed | notes changed | stale | next |
|---|---|---|---|---|
| bank | 2026-12-12 13:52 | 2026-12-12 13:52 | no | page reads the bank files (Task 7/8) |
| drills | 2026-12-13 13:04 | 2026-12-14 00:06 | no | - |
| engine | 2026-12-13 12:59 | 2026-12-12 17:35 | YES | used by puzzler (Task 4) and progress drops (Task 10) |
| fetch | 2026-12-13 12:59 | 2026-12-12 17:46 | YES | used by publish/nightly.py (Task 11) |
| page | 2026-12-13 03:58 | 2026-12-13 04:33 | no | Task 8: session queue (repeats, rating) and saving to Supabase replace the simple queue in app.js |
| phrases | 2026-12-12 17:44 | 2026-12-12 17:46 | no | used by publish/nightly.py (Task 11); page shows `phrase` (Task 7) |
| progress | 2026-12-13 23:38 | 2026-12-14 00:06 | no | nightly (Task 11) keeps `data/games.jsonl` and rewrites progress.json |
| publish | 2026-12-13 23:38 | 2026-12-14 00:06 | no | first 23:00 run OK on 12 Dec (13 chess.com games, 42 puzzles, published). `chess_attempts` still empty on 13 Dec (no practice since the probe rows were deleted): check his first real answer lands. |
| puzzler | 2026-12-13 04:04 | 2026-12-13 04:20 | no | phrases (Task 5) reads `answers[uci].refutation/tags` |
| store | 2026-12-13 23:34 | 2026-12-12 18:47 | YES | nothing open |

# Chess coach · project map

## Start here
- Goal: lichess rapid 2000 (Daniel, 12 Dec 2026). 20 min/day until 28 Jan 2027, 1 h/day from February.
- Spec: `docs/2026-12-12-chess-coach-design.md` · Plan (phase 1): `docs/plans/2026-12-12-chess-coach-phase1.md` · Ledger: `.superpowers/sdd/2026-12-12-chess-coach-phase1/progress.md`
- State of every part: `ARCHITECT.md` (`py architect.py`).
- Tests: `py -m pytest` and `npm test` (a bare `node --test tests/js` fails on Windows).

## Rules that bind
- Never touch the Shoresh Supabase project; chess tables are `chess_*` in spesa with RLS.
- No Claude at runtime; €0 services only; no secrets in git.
- Every turn that touches a part updates that part's HANDOFF.md, then `py architect.py`.

---
## Log
- 2026-12-12 project created; diagnosis scripts in `tools/`.
- 2026-12-12 evening: backfill done (826 games → 3664 errors → 2568 puzzles). Full copy in `data/puzzles_full.json`, trimmed copy (7.3 MB) published; live page opens at "1 of 40". Night task "Chess builder" runs 23:00 from here on.
- 2026-12-12 spesa: Altro → "Scacchi" opens this site full-screen inside the spesa app (spesa-bot commit b85ba4d on `build`, 1208 tests pass). LIVE since 19:40, verified on https://spesa-3kfp0onirw.vercel.app (Altro → Scacchi → board "1 of 40").
- 2026-12-12 22:05 touch fix LIVE (verified on https://dannyboybo123.github.io/chess-coach/ and inside spesa): board keeps every touch (blockTouchScroll + touch-action:none), touchcancel calls cg.cancelMove(), edge to edge with no blur under 600 px. Found with a touch-phone probe (REA 7.1.0's playwright-core, scratchpad rea-tool/*-probe.mjs; REA needs Node >=24.22, a local copy is in rea-tool/node_modules/node). Before: swipe moved spesa 358 px, cancelled touch left the piece stuck, board 81%. After: 0 px, not stuck, 99%. tests/js/touch.test.mjs, 43 pass. Zoom could not be measured (synthetic pinch never zooms, even off the board).
- 2026-12-13 01:55 probe of every square (rea-tool/grid-probe.mjs, first-tap.mjs, load-time.mjs, offline-probe.mjs; all probes now block Supabase writes, marked NO-DB): once loaded, 74/75 taps picked the right piece from centre and corners, 30/30 tap-tap moves landed, first tap fine 6/6. FOUND: (1) before the puzzle loads the board shows a movable start position for 1 s (wifi) / 2.7 s (4G) / 8.9 s (weak 3G), forever if Supabase hangs; (2) the opponent's last move is never played out (puzzle opens already after it), a wrong move stays on the board; (3) only one exercise type (puzzles) - spec has Review and Openings from February. (4) ALL 31 chess_attempts + 17 chess_cards rows are probe moves (12 Dec 21:56-22:05, 13 Dec 01:45-01:52), none are Daniel's; profile untouched. NEXT: Daniel to approve the proposal (empty board while loading, lichess-style animation, delete the 31+17 test rows, new exercise types) before any change.
- 2026-12-13 phase 2 built (Daniel approved: "Yes, go ahead"): the 31 probe answers and 17 probe cards deleted from chess_attempts/chess_cards; chess_attempts source check widened to opening/win/endgame. Page: empty board while loading, 8 s database timeout, lichess-style animation, chips Puzzles · Openings · Win · Endgames, Stockfish in the page. Puzzles carry `prev_fen` (new: puzzler/build.py; old: `tools/add_prev_fen.py`, 2568 of 2610). Drill data: `drills/` (see its HANDOFF). Probes (writes blocked): rea-tool/modes-probe.mjs, play-probe.mjs (engine plays his side: Q mate ✓ in 8, Win ✓ after 10), grid-probe.mjs (74/75, 30/30 moves; the one miss did not repeat in 16 tries, retap.mjs), open-debug.mjs (found the chip row pushing the board a row down → fixed).
- 2026-12-13 Win positions refresh nightly (Daniel: "Yes, add them"): publish/nightly.py reuses its per-move scores for both sites (engine.evals + drills.build.win_spot_game + merge_wins, Report.wins); 68 from the last 30 days seeded by tools/seed_wins.py; wins.json 189, LIVE on https://dannyboybo123.github.io/chess-coach/ (play-probe: Win from the 13 Dec game +4.3 → ✓ after 10). chess_attempts still empty (no practice yet).

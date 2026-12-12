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

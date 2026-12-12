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
- 2026-12-12 spesa: Altro → "Scacchi" opens this site full-screen inside the spesa app (spesa-bot commit b85ba4d on `build`, 1208 tests pass). NOT LIVE YET: Vercel sign-in expired; Daniel runs `cd "C:\Users\MARS GAMING WHITE\spesa-bot\web"; npx vercel login`, then `npx vercel deploy --prod --yes` from `web/`, then check https://spesa-3kfp0onirw.vercel.app/?tab=chess.

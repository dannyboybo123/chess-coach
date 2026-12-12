# Chess coach · project map

## Start here
- Goal: lichess rapid 2000 (Daniel, 12 Dec 2026). 20 min/day until 28 Jan 2027, 1 h/day from February.
- Spec: `docs/2026-12-12-chess-coach-design.md` · Plan (phase 1): `docs/plans/2026-12-12-chess-coach-phase1.md` · Ledger: `.superpowers/sdd/2026-12-12-chess-coach-phase1/progress.md`
- State of every part: `ARCHITECT.md` (`py architect.py`).
- Tests: `py -m pytest` and `node --test tests/js`.

## Rules that bind
- Never touch the Shoresh Supabase project; chess tables are `chess_*` in spesa with RLS.
- No Claude at runtime; €0 services only; no secrets in git.
- Every turn that touches a part updates that part's HANDOFF.md, then `py architect.py`.

---
## Log
- 2026-12-12 project created; diagnosis scripts in `tools/`.

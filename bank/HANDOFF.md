# bank

Extra puzzles from lichess's free puzzle database (CC0), cut to his level.

- `bank/bank.py`: `select(rows, themes, per_theme=300, lo=800, hi=2000, min_pop=80, min_plays=500)` spreads picks evenly over 100-point rating bands; `main()` reads `data/bank/lichess_db_puzzle.csv.zst` (311 MB, downloaded 12 Dec with his yes; file dated 1 Dec 2026) and writes `site/data/bank/<theme>.json`.
- 15 themes (`THEMES`), 300 each = 4,500 puzzles, 928 KB total. First move in `moves` is the opponent's.
- Rebuild: `py -X utf8 -m bank.bank` (only needed if the themes or range change).
- Tests: `tests/test_bank.py`.

## Next
- page reads the bank files (Task 7/8)

---
## Log
- 2026-12-12 built (Task 6). Ruling: theme list = the phrase order's tags with mate split into mateIn1/mateIn2, plus defensiveMove.

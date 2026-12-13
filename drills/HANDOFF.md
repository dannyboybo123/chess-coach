# drills · handoff

Data for the three drills added on 13 Dec 2026 (Openings, Win, Endgames). Build: `py -I drills/build.py` (needs `data/lichess.json`, `data/chesscom.json` and Stockfish) → `site/data/openings.json`, `wins.json`, `endgames.json`. Tests: `tests/test_drills.py`.

- `lines.json`: 22 lines from his own repertoire (`tools/repertoire_stats.py`, last 1500 games): White 1.e4 + Ruy Lopez and answers to his opponents' replies; Black 1...e5 vs 1.e4 (Two Knights 4.Ng5 d5, where he scores 10%); Black 1...g6 vs 1.d4. Published interleaved White / Black-e4 / Black-d4 (3 new a day); each line carries `leave` = his first move he plays in under half of the games reaching it.
- `wins.json`: first position (his move, after move 8) at +3..+9 by lichess's own analysis in a game he did not win: 121 positions, newest first. The page skips one its own engine scores under +2.5. NOT yet refreshed by the nightly (only lichess games with server analysis, last one Jun 2026) — follow-up: add new games' engine evals in `publish/nightly.py`.
- `endgames.json`: 7 positions; `check_endgame` makes the PC Stockfish confirm each is a win (mate/promote) or a draw (hold). It caught a wrong "hold" position on 13 Dec (replaced).

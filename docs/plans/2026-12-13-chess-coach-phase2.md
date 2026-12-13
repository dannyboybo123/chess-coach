# Chess coach phase 2 (13 Dec 2026): loading, animation, three new drills

Approved by Daniel on 13 Dec 2026 ("Yes, go ahead") after the every-square touch probe. Spec: `docs/2026-12-12-chess-coach-design.md` (this brings §6.4 openings forward from February and adds two drills).

## What changes for him
1. **Loading:** the board is empty and untouchable ("Loading…") until the first exercise is ready. If the database has not answered in 8 s, the page goes on with the phone's saved copy.
2. **Animation like lichess:** every puzzle opens one move earlier and the opponent's move plays in front of him; a wrong move slides back, then the right move plays with a green arrow; a new puzzle appears without pieces flying.
3. **Four exercise types,** chosen from a row of chips under the header (Puzzles · Openings · Win · Endgames), each chip with its count for today; the 20-minute day limit covers all of them.
   - **Openings:** his own repertoire (`tools/repertoire_stats.py`, last 1500 games): White 1.e4 + Ruy Lopez and answers to his opponents' common replies; Black 1...e5 vs 1.e4 (incl. the Two Knights 4.Ng5 d5 line he scores 10% in); Black 1...g6 vs 1.d4. The page plays the other side; a wrong move is shown and he plays the right one; the line repeats on the 1-3-7-21 schedule. Each line shows where he usually leaves it in his games.
   - **Win:** positions from his own lost or drawn games where he was +3 (lichess evals, his move). He plays on against Stockfish in the page for 10 moves; the drill fails the moment the advantage falls under +1.5 (shows the move that kept it), passes if it stays at +2.5 or he mates.
   - **Endgames:** 7 basic positions (Q mate, R mate, two-rook mate, king-and-pawn win, king-and-pawn hold, Lucena, Philidor), each checked by the PC's Stockfish to be the result it claims. Engine defends; goal mate / promote / hold.

## My calls (Daniel can change)
- Chips, not a menu; puzzles stay the default chip.
- Engine: stockfish.js 19 lite single-threaded (1.9 MB, GPL-3.0, vendored), depth 12 capped at 1.5 s per move.
- Win thresholds +3 start, +1.5 fail, +2.5 pass, 10 of his moves; endgame move limits per position.
- Drill answers go to `chess_attempts` with source `opening` / `win` / `endgame` and cards `open-…` / `win-…` / `end-…`; they never move the puzzle rating or the theme shares.

## Tasks (TDD each)
1. Loading guard + 8 s database timeout (app.js, test in tests/js).
2. `prev_fen` in puzzles (puzzler/build.py, nightly trim, one-off backfill `tools/add_prev_fen.py`), bank puzzles from `b.fen`; app.js opening animation, wrong-move take-back.
3. `site/drills.js` pure logic (opening judge, win verdict, endgame outcome) + tests.
4. `site/engine.js` Stockfish worker wrapper; vendor files; sw rule cache-first for the engine.
5. Data builders: `tools/build_openings.py` (+ his leave points), `tools/build_wins.py`, `site/data/endgames.json` with a Stockfish check test.
6. UI: chips + drill runner (`site/drill-ui.js`), DB check constraint widened.
7. Publish; probe on the live page (writes blocked); spesa check.

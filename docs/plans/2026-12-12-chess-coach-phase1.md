# Chess coach, phase 1 (the 20-minute puzzle page) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A free website (phone + PC) that serves Daniel a daily 20-minute puzzle session built nightly from his own games, with repeats, a puzzle rating, a one-tap threat check, and a progress line.

**Architecture:** Python on the PC does the heavy work each night (fetch games → Stockfish finds his errors → puzzles built and tagged with lichess-puzzler's code → fixed phrases → static JSON pushed to GitHub Pages). The page is static HTML + ES modules (chessground board, chessops rules) that reads that JSON and saves his answers to Supabase tables inside the existing spesa project. No Claude at runtime.

**Tech Stack:** Python 3.11 (python-chess 2.0, pytest, zstandard), Stockfish 19 (winget `Stockfish.Stockfish`), vanilla JS ES modules from jsDelivr pinned: `@lichess-org/chessground@10.5.0`, `chessops@0.15.2`, `@supabase/supabase-js@2.120.0`; node:test for JS logic; GitHub Pages (`gh-pages` branch); Supabase (project `spesa`, ref `btvqqtewuefuipeoqlou`).

**Spec:** `docs/2026-12-12-chess-coach-design.md` (read it first). Phase 2 (slow-game review §6.3, openings §6.4) gets its own plan in January.

## Global Constraints

- Project root: `C:\Users\MARS GAMING WHITE\Documents\Odin vault\Projects\chess-coach` (its own git repo; the vault is not a repo).
- Accounts: lichess `danielzakharov97`, chess.com `odin_valkiri123` (lower-case in API URLs).
- Daily limit: **20 min through 2027-01-28, 60 min from 2027-01-29** (page stops the session at the limit).
- Repeats: steps **1, 3, 7, 21 days**; a miss → step 0 (due tomorrow); a first-try solve under **15 s** skips one step.
- Error thresholds (lichess `Advice`): winning chances `wc(cp) = 2/(1+exp(-0.00368208*cp)) - 1`, from the mover's side; drop ≥ **0.3 blunder, 0.2 mistake, 0.1 inaccuracy**. Mate scores count as cp ±10000.
- Nightly job: Windows task "Chess builder" daily **23:00**, hard stop at **00:05** (PC sleeps 00:15). StartBoundary written without a zone offset (memory: scheduled-tasks-need-zone-free-start-boundary).
- €0 only. No secrets in git: `.env` (gitignored) holds the Supabase service values; the page carries only the public anon key.
- **Never touch the Shoresh Supabase project (`kqyyesjhyabxgmfxmfjp`) or spesa's existing tables.** Chess tables are `chess_*` in spesa's `public` schema with RLS (builder's call replacing "separate schema": a new schema needs a dashboard API setting; the prefix + RLS keeps the same wall).
- Copied lichess code keeps its licence: `vendor/lichess_puzzler/` with AGPL-3.0 `LICENSE`; repo public.
- Page style: minimal, frosted glass, one line per item, light and dark themes, plain English.
- Every task that touches a module updates `<module>/HANDOFF.md` (map above `---`, dated log below) and runs `py architect.py`.
- Asks Daniel before: installing Stockfish, downloading the lichess puzzle database (~280 MB `.csv.zst` from database.lichess.org), creating the public GitHub repo, creating the scheduled task. He types the device key himself; the agent never enters it.

## Review Focus

1. **A game with no moves / aborted / non-standard variant / chess.com daily or variant game** → skipped silently, never crashes the nightly run. (Task 2 test.)
2. **His move in the puzzle is legal but not the game's best and still fine** (within 0.1 wc of best) → counted correct with "Also good" — not marked wrong. (Task 4 builds `answers`; Task 7 test.)
3. **Promotion and castling moves on the board** → accepted and matched in UCI (`e7e8q`, `e1g1` chessground king-to-rook drag normalised). (Task 7 test.)
4. **Phone opened offline or Supabase unreachable** → session still runs from the JSON; answers queue in localStorage and flush next time. (Task 8 test.)
5. **The nightly run starts while the PC is about to sleep, or Stockfish is missing** → run exits cleanly by 00:05, logs the reason, keeps yesterday's site unchanged. (Task 9 test.)

---

### Task 1: Repo skeleton, modules, handoffs, architect

**Files:**
- Create: `.gitignore` (`data/`, `.env`, `__pycache__/`, `site/data/bank/*.json` not ignored), `README.md`, `pyproject.toml` (pytest config `testpaths=["tests"]`)
- Move: `fetch_games.py`, `analyse.py`, `blunders.py` → `tools/` (kept as the 12 Dec diagnosis)
- Create: `coach/__init__.py`; module folders each with `HANDOFF.md`: `fetch/ engine/ puzzler/ phrases/ bank/ publish/ store/ page/ progress/`
- Create: `architect.py`, `HANDOFF.md` (project map), `tests/test_architect.py`

**Interfaces:**
- Produces: `py architect.py` → writes `ARCHITECT.md` (table: module · last code change · handoff date · stale yes/no · next step line); exit code 1 if any module's code is newer than its `HANDOFF.md`.

- [ ] Step 1: `py -m pip install pytest zstandard`; `git init`; write the failing test `test_stale_module_flagged`: tmp module with `x.py` mtime > `HANDOFF.md` mtime → `architect.scan(root)` returns `[("m", True)]`; and `test_fresh_module_ok` → `False`.
- [ ] Step 2: run `py -m pytest tests/test_architect.py -v` → FAIL (no module).
- [ ] Step 3: implement `scan(root: Path) -> list[tuple[str, bool]]` and `main()` in `architect.py` (code = `*.py *.js *.html *.css *.sql *.ps1` inside the module folder; "next step" = first line under `## Next` in the handoff).
- [ ] Step 4: run → PASS; `py architect.py` writes `ARCHITECT.md`.
- [ ] Step 5: commit `chore: skeleton, module handoffs, architect`.

### Task 2: fetch — incremental download of new games

**Files:** Create `fetch/fetch.py`, `tests/test_fetch.py`, `tests/fixtures/lichess_3.ndjson`, `tests/fixtures/chesscom_month.json` (cut from `data/` files)

**Interfaces:**
- Produces: `fetch_new(since_ms: int) -> list[Game]` and dataclass `Game(site: str, id: str, played_ms: int, color: str, pgn_moves: list[str] (SAN), speed: str, lichess_evals: list[dict] | None)`; `normalise_lichess(obj) -> Game | None`, `normalise_chesscom(obj, user) -> Game | None`; state file `data/state.json` `{"last_ms": int}`.

- [ ] Step 1: tests: `test_lichess_normalised` (fixture game → SAN list length, color `w`/`b`, evals kept); `test_chesscom_pgn_parsed` (moves from PGN via `chess.pgn`); `test_skips_variants_and_empty` (variant `chess960`, 0 moves, `rules != "chess"`, aborted → `None`) — Review Focus 1.
- [ ] Step 2: run → FAIL.
- [ ] Step 3: implement; lichess URL `https://lichess.org/api/games/user/danielzakharov97?since={since_ms}&evals=true&moves=true` (Accept `application/x-ndjson`); chess.com: only archive months ≥ month of `since_ms`. User-Agent `personal-chess-study-script`.
- [ ] Step 4: run → PASS; manual `py -m fetch.fetch --since 2026-12-01` prints a count > 0.
- [ ] Step 5: update `fetch/HANDOFF.md`, `py architect.py`, commit `feat(fetch): incremental games`.

### Task 3: engine — find his errors

**Files:** Create `engine/engine.py`, `tests/test_engine.py`

**Interfaces:**
- Consumes: `Game` (Task 2).
- Produces: `wc(cp: int) -> float`; `class Engine` (context manager over `chess.engine.SimpleEngine.popen_uci(path)`, path from `STOCKFISH` in `.env`, default `stockfish`); `Engine.multipv(board, n: int, ms: int) -> list[tuple[chess.Move, int]]` (cp from side to move); `find_errors(game: Game, eng: Engine | None) -> list[ErrorPos]` with `ErrorPos(game_id, ply: int, fen_before: str, played: str (uci), best: str (uci), drop: float, kind: "blunder"|"mistake", missed_win: bool)`. Uses `lichess_evals` when present, else engine at **150 ms/position**. `missed_win` = the opponent's previous move was itself an error ≥0.2 and his best move wins ≥0.3 wc more than his played move.

- [ ] Step 1: tests: `test_wc_values` (`wc(0)==0`, `round(wc(300),3)==0.502`, symmetric); `test_find_errors_from_lichess_evals` (fixture game with a known blunder at ply N → one `ErrorPos` with `kind=="blunder"`, his moves only); `test_threshold_mistake` (drop 0.25 → mistake, 0.15 → none). Engine-path test marked `@pytest.mark.engine`, skipped when Stockfish absent.
- [ ] Step 2: run → FAIL.
- [ ] Step 3: ask Daniel, then `winget install Stockfish.Stockfish`; put its path in `.env`. Implement.
- [ ] Step 4: run (incl. `-m engine`) → PASS.
- [ ] Step 5: handoff, architect, commit `feat(engine): error finder`.

### Task 4: puzzler — puzzles from his errors, with every answer pre-judged

**Files:** Create `puzzler/build.py`, `tests/test_puzzler.py`; vendor `vendor/lichess_puzzler/` (`tagger/cook.py`, `tagger/model.py`, `tagger/util.py`, `tagger/zugzwang.py`, `generator/util.py`, `LICENSE`) from `ornicar/lichess-puzzler@master`, unmodified except import paths.

**Interfaces:**
- Consumes: `ErrorPos`, `Engine` (Task 3).
- Produces: `build_puzzle(err: ErrorPos, eng: Engine) -> Puzzle | None`; `Puzzle` as JSON: `{"id": "<game>-<ply>", "fen": str, "side": "w"|"b", "last_move": uci|null, "kind": "avoid"|"missed", "best": uci, "answers": {uci: {"ok": bool, "loss": float, "refutation": [uci,...], "tags": [str]}}, "tags": [str], "played": uci, "game_url": str, "date": "YYYY-MM-DD"}`.
- Rules: evaluate **every legal move** at **100 ms** (multipv over all moves); `ok` = loss < **0.1** wc vs best; keep the puzzle only if ≤ **3** ok moves and `played` has loss ≥ **0.2**. For each not-ok move with loss ≥ 0.2: `refutation` = engine's best reply line (≤ 4 plies) and `tags` = `cook()` run on that line as a lichess puzzle for the opponent. Puzzle `tags`: `missed` → `cook()` on his best line; `avoid` → tags of the `played` move's refutation.

- [ ] Step 1: tests: `test_hanging_piece_avoid` (FEN where his knight move hangs it → `kind=="avoid"`, `answers[played]["tags"]` contains `"hangingPiece"`); `test_also_good_move_ok` (FEN with two equal safe moves → both `ok`) — Review Focus 2; `test_too_many_ok_moves_rejected` (quiet position → `None`); `test_promotion_uci` (`e7e8q` key present) — Review Focus 3. All `@pytest.mark.engine`.
- [ ] Step 2: run → FAIL.
- [ ] Step 3: vendor files (keep `LICENSE`), implement.
- [ ] Step 4: run → PASS.
- [ ] Step 5: handoff, architect, commit `feat(puzzler): puzzles with judged answers`.

### Task 5: phrases — one plain sentence per answer

**Files:** Create `phrases/phrases.py`, `phrases/table.json`, `tests/test_phrases.py`

**Interfaces:**
- Consumes: `Puzzle` (Task 4).
- Produces: `phrase(puzzle: dict, uci: str) -> str` and `attach(puzzle: dict) -> dict` (adds `"phrase"` to every answer and `"best_phrase"` to the puzzle). Table keys = lichess tag names; most specific tag wins in the order `mate* > fork > pin > skewer > discoveredAttack > hangingPiece > trappedPiece > backRankMate > deflection > attraction > capturingDefender > exposedKing > advantage`. Squares filled from the refutation (`{piece}`, `{square}`, `{target}`).

Exact copy for the core rows (others in the same voice):
- `hangingPiece`: `"{move} leaves your {piece} on {square} undefended — {reply} takes it."`
- `fork`: `"{move} allows a fork: {reply} attacks {targets} at once."`
- `pin`: `"{move} walks into a pin on the {line}."`
- `mate`: `"{move} allows mate: {line}."`
- ok + best: `"✓ Best."`; ok + not best: `"✓ Also good. Best was {best}."`
- `missed` best_phrase: `"{best} wins: {reason}."` (reason from tag, e.g. `"the bishop on c4 was free"`)
- fallback: `"{move} loses about {pawns} pawns — {best} was safer."`

- [ ] Step 1: tests: `test_hanging_phrase` (fixture puzzle → exact string with SAN and square names); `test_specific_tag_wins` (tags fork+advantage → fork row); `test_fallback` (no tags).
- [ ] Step 2: run → FAIL.  Step 3: implement (SAN via python-chess).  Step 4: run → PASS.
- [ ] Step 5: handoff, architect, commit `feat(phrases): fixed sentences`.

### Task 6: bank — lichess puzzles by theme at his level

**Files:** Create `bank/bank.py`, `tests/test_bank.py`, `tests/fixtures/puzzles_20.csv`

**Interfaces:**
- Produces: `site/data/bank/<theme>.json` = list of `{"id","fen","moves":[uci...],"rating":int,"themes":[...]}` — **300 per theme**, ratings **800–2000**, `Popularity ≥ 80`, `NbPlays ≥ 500`, for the 15 themes in the Task 5 order. The page picks from it near his puzzle rating. Lichess CSV columns: `PuzzleId,FEN,Moves,Rating,RatingDeviation,Popularity,NbPlays,Themes,GameUrl,OpeningTags`; first move in `Moves` is the opponent's (the page plays it).

- [ ] Step 1: test `test_filter_and_cap` on the fixture (wrong ratings/low popularity dropped, cap respected, spread across rating bands of 100).
- [ ] Step 2: FAIL.  Step 3: ask Daniel, download `https://database.lichess.org/lichess_db_puzzle.csv.zst` into `data/bank/`; implement streaming read with `zstandard`.  Step 4: PASS; real run writes 15 files.
- [ ] Step 5: handoff, architect, commit `feat(bank): themed puzzle bank`.

### Task 7: page — board, puzzle play, judged answers

**Files:** Create `site/index.html`, `site/app.js`, `site/play.js`, `site/style.css`, `site/data/puzzles.json` (sample), `tests/js/play.test.mjs`

**Interfaces:**
- Consumes: `puzzles.json` = list of `Puzzle` with phrases (Tasks 4–5); bank files (Task 6).
- Produces (`play.js`, pure, no DOM): `judge(puzzle, uci) -> {ok: bool, phrase: string, best: string}`; `normaliseUci(orig, dest, piece, promotion?) -> string` (king two-square or king-onto-rook → castling UCI `e1g1/e1c1/e8g8/e8c8`); `bankToPuzzle(bankItem) -> Puzzle-like` (applies first move as `last_move`, solution = rest; for multi-move bank puzzles the page auto-plays the opponent replies).
- UI: chessground oriented to `side`, legal destinations from chessops; on drop → line under the board (✓/✗ + phrase), [Next]; header "N of M · mm:ss"; stops at the daily limit with "Done for today".

- [ ] Step 1: node tests: `judge` ok/also-good/wrong strings (Review Focus 2); `normaliseUci` for `e1h1`→`e1g1`, promotion `e7e8q` (Review Focus 3); unknown legal move not in `answers` → treated wrong with the fallback phrase.
- [ ] Step 2: `node --test tests/js` → FAIL.  Step 3: implement; imports from `https://cdn.jsdelivr.net/npm/@lichess-org/chessground@10.5.0/+esm` and `chessops@0.15.2/+esm`.  Step 4: PASS; open `site/index.html` via the preview server and solve the sample puzzles on desktop and the mobile preset, both themes.
- [ ] Step 5: handoff (`page/HANDOFF.md`), architect, commit `feat(page): board and judged puzzles`.

### Task 8: store + session logic — repeats, rating, offline queue

**Files:** Create `store/schema.sql`, `site/srs.js`, `site/glicko.js`, `site/session.js`, `site/store.js`, `tests/js/srs.test.mjs`, `tests/js/glicko.test.mjs`, `tests/js/session.test.mjs`, `tests/js/store.test.mjs`

**Interfaces:**
- Tables (spesa, `public`): `chess_attempts(id bigserial, puzzle_id text, source text check in ('own','bank'), uci text, ok bool, ms int, tags text[], at timestamptz default now())`; `chess_cards(puzzle_id text primary key, step int, due date, last_at timestamptz)`; `chess_profile(id int primary key default 1, rating float, rd float, vol float, started date)`; `chess_keys(hash text)`. RLS on all four: allowed only when `encode(extensions.digest(current_setting('request.headers',true)::json->>'x-chess-key','sha256'),'hex')` is in `chess_keys`.
- `srs.next(card|null, ok, ms, today) -> {step, due}` (Global Constraints values).
- `glicko.update(player{rating,rd,vol}, games:[{rating,rd,score}], tau = LILA_TAU) -> player` — Glicko-2 with lila's constants copied from `lila/modules/rating/src/main/Glicko.scala` (default rating, RD, volatility, tau) and cited in a comment.
- `session.build(today, puzzles, bank, cards, profile, attempts) -> queue` — order: due cards → up to **10** new own puzzles (newest first) → bank items from his weakest theme (most misses in last 7 days; default `hangingPiece`) within ±150 of his rating; `limitMinutes(today)` → 20 or 60.
- `store.save(attempt)` → Supabase insert; on failure push to `localStorage['chess_queue']`; `store.flush()` on load (Review Focus 4). Key read from `localStorage['chess_key']`; first visit shows one field "Device key" which Daniel fills himself.

- [ ] Step 1: tests: srs (miss → step 0 due +1; ok slow → +1 step; ok <15 s → +2 steps; step 3 → 21 days); glicko (win vs equal raises rating, loss lowers, RD shrinks; with `tau=0.5` matches the reference example in Glickman's paper: 1500/200 vs [1400/30 W, 1550/100 L, 1700/300 L] → 1464.06, RD 151.52); session (due first, cap 10 new, limit 20 on 2027-01-28 and 60 on 2027-01-29); store (failed insert queues, flush empties queue).
- [ ] Step 2: FAIL.  Step 3: implement; apply `store/schema.sql` to spesa via the Supabase connector (`apply_migration`), generate a random key, store only its hash in `chess_keys`, write the plain key to `.env` as `CHESS_DEVICE_KEY` and tell Daniel where it is.  Step 4: PASS; an insert without the header is refused, with it succeeds (check via `execute_sql` counts).
- [ ] Step 5: handoff (`store/`, `page/`), architect, commit `feat(store): repeats, rating, offline queue`.

### Task 9: threat-check tap

**Files:** Modify `site/play.js`, `site/app.js`; Test `tests/js/tap.test.mjs`

**Interfaces:**
- Produces: `attackedBy(fen, lastMoveUci, side) -> string[]` (his pieces newly attacked by the last move, via chessops); `tapActive(profile.started, today, recentAttempts, theme) -> bool` — true for the first **14 days** from `started`, afterwards true for a theme with ≥ **6** attempts and miss rate > **50%** in the last 7 days. Only for `source=='own'` puzzles with a `last_move`.
- UI: before the first move: "What did their last move attack?" — tap squares or "Nothing", then the answer shows; not scored.

- [ ] Step 1: tests for `attackedBy` (knight fork position → two squares; quiet move → `[]`) and `tapActive` (day 13 true, day 15 false, theme rule true).
- [ ] Step 2: FAIL.  Step 3: implement.  Step 4: PASS; check on the preview.
- [ ] Step 5: handoff, architect, commit `feat(page): threat-check tap`.

### Task 10: progress and themes views

**Files:** Create `progress/progress.py`, `site/progress.js`, `tests/test_progress.py`

**Interfaces:**
- Produces: `site/data/progress.json` = `{"lichess_rapid": [[date, rating]...], "lichess_blitz": [...], "chesscom_rapid": [...], "drops_per_game": [[week_start, float]...]}`. Ratings from `https://lichess.org/api/user/danielzakharov97/rating-history` and chess.com game records; drops = simple drops (moved onto an attacked square / left an attacked piece — the `tools/blunders.py` rule) per game per week from the errors found in Task 3. Puzzle rating and theme shares come from Supabase in the page.
- UI: one big number + line chart per item (his finance-tile style), Themes list: tag · share of his misses this week · arrow vs last week.

- [ ] Step 1: test `test_progress_shape` (fixture rating history → dated pairs sorted; drops averaged per ISO week).
- [ ] Step 2: FAIL.  Step 3: implement (chart in plain SVG, no library).  Step 4: PASS; check on the preview, both themes, mobile.
- [ ] Step 5: handoff, architect, commit `feat(progress): rating line and themes`.

### Task 11: nightly run, publish, scheduled task, backfill, live check

**Files:** Create `publish/nightly.py`, `publish/run-nightly.ps1`, `publish/install-task.ps1`, `tests/test_nightly.py`

**Interfaces:**
- Consumes: everything above.
- Produces: `nightly.run(now, deadline) -> Report` — fetch → find errors → build + phrase puzzles (merge into `site/data/puzzles.json`, dedupe by id) → progress → `git commit` + `git subtree push --prefix site origin gh-pages`; stops starting new games at the deadline (**00:05**) and still publishes what is done; missing Stockfish → logs and exits 0 without touching `site/` (Review Focus 5). Log line to `data/nightly.log`.
- Backfill: `py -m publish.nightly --backfill` = last **500** games plus every lichess game that already has evals.

- [ ] Step 1: tests: deadline already passed → nothing built, exit clean; Stockfish missing → `site/data/puzzles.json` unchanged; dedupe keeps one copy.
- [ ] Step 2: FAIL.  Step 3: implement.  Step 4: PASS.
- [ ] Step 5: ask Daniel, then `gh repo create chess-coach --public --source . --push`, enable Pages on `gh-pages`; run the backfill; push.
- [ ] Step 6: ask Daniel, then `install-task.ps1` creates "Chess builder" daily 23:00 (zone-free StartBoundary, "run whether on battery").
- [ ] Step 7: live check on `https://dannyboybo123.github.io/chess-coach/` (desktop + mobile preset): today's queue loads, a solved puzzle writes a row (count via `execute_sql`), progress line shows. Daniel enters his device key on his phone.
- [ ] Step 8: all handoffs + `HANDOFF.md` "Start here", `py architect.py`, `py -m pytest && node --test tests/js`, commit `feat: nightly build and live site`.

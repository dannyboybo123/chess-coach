# Chess coach — design (12 Dec 2026)

## 1. Intent

Daniel wants a **2000 rating** and a system that teaches him chess interactively. He has played ~8,400 games since June 2018 (chess.com `Odin_valkiri123`, lichess `danielzakharov97`), almost all blitz/bullet, and his rating has been flat for three years (lichess blitz ~1000–1150 since 2023; chess.com rapid 931, his best, in 2026). The diagnosis (`data/summary.txt`, `blunders.py`): about 5 mistakes or blunders per engine-analysed game; a quarter of them are simple drops (a piece moved onto an attacked square, or an attacked piece left there); 35% of errors fall in moves 1–12; 29% of analysed games were lost after being +3. The cause is the practice method (fast games, no review, no fixed openings), not ability.

The system turns **his own mistakes** into training, repeats what he misses until it sticks, and shows progress as a line over time.

## 2. Goals, non-goals, anti-goals

- **Target:** lichess **rapid** 2000 (his choice of "2000"; lichess rapid chosen as the measured scale, my call, he can switch to chess.com). Honest pace: ~200–300 points a year at 1 h/day of real study → about 2.5–3 years.
- **Checkpoints:** by 28 Jan 2027: the daily 20 minutes done on most days, simple drops per game falling. By Dec 2027: lichess rapid ~1500–1600.
- **Time (his choice):** **20 minutes a day until the exams (28 Jan 2027), 1 hour a day from February.**
- **Non-goals:** playing against people (he keeps playing on lichess), accounts, chat, a public product.
- **Anti-goals:** taking more than the 20 minutes before the exams; pushing more blitz; any paid service or nightly Claude usage; touching the Shoresh site or its database.

## 3. Decisions he made (12 Dec 2026)

1. Target 2000; time 20 min/day until exams, then 1 h/day.
2. **Own board page, PC + phone.**
3. **Explanations by engine + fixed phrases** (free), no Claude-written lines.
4. **Copy from lichess's open code** (not REA): board, puzzle maker, theme labels, rating formula, puzzle database, opening data.
5. **Free website (GitHub Pages) + a free Supabase database**, separate from Shoresh.
6. **Database place:** a walled-off `chess` schema inside the existing **spesa** Supabase project (own tables and row rules; the grocery bot and the chess page cannot see each other's data).

## 4. Approaches considered

| | Where | Trade-off | Chosen |
|---|---|---|---|
| A | GitHub Pages + free Supabase | anywhere, phone and PC in step, updates itself nightly; address public but unguessable, holds only already-public games | **yes** |
| B | Page served by the PC on home Wi-Fi | nothing online; phone only at home while the PC is on (not 00:15–07:00) | no |
| C | Claude artifact page | opens in the Claude app; every nightly update waits for his approval (the Pocket-page problem of 16 Nov) | no |

For the copying: REA reverse-engineers apps whose code is hidden; lichess publishes its code (lila AGPL-3.0, chessground GPL-3.0, lichess-puzzler AGPL-3.0, chessops GPL-3.0), so reading it directly is exact and installs nothing. The repo is public on GitHub, which meets those licences.

## 5. What he sees

One page, his style (minimal, frosted glass, both light and dark themes, one line per item, dropdowns):

- **Today** — "12 of 15 · 14 min", the board, one line under it after each move: ✓ or ✗ + the fixed phrase (e.g. "Nf5 hangs the knight → Re1 first: protects e4"), [Next]. Stops itself at the day's time limit (20 min until 28 Jan, 60 min after).
- **Progress** — a line over time: lichess rapid rating, puzzle rating, simple drops per game; one number on top of each.
- **Themes** — his weakest themes (fork, pin, hanging piece, back rank…), each with its share of his errors, falling or rising.
- From February: **Review** (his slow game, see §6.3) and **Openings** (§6.4).

## 6. How it works

### 6.1 Nightly build (PC, Windows task "Chess builder", 23:00, ends by 00:10; no Claude)
1. **fetch** — new games from both public APIs (code exists: `fetch_games.py`).
2. **engine** — Stockfish (free, local) finds his mistakes and blunders; uses lichess's own analysis when a game already has it.
3. **puzzler** — adapted from lichess-puzzler: keeps positions where one move clearly works, starting from the position before his error; tags each with lichess's theme labels.
4. **phrases** — theme label + squares → fixed sentence ("your knight on f5 is undefended", "this allows a fork on d6", "the bishop on c4 was free").
5. **publish** — new puzzles as static files to GitHub Pages (one push a night).

Backfill (my call): only his **last ~500 games** plus every game lichess already analysed — recent habits matter, and analysing all 8,400 would take days of CPU.

### 6.2 The daily session (page)
- Order: **due repeats first → new puzzles from his own games → extra puzzles from the lichess puzzle database** (CC0, ~5M puzzles) on his weakest theme, at his puzzle rating.
- **Repeats** (my call): a miss comes back after 1 day, then 3, 7, 21; a fast solve skips a step.
- **Puzzle rating:** lichess's Glicko-2 formula, copied from lila.
- **The checks–captures–threats habit** (my call): for the first two weeks, before his first move in a puzzle from his own game, the page asks one tap — "what did their last move attack?" — then switches off; it returns for any theme where his misses climb.
- Answers and schedule are saved to Supabase as he goes, so the phone and the PC show the same state.

### 6.3 From February: the slow game and its review
- One **15+10** game a day on lichess. The next night it is imported like any game.
- **Review on the page:** at each moment the engine marks, the page first asks him what he was thinking / what he would play now, then shows the engine's move with the fixed phrase. His own review first, the engine second.

### 6.4 From February: openings
- One opening as White and one answer each to 1.e4 and 1.d4, chosen from his games (best current score: Ruy Lopez 56% on chess.com) and lichess's opening data. The page drills the lines up to the move where he usually leaves them, with the same repeat schedule.

## 7. Memory and handoffs

Same pattern as the vault (`.agents/lesson/`): each module (`fetch`, `engine`, `puzzler`, `phrases`, `page`, `store`, `progress`) has a `HANDOFF.md` updated in every turn that touches it; `architect.py` gathers them into `ARCHITECT.md`; decisions are recorded with dates. No Stop hook at first (my call; added if the notes start lagging).

## 8. Constraints

- €0: GitHub Pages, Supabase free tier, Stockfish, lichess data. His Supabase account already has two active projects (Hebrew/board = Shoresh, spesa = grocery bot) and the free plan allows two, so the chess data lives in a separate `chess` schema in spesa (§3 item 6); never in the Shoresh project.
- PC sleeps 00:15–07:00; the nightly job ends by 00:10.
- No secrets in the public repo: the page uses Supabase's public key only, with row rules limiting the data to his one profile.
- Licences: AGPL/GPL code stays in a public repo with its licence files.

## 9. Left to the builder

- Exact Stockfish depth/time per move; the thresholds for "mistake" (use lichess's own winning-chance thresholds).
- The phrase table wording, one sentence per theme label, plain English.
- Page layout details within §5 and his page style.
- The `chess` schema in spesa is created by the builder through the Supabase connector; nothing in spesa's own tables is touched.

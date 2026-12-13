# page

The static site in `site/` (GitHub Pages). Board = lichess chessground 10.5.0, rules = chessops 0.15.2, both from jsDelivr via the import map in `site/index.html` (chessops paths are `chessops@0.15.2/<module>/+esm`, not `/dist/...`).

- `site/play.js` (pure, tested in node): `position(fen)`, `san(fen, uci)`, `normaliseUci(orig, dest, role, promotion)`, `bankToPuzzle(item)`, `judge(puzzle, uci, step) -> {ok, done, best, reply, phrase}`.
- `site/app.js`: board, one-line explanation (✓ green / ✗ red + green arrow to the right move), Next, "N of M · m:ss", stops at the daily limit (20 min until 2027-01-28, then 60).
- `site/style.css`: frosted glass card, light + dark themes.
- Local preview: launch config `chess-site` in `~/.claude/launch.json` (port 8790). Node tests need `npm install` (chessops + chessground as devDependencies).
- Checked 12 Dec on localhost only: desktop dark + mobile light; his game qIwOHVbY puzzle shows "✗ Bb4 leaves your bishop on b4 undefended — Nxb4 takes it." with the Ba3 arrow.

## Next
- Task 8: session queue (repeats, rating) and saving to Supabase replace the simple queue in app.js

---
## Log
- 2026-12-12 built (Task 7). Rulings: pawn to last rank auto-promotes to a queen on the board; bank puzzles accept the solution move or any mate.
- 2026-12-12 Task 8: `site/session.js` (`build`, `weakestTheme`, `limitMinutes`), `site/srs.js` (1/3/7/21 days, <15 s skips a step), `site/glicko.js` (lichess constants, tau 0.75), `site/store.js`, `site/config.js` (public URL + publishable key); device-key form on first visit; `[hidden]` forced to display:none (chessground's .cg-wrap overrode it). Checked on localhost with a made-up key: queue of 32, "✓ Best.", card due 2026-12-13, refused saves queued locally.
- 2026-12-12 Task 9: threat check before his first move on his own puzzles (`attackedBy`, `tapActive` in `site/play.js`; `startTap` in `site/app.js`, button `#tapdone`). Wording: "After their move: which of your pieces are under attack? Tap them, then Done." → "✓ Under attack: your bishop on c5. Now find your move." (red circles). On for 14 days from `chess_profile.started`, then per theme with ≥6 tries and >50% missed in 7 days. Checked on localhost.
- Local preview caches modules: refresh with `fetch(f,{cache:'reload'})` before reloading.
- 2026-12-12 review fixes: cards read in pages of 1000 (`fetchAll`); wrong key → "Key not accepted", form again (`keyAccepted`); answers queued before sending, attempts carry `at`; weakest theme ignores advantage/crushing/equality (`GENERIC`, `themeRanking`); bank fill widens ±150 → ±300 → ±600 → any, then next theme; offline: module service worker `site/sw.js` + rules `site/swrules.js` (CDN cache-first, own code stale-while-revalidate, data network-first, Supabase never); load errors shown on the page.
- 2026-12-12 minor fixes: new puzzle solved <15 s skips a step; solve timer restarts after the threat check (`puzzleTimer`); days counted in local (Italian) time (`localDay`); the day's clock survives a reload (`sessionStart`, localStorage `chess_session`) and a reload after the limit shows "Done"; the default profile is never saved over the real one (`profileToSave`); "Done for today" keeps the header and Progress link.
- 2026-12-12 verified on the live URL: wrong key → 'Key not accepted' (header passes CORS); real Chrome registers the service worker and opens the page offline; the in-app pane can't register service workers. Tab icon = ♞ (data URI).
- 2026-12-12 evening: device key removed (page opens straight onto the board). Libraries self-hosted: `site/vendor/libs.js` (esbuild bundle of chessground, chessops, supabase-js from `page/vendor-entry.js`) + `site/vendor/chessground.*.css`; rebuild with `npm run vendor`. Reason: jsDelivr stopped resolving on his home connection.
- 2026-12-13 phase 2 (plan `docs/plans/2026-12-13-chess-coach-phase2.md`): board starts empty (`fen: '8/8/8/8/8/8/8/8'`, never `viewOnly` at init — chessground then binds no touch handlers); database reads give up after 8 s (`withTimeout`) and use the phone's cache. Lichess-style animation in `site/board.js`: `jump` (no animation, re-measures the board with `cg.state.dom.bounds.clear()`), puzzles open on `prev_fen` and play the opponent's move, a wrong move slides back and the right one plays with a green arrow (`takeBack`). Four chips (Puzzles · Openings · Win · Endgames; `.modes.off` keeps the row's space while loading — when it appeared late it pushed the board a row down and every tap landed one row low). Drills: `site/drills.js` (pure), `site/drill-ui.js` (screens), `site/engine.js` (stockfish.js 19 lite single-threaded in `site/vendor/stockfish/`, GPL-3.0, depth 12 / 1.5 s). Vendor bundle now also exports `makeUci`, `parseSan`.

// The three drills on the board (13 Dec 2026): openings lines, keeping a won position, basic endgames.
// ctx (from app.js): { board, engine, today, claim, header, say, nextButton, save, modeDone }
import { position, normaliseUci } from './play.js';
import { lineUcis, lineMove, isHisPly, dueToday, playUci, gameState, winVerdict, winUsable, endVerdict, WIN } from './drills.js';
import { lm } from './board.js';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const sq = (n) => (n.charCodeAt(0) - 97) + 8 * (Number(n[1]) - 1);
const colorOf = (side) => (side === 'w' ? 'white' : 'black');
const pawns = (cp) => (Math.abs(cp) >= 9000 ? (cp > 0 ? 'mate coming' : 'getting mated') : `${cp >= 0 ? '+' : '−'}${Math.abs(cp / 100).toFixed(1)}`);

function uciOf(fen, side, orig, dest) {
  const role = position(fen).board.get(sq(orig))?.role;
  const last = (side === 'w' && dest[1] === '8') || (side === 'b' && dest[1] === '1');
  return normaliseUci(orig, dest, role, role === 'pawn' && last ? 'queen' : undefined);
}

// ---------------------------------------------------------------- openings
export function makeOpenings(ctx, lines) {
  let list = [], k = 0;
  const mode = {
    load(cards, { back } = {}) { list = dueToday(lines, cards, ctx.today, 'open-', 3, back); k = 0; },
    count: () => Math.max(0, list.length - k),
    show() { if (k >= list.length) return ctx.modeDone('Openings done for today ✓'); run(list[k]); },
    next() { k += 1; mode.show(); },
  };

  function run(line) {
    const alive = ctx.claim(), ucis = lineUcis(line), t0 = Date.now();
    let ply = 0, slips = 0, fen = START;
    ctx.header(`Openings · ${k + 1} of ${list.length}`);
    const leave = line.leave ? ` In your games you usually leave it at move ${Math.floor(line.leave.ply / 2) + 1} (you played ${line.leave.played}).` : '';
    ctx.say(`${line.name}.${leave}`);
    ctx.board.jump(START, undefined, colorOf(line.side));
    const step = () => {
      if (!alive()) return;
      if (ply >= ucis.length) return end();
      if (isHisPly(line, ply)) return ctx.board.free(fen, colorOf(line.side), onMove);
      setTimeout(() => {
        if (!alive()) return;
        fen = playUci(fen, ucis[ply]).fen;
        ctx.board.view(fen, lm(ucis[ply]));
        ply += 1; step();
      }, 450);
    };
    const onMove = (orig, dest) => {
      const uci = uciOf(fen, line.side, orig, dest);
      const r = lineMove(line, ply, uci);
      ctx.board.lock();
      if (r.ok) {
        fen = playUci(fen, uci).fen; ply += 1;
        ctx.say(`✓ ${r.san}`, 'ok');
        return step();
      }
      slips += 1;
      ctx.say(`✗ ${r.phrase} Play it.`, 'bad');
      const back = { fen, lastMove: ply ? lm(ucis[ply - 1]) : undefined };
      ctx.board.takeBack(alive, back, r.want, { play: false }, () => ctx.board.free(fen, colorOf(line.side), onMove));
    };
    const end = () => {
      const ok = slips === 0;
      ctx.say(ok ? `✓ ${line.name}: line done.` : `${line.name}: done with ${slips} slip${slips > 1 ? 's' : ''}. It comes back tomorrow.`, ok ? 'ok' : 'bad');
      ctx.save({ id: `open-${line.id}`, source: 'opening', uci: ucis[ucis.length - 1], ok, ms: Date.now() - t0, tags: ['opening'] });
      ctx.nextButton();
    };
    setTimeout(step, 600);
  }
  return mode;
}

// ---------------------------------------------------------------- playing on against the engine
// kind 'win': a position from his own games where he was +3 and later lost; kind 'endgame': a basic ending.
export function makeEngineDrill(ctx, kind, items) {
  let list = [], k = 0;
  const prefix = kind === 'win' ? 'win-' : 'end-';
  const label = kind === 'win' ? 'Win' : 'Endgames';
  const mode = {
    load(cards, { fresh } = {}) { list = dueToday(items, cards, ctx.today, prefix, fresh ?? (kind === 'win' ? 2 : 1)); k = 0; },
    count: () => Math.max(0, list.length - k),
    show() { if (k >= list.length) return ctx.modeDone(`${label} done for today ✓`); run(list[k]); },
    next() { k += 1; mode.show(); },
  };

  function run(item) {
    const alive = ctx.claim(), t0 = Date.now(), color = colorOf(item.side);
    const limit = kind === 'win' ? WIN.moves : item.limit;
    let fen = item.fen, moves = 0, lastCp = item.cp ?? 0;
    ctx.engine.start();
    ctx.header(`${label} · ${k + 1} of ${list.length}`);
    const begin = () => {
      if (item.prev_fen && item.last_move) {
        ctx.board.jump(item.prev_fen, undefined, color);
        setTimeout(() => { if (alive()) { ctx.board.view(fen, lm(item.last_move)); ctx.board.free(fen, color, onMove); } }, 500);
      } else {
        ctx.board.jump(fen, undefined, color);
        ctx.board.free(fen, color, onMove);
      }
    };
    if (kind === 'win') {
      // the page's engine judges every move, so it also gives the starting score; a position it does not see as won is skipped
      ctx.board.jump(item.prev_fen || fen, undefined, color);
      ctx.say('…');
      ctx.engine.analyse(fen).then((a) => {
        if (!alive()) return;
        if (!winUsable(a.cp)) { k += 1; mode.show(); return; }
        lastCp = a.cp;
        ctx.say(`From your game (${item.date}): you are ${pawns(a.cp)} here. Keep the win for ${WIN.moves} moves.${item.played ? ` In the game you played ${item.played}.` : ''}`);
        begin();
      }, () => ctx.say('The engine could not start on this device.', 'bad'));
    } else {
      ctx.say(`${item.name}: ${item.task}`);
      begin();
    }

    const verdict = (st, promoted, cp) => {
      if (kind === 'win') {
        if (st.mated) return { v: 'pass', why: '✓ Checkmate.' };
        if (st.over) return { v: 'fail', why: 'That lets the game end in a draw.' };
        const v = winVerdict(cp, moves);
        return { v, why: v === 'pass' ? `✓ Still winning after ${WIN.moves} moves (${pawns(cp)}).` : v === 'fail' && cp >= WIN.fail ? `The advantage shrank to ${pawns(cp)}.` : `The advantage is gone (${pawns(lastCp)} → ${pawns(cp)}).` };
      }
      return endVerdict(item, { ...st, promoted, moves, cp });
    };

    const finish = (ok, text) => {
      ctx.say(text, ok ? 'ok' : 'bad');
      ctx.save({ id: `${prefix}${item.id}`, source: kind, uci: '', ok, ms: Date.now() - t0, tags: [kind] });
      ctx.nextButton();
    };

    async function onMove(orig, dest) {
      ctx.board.lock();
      const before = fen, uci = uciOf(fen, item.side, orig, dest);
      const r = playUci(fen, uci);
      fen = r.fen; moves += 1;
      ctx.say('…');
      let st = gameState(fen), cp = st.mated ? 10000 : 0, reply = null;
      try {
        if (!st.over) { const a = await ctx.engine.analyse(fen); cp = -a.cp; reply = a.best; }
      } catch {
        return ctx.say('The engine could not start on this device.', 'bad');
      }
      if (!alive()) return;
      const v = verdict(st, uci.length === 5, cp);
      if (v.v === 'pass') return finish(true, v.why);
      if (v.v === 'fail') {
        const hint = await ctx.engine.analyse(before).catch(() => null);
        if (!alive()) return;
        const better = hint?.best && hint.best !== uci ? ` ${playUci(before, hint.best).san} was better than ${r.san}.` : '';
        finish(false, `✗ ${v.why}${better}`);
        if (hint?.best && hint.best !== uci) ctx.board.takeBack(alive, { fen: before, lastMove: undefined }, hint.best);
        return;
      }
      lastCp = cp;
      setTimeout(() => {
        if (!alive()) return;
        fen = playUci(fen, reply).fen;
        ctx.board.view(fen, lm(reply));
        st = gameState(fen);
        if (st.over) {   // the engine's move ended the game: mated or drawn on his side
          if (kind === 'endgame' && item.goal === 'hold' && !st.mated) return finish(true, '✓ Held the draw.');
          return finish(false, st.mated ? '✗ Checkmated.' : '✗ The game ended in a draw.');
        }
        const where = `move ${moves} of ${limit}`;
        ctx.say(kind === 'win' ? `✓ Still winning: ${pawns(cp)} · ${where}` : `${item.task} · ${where}`, kind === 'win' ? 'ok' : '');
        ctx.board.free(fen, color, onMove);
      }, 350);
    }
  }
  return mode;
}

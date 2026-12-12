// Pure puzzle logic (no DOM): judging answers, castling/promotion moves, bank puzzles.
import { Chess } from 'chessops/chess';
import { parseFen, makeFen } from 'chessops/fen';
import { parseUci } from 'chessops/util';
import { makeSan } from 'chessops/san';

const PROMO = { queen: 'q', rook: 'r', bishop: 'b', knight: 'n' };

export function position(fen) {
  return Chess.fromSetup(parseFen(fen).unwrap()).unwrap();
}

export function san(fen, uci) {
  return makeSan(position(fen), parseUci(uci));
}

export function normaliseUci(orig, dest, role, promotion) {
  if (role === 'king' && orig[0] === 'e' && (orig[1] === '1' || orig[1] === '8') && dest[1] === orig[1]) {
    if (dest[0] === 'h' || dest[0] === 'g') return `${orig}g${orig[1]}`;
    if (dest[0] === 'a' || dest[0] === 'c') return `${orig}c${orig[1]}`;
  }
  return orig + dest + (promotion ? PROMO[promotion] : '');
}

export function bankToPuzzle(b) {
  const pos = position(b.fen);
  pos.play(parseUci(b.moves[0]));
  return {
    id: `bank-${b.id}`, source: 'bank', fen: makeFen(pos.toSetup()), side: pos.turn === 'white' ? 'w' : 'b',
    last_move: b.moves[0], solution: b.moves.slice(1), rating: b.rating, tags: b.themes,
  };
}

// fen of a bank puzzle after `step` solution moves have been played
function fenAt(p, step) {
  const pos = position(p.fen);
  for (const u of p.solution.slice(0, step)) pos.play(parseUci(u));
  return makeFen(pos.toSetup());
}

function givesMate(fen, uci) {
  const pos = position(fen);
  pos.play(parseUci(uci));
  return pos.isCheckmate();
}

export function judge(p, uci, step = 0) {
  if (p.source === 'bank') {
    const fen = fenAt(p, step);
    const expected = p.solution[step];
    const ok = uci === expected || givesMate(fen, uci);
    const done = ok && (step + 1 >= p.solution.length || givesMate(fen, uci));
    const best = san(fen, expected);
    return {
      ok, done, best,
      reply: ok && !done ? p.solution[step + 1] : null,
      phrase: ok ? (done ? '✓ Solved.' : '✓ Keep going.') : `Not this one — ${best} was the move.`,
    };
  }
  const best = san(p.fen, p.best);
  const a = p.answers[uci];
  if (!a) return { ok: false, done: true, best, phrase: `${san(p.fen, uci)} isn't it — ${best} was safer.` };
  return { ok: a.ok, done: true, best, phrase: a.phrase };
}

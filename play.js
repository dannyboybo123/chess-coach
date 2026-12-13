// Pure puzzle logic (no DOM): judging answers, castling/promotion moves, bank puzzles.
import { Chess } from 'chessops/chess';
import { parseFen, makeFen } from 'chessops/fen';
import { parseUci } from 'chessops/util';
import { makeSan } from 'chessops/san';
import { addDays, localDay } from './srs.js';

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
    id: `bank-${b.id}`, source: 'bank', prev_fen: b.fen, fen: makeFen(pos.toSetup()), side: pos.turn === 'white' ? 'w' : 'b',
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

// his pieces (not pawns) under attack after the opponent's last move — by the piece that moved or any other
export function attackedBy(fen, lastMoveUci, side) {
  const pos = position(fen);
  const mine = side === 'w' ? 'white' : 'black';
  const theirs = mine === 'white' ? 'black' : 'white';
  const out = [];
  for (const s of pos.board[mine]) {
    const p = pos.board.get(s);
    if (p.role !== 'pawn' && pos.kingAttackers(s, theirs, pos.board.occupied).nonEmpty())
      out.push(String.fromCharCode(97 + (s % 8)) + (Math.floor(s / 8) + 1));
  }
  return out.sort();
}

// the threat check runs for his first 14 days, then only for a theme with >= 6 tries and > 50% missed in 7 days
export function tapActive(started, today, attempts, tags) {
  if (today < addDays(started, 14)) return true;
  const since = addDays(today, -7);
  return tags.some(t => {
    const recent = attempts.filter(a => localDay(a.at) >= since && (a.tags || []).includes(t));
    return recent.length >= 6 && recent.filter(a => !a.ok).length / recent.length > 0.5;
  });
}

// time spent on one puzzle; restarted when the threat check ends so it measures the solve only
export function puzzleTimer(now) {
  let t0 = now;
  return { elapsed: (n) => n - t0, restart: (n) => { t0 = n; } };
}

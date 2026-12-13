// Pure logic of the drills added on 13 Dec 2026 (no DOM, no engine): openings lines, keeping a won position,
// basic endgames, reading Stockfish's output.
import { parseSan, makeSan } from 'chessops/san';
import { parseUci, makeUci } from 'chessops/util';
import { makeFen } from 'chessops/fen';
import { position } from './play.js';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

// ---- openings
export function lineUcis(line) {
  const pos = position(line.fen || START);
  return line.moves.map((s) => {
    const m = parseSan(pos, s);
    if (!m) throw new Error(`${line.id}: ${s} is not legal`);
    const king = pos.board.get(m.from)?.role === 'king';
    pos.play(m);
    // chessops writes castling as king-takes-rook (e1h1); the board and the drills use e1g1 / e1c1
    let u = makeUci(m);
    if (king && u === 'e1h1') u = 'e1g1'; else if (king && u === 'e1a1') u = 'e1c1';
    else if (king && u === 'e8h8') u = 'e8g8'; else if (king && u === 'e8a8') u = 'e8c8';
    return u;
  });
}

export const isHisPly = (line, ply) => (ply % 2 === 0) === (line.side === 'w');

export function lineMove(line, ply, uci) {
  const want = lineUcis(line)[ply];
  const san = line.moves[ply];
  if (uci === want) return { ok: true, want, san };
  return { ok: false, want, san, phrase: `In this line the move is ${san}.` };
}

// due cards of this kind first (oldest due first), then lines a game brought back, then up to `fresh` items never seen,
// less the ones first seen today (so a second open the same day keeps the day's list)
export function dueToday(items, cards, today, prefix, fresh, back = new Set()) {
  const card = new Map(cards.filter(c => c.puzzle_id.startsWith(prefix)).map(c => [c.puzzle_id.slice(prefix.length), c]));
  const due = items.filter(x => card.has(x.id) && (card.get(x.id).due <= today || back.has(x.id)))
    .sort((a, b) => card.get(a.id).due.localeCompare(card.get(b.id).due));
  const seenToday = [...card.values()].filter(c => c.first_day === today).length;
  return [...due, ...items.filter(x => !card.has(x.id)).slice(0, Math.max(0, fresh - seenToday))];
}

// ---- engine output
export function parseInfo(line) {
  const m = / score (cp|mate) (-?\d+)/.exec(line);
  if (!line.startsWith('info') || !m) return null;
  return m[1] === 'cp' ? { cp: Number(m[2]) } : { mate: Number(m[2]) };
}
export function parseBest(line) {
  const b = line.split(' ')[1];
  return b && b !== '(none)' ? b : null;
}
export const scoreCp = (s) => (s.mate !== undefined ? (s.mate > 0 ? 10000 - s.mate : -10000 - s.mate) : s.cp);

// ---- positions
export function playUci(fen, uci) {
  const pos = position(fen);
  const m = parseUci(uci);
  const san = makeSan(pos, m);
  pos.play(m);
  return { fen: makeFen(pos.toSetup()), san };
}

export function gameState(fen) {
  const pos = position(fen);
  const mated = pos.isCheckmate(), stalemate = pos.isStalemate(), drawn = pos.isInsufficientMaterial() || pos.halfmoves >= 100;
  return { mated, stalemate, drawn, over: mated || stalemate || drawn };
}

// ---- keeping a won position (cp always from his side)
export const WIN = { start: 300, fail: 150, pass: 250, moves: 10 };
// the page's small engine must agree it is a win (lichess's evals come from a stronger engine)
export const winUsable = (cp) => cp >= WIN.pass;
export function winVerdict(cp, movesDone) {
  if (cp < WIN.fail) return 'fail';
  if (movesDone >= WIN.moves) return cp >= WIN.pass ? 'pass' : 'fail';
  return 'go';
}

// ---- endgames: goal mate / promote / hold; s = { mated, stalemate, drawn, promoted, moves, cp } after the moves so far
export function endVerdict(e, s) {
  if (e.goal === 'hold') {
    if (s.mated || s.cp < -300) return { v: 'fail', why: 'That loses — the draw was there.' };
    if (s.drawn || s.stalemate || s.moves >= e.limit) return { v: 'pass', why: '✓ Held the draw.' };
    return { v: 'go' };
  }
  if (s.mated) return { v: 'pass', why: '✓ Checkmate.' };
  if (s.stalemate) return { v: 'fail', why: 'Stalemate — always leave the king a square.' };
  if (s.drawn) return { v: 'fail', why: 'Only a draw is left.' };
  if (e.goal === 'promote' && s.promoted && s.cp >= 500) return { v: 'pass', why: '✓ Promoted, and the queen is safe.' };
  const floor = e.goal === 'mate' ? 500 : 200;      // a lost queen or rook drops to about 0; a small engine scores K+Q v K near +9
  if (s.cp < floor) return { v: 'fail', why: 'That gave the win away.' };
  if (s.moves >= e.limit) return { v: 'fail', why: `Not done in ${e.limit} moves.` };
  return { v: 'go' };
}

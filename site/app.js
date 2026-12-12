// The page: shows one puzzle at a time on the lichess board and the one-line explanation.
import { Chessground } from '@lichess-org/chessground';
import { chessgroundDests } from 'chessops/compat';
import { parseUci } from 'chessops/util';
import { makeFen } from 'chessops/fen';
import { position, judge, normaliseUci, bankToPuzzle } from './play.js';

const $ = (id) => document.getElementById(id);
const limitMinutes = (d) => (d <= '2027-01-28' ? 20 : 60);
const today = new Date().toISOString().slice(0, 10);

let queue = [], i = 0, step = 0, fen = '', started = 0, t0 = 0, attempts = [];
const cg = Chessground($('board'), { animation: { duration: 200 }, highlight: { lastMove: true, check: true } });

function sideColor(p) { return p.side === 'w' ? 'white' : 'black'; }

function setBoard(p, lastMove) {
  const pos = position(fen);
  cg.set({
    fen, orientation: sideColor(p), turnColor: pos.turn, lastMove,
    check: pos.isCheck() ? pos.turn : false,
    movable: { free: false, color: sideColor(p), dests: chessgroundDests(pos), events: { after: onMove } },
    drawable: { autoShapes: [] },
  });
}

function show() {
  const p = queue[i];
  step = 0; fen = p.fen; t0 = Date.now();
  $('count').textContent = `${i + 1} of ${queue.length}`;
  $('line').textContent = ' '; $('line').className = 'line';
  $('next').hidden = true;
  const lm = p.last_move ? [p.last_move.slice(0, 2), p.last_move.slice(2, 4)] : undefined;
  setBoard(p, lm);
}

function play(uci) {
  const pos = position(fen);
  pos.play(parseUci(uci));
  fen = makeFen(pos.toSetup());
}

function onMove(orig, dest) {
  const p = queue[i];
  const role = position(fen).board.get(parseSq(orig))?.role;
  const lastRank = (p.side === 'w' && dest[1] === '8') || (p.side === 'b' && dest[1] === '1');
  const uci = normaliseUci(orig, dest, role, role === 'pawn' && lastRank ? 'queen' : undefined);
  const r = judge(p, uci, step);
  attempts.push({ puzzle_id: p.id, source: p.source || 'own', uci, ok: r.ok, ms: Date.now() - t0, tags: p.tags || [], step });
  $('line').textContent = (r.ok ? '' : '✗ ') + r.phrase;
  $('line').className = 'line ' + (r.ok ? 'ok' : 'bad');
  if (r.ok && r.reply) {
    play(uci);
    cg.set({ movable: { color: undefined } });
    setTimeout(() => { play(r.reply); step += 2; setBoard(p, [r.reply.slice(0, 2), r.reply.slice(2, 4)]); }, 450);
    return;
  }
  cg.set({ movable: { color: undefined } });
  if (!r.ok) {
    const want = p.source === 'bank' ? p.solution[step] : p.best;
    cg.setAutoShapes([{ orig: want.slice(0, 2), dest: want.slice(2, 4), brush: 'green' }]);
  }
  $('next').hidden = false;
}

function parseSq(name) { return (name.charCodeAt(0) - 97) + 8 * (Number(name[1]) - 1); }

function tick() {
  const s = Math.floor((Date.now() - started) / 1000);
  $('clock').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function finish() {
  document.querySelector('main').innerHTML = `<p class="done">Done for today ✓<br><small>${attempts.filter(a => a.ok).length} right · ${attempts.filter(a => !a.ok).length} to repeat</small></p>`;
}

$('next').onclick = () => {
  i += 1;
  if (i >= queue.length || Date.now() - started >= limitMinutes(today) * 60000) return finish();
  show();
};

async function load() {
  const own = await (await fetch('data/puzzles.json')).json();
  const bank = await (await fetch('data/bank/hangingPiece.json')).json();
  queue = [...own, ...bank.slice(0, 20).map(bankToPuzzle)];
  started = Date.now();
  setInterval(tick, 1000);
  show();
}

load();

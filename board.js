// Board moves shared by every exercise: jump to a new position without animation, show a position, let him move,
// and slide a wrong move back (then play or point at the right one), like lichess.
import { chessgroundDests } from 'chessops/compat';
import { position } from './play.js';
import { playUci } from './drills.js';

export const lm = (u) => (u ? [u.slice(0, 2), u.slice(2, 4)] : undefined);

export function makeBoard(cg) {
  const config = (fen, lastMove, orientation) => {
    const pos = position(fen);
    const c = { fen, lastMove, turnColor: pos.turn, check: pos.isCheck() ? pos.turn : false,
      movable: { color: undefined, dests: new Map() }, drawable: { autoShapes: [] } };
    if (orientation) c.orientation = orientation;
    return c;
  };
  const b = {
    // a new exercise: no pieces flying across the board
    jump(fen, lastMove, orientation) {
      cg.state.dom.bounds.clear();     // where the board is on screen may have changed since the last exercise
      cg.set({ animation: { enabled: false } });
      cg.set(config(fen, lastMove, orientation));
      cg.set({ animation: { enabled: true } });
    },
    view(fen, lastMove) { cg.set(config(fen, lastMove)); },
    free(fen, color, after) {
      const pos = position(fen);
      cg.set({ turnColor: pos.turn, movable: { free: false, color, dests: chessgroundDests(pos), events: { after } } });
    },
    lock() { cg.set({ movable: { color: undefined } }); },
    arrow(u) { cg.setAutoShapes([{ orig: u.slice(0, 2), dest: u.slice(2, 4), brush: 'green' }]); },
    // the wrong move slides back, then the right one is played out (or only pointed at, when he must play it)
    takeBack(alive, back, want, { play = true } = {}, done) {
      setTimeout(() => {
        if (!alive()) return;
        b.view(back.fen, back.lastMove);
        setTimeout(() => {
          if (!alive()) return;
          if (play) b.view(playUci(back.fen, want).fen, lm(want));
          b.arrow(want);
          if (done) done();
        }, 450);
      }, 650);
    },
  };
  return b;
}

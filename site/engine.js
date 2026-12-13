// Stockfish in the page (stockfish.js 19 lite, single-threaded: no special server headers needed on GitHub Pages).
// One search at a time; each answer is { best, cp } with cp from the side to move (mate counted as ±10000).
import { parseInfo, parseBest, scoreCp } from './drills.js';

export function makeEngine(url = 'vendor/stockfish/stockfish-19-lite-single.js') {
  let worker = null, ready = null, chain = Promise.resolve();
  const boot = () => {
    if (ready) return ready;
    worker = new Worker(url);
    ready = new Promise((res, rej) => {
      const t = setTimeout(() => rej(new Error('engine did not start')), 20000);
      const h = (e) => { if (e.data === 'uciok') { clearTimeout(t); worker.removeEventListener('message', h); res(); } };
      worker.addEventListener('message', h);
      worker.postMessage('uci');
    });
    return ready;
  };
  const search = (fen, depth, movetime) => new Promise((res) => {
    let score = { cp: 0 };
    const h = (e) => {
      const line = String(e.data);
      const s = parseInfo(line);
      if (s) score = s;
      else if (line.startsWith('bestmove')) { worker.removeEventListener('message', h); res({ best: parseBest(line), cp: scoreCp(score) }); }
    };
    worker.addEventListener('message', h);
    worker.postMessage(`position fen ${fen}`);
    worker.postMessage(`go depth ${depth} movetime ${movetime}`);
  });
  return {
    start: () => boot().catch(() => {}),
    analyse(fen, { depth = 12, movetime = 1500 } = {}) {
      const job = chain.then(() => boot()).then(() => search(fen, depth, movetime));
      chain = job.catch(() => {});
      return job;
    },
  };
}

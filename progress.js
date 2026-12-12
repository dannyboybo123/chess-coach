// Progress view: one big number + a line per item, and the themes he misses most this week.
import { addDays } from './srs.js';
import { GENERIC } from './session.js';

const NAMES = { mateIn1: 'Mate in 1', mateIn2: 'Mate in 2', fork: 'Forks', pin: 'Pins', skewer: 'Skewers',
  discoveredAttack: 'Discovered attacks', hangingPiece: 'Hanging pieces', trappedPiece: 'Trapped pieces',
  backRankMate: 'Back-rank mates', deflection: 'Deflection', attraction: 'Attraction',
  capturingDefender: 'Taking the defender', exposedKing: 'Exposed king', defensiveMove: 'Defending', advantage: 'Winning material' };

function shares(attempts, from, to) {
  const c = {};
  let n = 0;
  for (const a of attempts) {
    const d = (a.at || '').slice(0, 10);
    if (a.ok || d < from || d >= to) continue;
    for (const t of a.tags || []) if (NAMES[t] && !GENERIC.has(t)) { c[t] = (c[t] || 0) + 1; n++; }
  }
  return Object.fromEntries(Object.entries(c).map(([t, v]) => [t, v / n]));
}

export function themeShares(attempts, today) {
  const end = addDays(today, 1);
  const now = shares(attempts, addDays(today, -7), end);
  const prev = shares(attempts, addDays(today, -14), addDays(today, -7));
  return Object.entries(now).sort((a, b) => b[1] - a[1]).map(([tag, share]) => ({ tag, share, prev: prev[tag] || 0 }));
}

export function sparkPath(points, w, h) {
  if (!points.length) return '';
  if (points.length === 1) return `M0,${h / 2} L${w},${h / 2}`;
  const ys = points.map(p => p[1]);
  const lo = Math.min(...ys), hi = Math.max(...ys), span = hi - lo || 1;
  return points.map((p, k) => `${k ? 'L' : 'M'}${Math.round((k / (points.length - 1)) * w)},${Math.round(h - ((p[1] - lo) / span) * h)}`).join(' ');
}

function tile(title, points, note = '') {
  const last = points.length ? points[points.length - 1][1] : '–';
  return `<div class="tile"><div class="tile-head"><span>${title}</span><b>${typeof last === 'number' ? Math.round(last * 100) / 100 : last}</b></div>
    <svg viewBox="0 0 300 50" preserveAspectRatio="none"><path d="${sparkPath(points.slice(-120), 300, 46)}" transform="translate(0,2)"/></svg>
    ${note ? `<small>${note}</small>` : ''}</div>`;
}

export function renderProgress(el, data, profile, attempts, today) {
  const themes = themeShares(attempts, today);
  el.innerHTML = [
    `<div class="tile"><div class="tile-head"><span>Puzzle rating</span><b>${Math.round(profile.rating)}</b></div><small>± ${Math.round(profile.rd)}</small></div>`,
    tile('lichess rapid · goal 2000', data.lichess_rapid || []),
    tile('lichess blitz', data.lichess_blitz || []),
    tile('chess.com rapid', data.chesscom_rapid || []),
    tile('Simple drops per game', data.drops_per_game || [], 'pieces left hanging or moved onto an attacked square; lower is better'),
    `<div class="tile"><div class="tile-head"><span>Missed most this week</span></div>${themes.length
      ? themes.slice(0, 6).map(t => `<div class="row"><span>${NAMES[t.tag]}</span><span>${Math.round(t.share * 100)}% ${t.share < t.prev ? '↓' : t.share > t.prev ? '↑' : '→'}</span></div>`).join('')
      : '<small>No misses yet this week.</small>'}</div>`,
  ].join('');
}

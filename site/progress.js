// Progress view: one big number + a line per item, and the themes he misses most this week.
import { addDays, localDay } from './srs.js';
import { GENERIC } from './session.js';

const NAMES = { mateIn1: 'Mate in 1', mateIn2: 'Mate in 2', fork: 'Forks', pin: 'Pins', skewer: 'Skewers',
  discoveredAttack: 'Discovered attacks', hangingPiece: 'Hanging pieces', trappedPiece: 'Trapped pieces',
  backRankMate: 'Back-rank mates', deflection: 'Deflection', attraction: 'Attraction',
  capturingDefender: 'Taking the defender', exposedKing: 'Exposed king', defensiveMove: 'Defending', advantage: 'Winning material' };

function shares(attempts, from, to) {
  const c = {};
  let n = 0;
  for (const a of attempts) {
    const d = localDay(a.at);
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

// the nightly game checks before and after the drills began: drops per game, wins kept from +3, staying in the lines
export const DRILLS_FROM = '2026-12-13';
export function beforeAfter(rows, from = DRILLS_FROM) {
  const split = (keep, value) => {
    const day = (r) => new Date(r.ms).toLocaleDateString('en-CA');
    const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
    const b = rows.filter(r => keep(r) && day(r) < from).map(value), a = rows.filter(r => keep(r) && day(r) >= from).map(value);
    return { before: avg(b), after: avg(a), nb: b.length, na: a.length };
  };
  return {
    drops: split(r => typeof r.drops === 'number', r => r.drops),
    kept: split(r => r.up3 === true, r => (r.won ? 1 : 0)),
    stay: split(r => !!r.opening, r => (r.opening.left ? 0 : 1)),
  };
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

function compareTile(checks) {
  const b = beforeAfter(checks);
  const num = (v) => (v === null ? '–' : (Math.round(v * 10) / 10).toFixed(1));
  const pct = (v) => (v === null ? '–' : `${Math.round(v * 100)}%`);
  const row = (name, x, f) => `<div class="row"><span>${name}</span><span>${f(x.before)} → ${f(x.after)} <small>(${x.nb} · ${x.na} games)</small></span></div>`;
  return `<div class="tile"><div class="tile-head"><span>Your games: before → since the drills (${DRILLS_FROM.slice(8)} Dec)</span></div>
    ${row('Pieces left hanging per game', b.drops, num)}${row('Won when you were +3', b.kept, pct)}${row('Stayed in your opening lines', b.stay, pct)}
    <small>From the nightly check of your new games. Lower is better for hanging pieces; higher for the other two.</small></div>`;
}

export function renderProgress(el, data, profile, attempts, today, checks = []) {
  const themes = themeShares(attempts, today);
  el.innerHTML = [
    compareTile(checks),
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

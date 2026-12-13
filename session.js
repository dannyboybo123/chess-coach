// Today's queue: due repeats -> up to 10 new puzzles from his games -> lichess puzzles on his weakest theme.
import { bankToPuzzle } from './play.js';
import { addDays, localDay } from './srs.js';

const NEW_OWN = 10, BANK_FILL = 30, BANDS = [150, 300, 600, Infinity];
export const GENERIC = new Set(['advantage', 'crushing', 'equality']);   // on almost every puzzle: never a weakness

export const limitMinutes = (day) => (day <= '2027-01-28' ? 20 : 60);

// themes ordered by his misses in the last 7 days, then hanging pieces, then the rest; generic tags last
export function themeRanking(attempts, today, themes) {
  const since = addDays(today, -7);
  const miss = {};
  for (const a of attempts) {
    if (a.ok || localDay(a.at) < since) continue;
    for (const t of a.tags || []) if (themes.includes(t) && !GENERIC.has(t)) miss[t] = (miss[t] || 0) + 1;
  }
  const ranked = Object.entries(miss).sort((x, y) => y[1] - x[1]).map(([t]) => t);
  const rest = ['hangingPiece', ...themes.filter(t => !GENERIC.has(t)), ...themes.filter(t => GENERIC.has(t))];
  return [...new Set([...ranked, ...rest])].filter(t => themes.includes(t));
}

export function weakestTheme(attempts, today, themes) {
  return themeRanking(attempts, today, themes)[0] || 'hangingPiece';
}

// extra: { ownNew, bankNew } = new today already (from the saved cards), relearn = puzzle ids a game mistake brings back,
// gameMisses = his game mistakes shaped like missed puzzles
export function build(today, puzzles, bank, cards, profile, attempts, extra = {}) {
  const { ownNew = 0, bankNew = 0, relearn = [], gameMisses = [] } = extra;
  const card = new Map(cards.map(c => [c.puzzle_id, c]));
  const bankById = new Map();
  for (const items of Object.values(bank)) for (const b of items) bankById.set(`bank-${b.id}`, b);
  const ownById = new Map(puzzles.map(p => [p.id, p]));

  const due = cards.filter(c => c.due <= today)
    .map(c => ownById.get(c.puzzle_id) || (bankById.has(c.puzzle_id) ? bankToPuzzle(bankById.get(c.puzzle_id)) : null))
    .filter(Boolean);
  const back = relearn.filter(id => !due.some(p => p.id === id)).map(id => ownById.get(id)).filter(Boolean);
  const fresh = puzzles.filter(p => !card.has(p.id))
    .sort((a, b) => (b.date || '').localeCompare(a.date || '')).slice(0, Math.max(0, NEW_OWN - ownNew));

  const rating = profile?.rating ?? 1500;
  const fill = [], room = Math.max(0, BANK_FILL - bankNew);
  const taken = new Set();
  // weakest theme first; widen the rating band before moving to the next theme, so the fill never runs dry
  for (const theme of themeRanking([...attempts, ...gameMisses], today, Object.keys(bank))) {
    for (const band of BANDS) {
      for (const b of bank[theme] || []) {
        if (fill.length >= room) break;
        const id = `bank-${b.id}`;
        if (card.has(id) || taken.has(id) || Math.abs(b.rating - rating) > band) continue;
        taken.add(id);
        fill.push(bankToPuzzle(b));
      }
    }
    if (fill.length >= room) break;
  }
  return [...due, ...back, ...fresh, ...fill];
}

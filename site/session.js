// Today's queue: due repeats -> up to 10 new puzzles from his games -> lichess puzzles on his weakest theme.
import { bankToPuzzle } from './play.js';
import { addDays } from './srs.js';

const NEW_OWN = 10, BANK_FILL = 30, NEAR = 150;

export const limitMinutes = (day) => (day <= '2027-01-28' ? 20 : 60);

export function weakestTheme(attempts, today, themes) {
  const since = addDays(today, -7);
  const miss = {};
  for (const a of attempts) {
    if (a.ok || (a.at || '').slice(0, 10) < since) continue;
    for (const t of a.tags || []) if (themes.includes(t)) miss[t] = (miss[t] || 0) + 1;
  }
  const best = Object.entries(miss).sort((x, y) => y[1] - x[1])[0];
  return best ? best[0] : 'hangingPiece';
}

export function build(today, puzzles, bank, cards, profile, attempts) {
  const card = new Map(cards.map(c => [c.puzzle_id, c]));
  const bankById = new Map();
  for (const items of Object.values(bank)) for (const b of items) bankById.set(`bank-${b.id}`, b);
  const ownById = new Map(puzzles.map(p => [p.id, p]));

  const due = cards.filter(c => c.due <= today)
    .map(c => ownById.get(c.puzzle_id) || (bankById.has(c.puzzle_id) ? bankToPuzzle(bankById.get(c.puzzle_id)) : null))
    .filter(Boolean);
  const fresh = puzzles.filter(p => !card.has(p.id))
    .sort((a, b) => (b.date || '').localeCompare(a.date || '')).slice(0, NEW_OWN);

  const rating = profile?.rating ?? 1500;
  const theme = weakestTheme(attempts, today, Object.keys(bank));
  const fill = (bank[theme] || []).filter(b => !card.has(`bank-${b.id}`) && Math.abs(b.rating - rating) <= NEAR)
    .slice(0, BANK_FILL).map(bankToPuzzle);
  return [...due, ...fresh, ...fill];
}

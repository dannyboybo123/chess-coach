// The shared day (13 Dec 2026): a clock that counts only practice time, the same list on every device,
// 12 minutes of puzzles then the drills, and what the nightly check of his new games changes in tomorrow's drills.
import { limitMinutes, GENERIC } from './session.js';
import { localDay } from './srs.js';

const IDLE = 120000, MAX_GAP = 5000, LAST_GAMES = 10;
const DRILLS = ['openings', 'win', 'endgames'];

export const puzzleMinutes = (day) => Math.round(limitMinutes(day) * 0.6);

// one tick of the clock: counts only while the page is in front and he moved in the last 2 minutes
export function practise(used, { gap, sinceAction, visible }) {
  return visible && sinceAction < IDLE && gap > 0 ? used + Math.min(gap, MAX_GAP) : used;
}

export function mergeUsed(local, serverMs, today) {
  return Math.max(local && local.day === today ? local.ms : 0, serverMs || 0);
}

// puzzles first; after their share, the first drill with something left; puzzles again when the drills are done
export function pickMode(used, day, counts) {
  const drill = DRILLS.find(m => counts[m] > 0);
  if (counts.puzzles > 0 && (used < puzzleMinutes(day) * 60000 || !drill)) return 'puzzles';
  return drill || 'puzzles';
}

export const newToday = (cards, today, test) => cards.filter(c => c.first_day === today && test(c.puzzle_id)).length;
export const doneToday = (cards, today, test) => cards.filter(c => localDay(c.last_at) === today && test(c.puzzle_id)).length;

const lastAt = (card) => (card?.last_at ? Date.parse(card.last_at) : 0);

// opening lines he drilled and then left in a game played after the drill
export function comeBack(checks, cards) {
  const card = new Map(cards.map(c => [c.puzzle_id, c]));
  const out = new Set();
  for (const r of checks) {
    if (!r.opening?.left) continue;
    for (const id of r.opening.lines) {
      const c = card.get(`open-${id}`);
      if (c && r.ms > lastAt(c)) out.add(id);
    }
  }
  return out;
}

// his game mistakes, shaped like missed puzzles
export const gameMisses = (checks) => checks.filter(r => r.tags?.length).map(r => ({ ok: false, tags: r.tags, at: new Date(r.ms).toISOString() }));

// for each theme of a mistake in a game, the most learned puzzle of that theme answered before the game; at most 3
export function relearn(checks, cards, puzzles, today) {
  const card = new Map(cards.map(c => [c.puzzle_id, c]));
  const picked = [];
  const seen = new Set();
  for (const r of [...checks].sort((a, b) => b.ms - a.ms)) {
    for (const t of r.tags || []) {
      if (GENERIC.has(t) || seen.has(t) || picked.length >= 3) continue;
      const best = puzzles
        .filter(p => (p.tags || []).includes(t) && !picked.includes(p.id))
        .map(p => [p, card.get(p.id)])
        .filter(([, c]) => c && c.step >= 1 && c.due > today && lastAt(c) < r.ms)
        .sort((a, b) => b[1].step - a[1].step)[0];
      if (best) { seen.add(t); picked.push(best[0].id); }
    }
  }
  return picked;
}

// fresh Win positions a day: 4 when he kept the win in fewer than 2 of 3 of his last 10 games at +3
export function winFresh(checks) {
  const up = checks.filter(r => r.up3).sort((a, b) => a.ms - b.ms).slice(-LAST_GAMES);
  if (up.length < 3) return 2;
  return up.filter(r => r.won).length * 3 < up.length * 2 ? 4 : 2;
}

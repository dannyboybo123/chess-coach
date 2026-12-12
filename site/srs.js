// Repeats: a miss comes back tomorrow; right answers wait 1, 3, 7, then 21 days; under 15 s skips a step.
export const STEPS = [1, 3, 7, 21];
const FAST_MS = 15000;

export function addDays(day, n) {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function next(card, ok, ms, today) {
  const cur = card ? card.step : -1;
  const step = ok ? Math.min(STEPS.length - 1, cur + (ms < FAST_MS ? 2 : 1)) : 0;
  return { step, due: addDays(today, STEPS[step]) };
}

// the local calendar day (Italy) of a saved timestamp; slicing the ISO string would give the UTC day
export function localDay(iso) {
  return iso ? new Date(iso).toLocaleDateString('en-CA') : '';
}

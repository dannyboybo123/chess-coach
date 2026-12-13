// The page: four exercises on the lichess board (puzzles, openings, keeping a win, endgames), one-line explanations,
// repeats, puzzle rating, saving. The 20-minute day (60 from February) covers all four.
import { Chessground } from '@lichess-org/chessground';
import { parseUci } from 'chessops/util';
import { makeFen } from 'chessops/fen';
import { createClient } from '@supabase/supabase-js';
import { position, judge, normaliseUci, attackedBy, tapActive, puzzleTimer } from './play.js';
import { build, limitMinutes } from './session.js';
import { next as nextCard } from './srs.js';
import { update as glicko, DEFAULT } from './glicko.js';
import { makeStore, fetchAll, profileToSave, withTimeout } from './store.js';
import { practise, mergeUsed, pickMode, newToday, doneToday, comeBack, gameMisses, relearn, winFresh } from './day.js';
import { renderProgress } from './progress.js';
import { makeBoard, lm } from './board.js';
import { makeEngine } from './engine.js';
import { makeOpenings, makeEngineDrill } from './drill-ui.js';
import { SUPABASE_URL, SUPABASE_KEY, BANK_RD } from './config.js';

const $ = (id) => document.getElementById(id);
const today = new Date().toLocaleDateString('en-CA');           // YYYY-MM-DD, local day
const THEMES = ['mateIn1', 'mateIn2', 'fork', 'pin', 'skewer', 'discoveredAttack', 'hangingPiece', 'trappedPiece',
  'backRankMate', 'deflection', 'attraction', 'capturingDefender', 'exposedKing', 'defensiveMove', 'advantage'];

let client, store, queue = [], i = 0, step = 0, fen = '', timer = puzzleTimer(0), missed = false, profileSource = 'default';
let used = 0, lastTick = Date.now(), lastAction = Date.now(), savedUsed = -1, dayReady = false, puzzlesDone = 0;   // practice ms today, shared by every device
let cards = new Map(), profile = { ...DEFAULT, started: today }, done = { ok: 0, bad: 0 }, recent = [], mode = 'puzzles', modes = {};
// empty until the first exercise is ready: no start position that looks playable while the data loads
const cg = Chessground($('board'), { fen: '8/8/8/8/8/8/8/8', blockTouchScroll: true, animation: { duration: 250 }, highlight: { lastMove: true, check: true } });
// chessground ends a drag only on touchend; a touch the phone cancels would leave the piece stuck in the air
document.addEventListener('touchcancel', () => cg.cancelMove());
const board = makeBoard(cg);

const sideColor = (p) => (p.side === 'w' ? 'white' : 'black');
const sq = (n) => (n.charCodeAt(0) - 97) + 8 * (Number(n[1]) - 1);
const cache = { get: (k, d) => JSON.parse(localStorage.getItem(k) || 'null') ?? d, set: (k, v) => localStorage.setItem(k, JSON.stringify(v)) };
let token = 0;
const claim = () => { const t = ++token; return () => t === token; };   // a timer from an exercise he has left does nothing
const say = (text, cls = '') => { $('line').textContent = text; $('line').className = `line ${cls}`; };
const timeUp = () => used >= limitMinutes(today) * 60000;
const isOwn = (id) => !id.startsWith('bank-') && !/^(open|win|end)-/.test(id);
const isPuzzle = (id) => isOwn(id) || id.startsWith('bank-');
const counts = () => Object.fromEntries(Object.entries(modes).map(([m, x]) => [m, x.count()]));

function setBoard(p, lastMove) {
  board.view(fen, lastMove);
  board.free(fen, sideColor(p), onMove);
}

// ---------------------------------------------------------------- puzzles
function show() {
  const p = queue[i], alive = claim();
  step = 0; fen = p.fen; timer = puzzleTimer(Date.now()); missed = false;
  $('count').textContent = `${puzzlesDone + i + 1} of ${puzzlesDone + queue.length}`;
  say(' ');
  $('next').hidden = true; $('tapdone').hidden = true;
  const opened = () => {
    setBoard(p, lm(p.last_move));
    timer.restart(Date.now());
    if (p.source !== 'bank' && p.last_move && tapActive(profile.started || today, today, recent, p.tags || [])) startTap(p);
  };
  if (p.prev_fen && p.last_move) {      // like lichess: the puzzle opens one move earlier and their move plays out
    board.jump(p.prev_fen, undefined, sideColor(p));
    setTimeout(() => { if (alive()) opened(); }, 500);
  } else {
    board.jump(p.fen, lm(p.last_move), sideColor(p));
    opened();
  }
}

// threat check: before moving, he taps what their last move attacked; shown, not scored
function startTap(p) {
  const tapped = new Set();
  const circles = (set, brush) => [...set].map(k => ({ orig: k, brush }));
  cg.set({ movable: { color: undefined }, events: { select: (k) => {
    tapped.has(k) ? tapped.delete(k) : tapped.add(k);
    cg.setAutoShapes(circles(tapped, 'blue'));
  } } });
  say('After their move: which of your pieces are under attack? Tap them, then Done. (Pieces move after Done.)');
  $('tapdone').hidden = false;
  $('tapdone').onclick = () => {
    const answer = attackedBy(p.fen, p.last_move, p.side);
    const pos = position(p.fen);
    const names = answer.map(k => `${pos.board.get(sq(k)).role} on ${k}`).join(' and ');
    const right = answer.length === tapped.size && answer.every(k => tapped.has(k));
    say((right ? '✓ ' : '') + (answer.length ? `Under attack: your ${names}. Now find your move.` : 'Nothing of yours is under attack. Now find your move.'), right ? 'ok' : '');
    $('tapdone').hidden = true;
    cg.set({ events: { select: undefined } });
    board.free(fen, sideColor(p), onMove);
    cg.setAutoShapes(circles(new Set(answer), 'red'));
    timer.restart(Date.now());
  };
}

function play(uci) {
  const pos = position(fen);
  pos.play(parseUci(uci));
  fen = makeFen(pos.toSetup());
}

async function saveResult({ id, source, uci, ok, ms, tags, stepNo = 0, cardMs = ms }) {
  ok ? done.ok++ : done.bad++;
  await store.save('chess_attempts', { puzzle_id: id, source, uci, ok, ms: Math.min(ms, 2e9), step: stepNo, tags, at: new Date().toISOString() });
  const c = { puzzle_id: id, ...nextCard(cards.get(id) || null, ok, cardMs, today), last_at: new Date().toISOString(),
    first_day: cards.get(id)?.first_day || today };
  cards.set(id, c);
  await store.save('chess_cards', c);
  cache.set('chess_cards_cache', [...cards.values()]);
  refreshChips();
}

async function record(p, uci, ok) {
  const source = p.source || 'own';
  await saveResult({ id: p.id, source, uci, ok, ms: timer.elapsed(Date.now()), tags: p.tags || [], stepNo: step });
  if (source === 'bank' && !cache.get(`seen-${p.id}-${today}`, false)) {   // rating moves on lichess puzzles only, once a day each
    cache.set(`seen-${p.id}-${today}`, true);
    profile = { ...profile, ...glicko(profile, [{ rating: p.rating, rd: BANK_RD, score: ok ? 1 : 0 }]) };
    const row = profileToSave(profile, profileSource);
    if (row) await store.save('chess_profile', row);
  }
  cache.set('chess_profile_cache', profile);
}

function onMove(orig, dest) {
  const p = queue[i], alive = claim();
  const role = position(fen).board.get(sq(orig))?.role;
  const lastRank = (p.side === 'w' && dest[1] === '8') || (p.side === 'b' && dest[1] === '1');
  const uci = normaliseUci(orig, dest, role, role === 'pawn' && lastRank ? 'queen' : undefined);
  const r = judge(p, uci, step);
  cg.setAutoShapes([]);
  say((r.ok ? '' : '✗ ') + r.phrase, r.ok ? 'ok' : 'bad');
  board.lock();
  if (r.ok && r.reply) {
    play(uci);
    setTimeout(() => { if (!alive()) return; play(r.reply); step += 2; setBoard(p, lm(r.reply)); }, 450);
    return;
  }
  if (!r.ok) {
    missed = true;
    const want = p.source === 'bank' ? p.solution[step] : p.best;
    const last = step === 0 ? lm(p.last_move) : lm(p.solution[step - 1]);
    takeBack(alive, { fen, lastMove: last }, want);
  }
  record(p, uci, r.ok && !missed);
  $('next').hidden = false;
}

const takeBack = (alive, back, want) => board.takeBack(alive, back, want);

const puzzles = {
  count: () => Math.max(0, queue.length - i),
  show() { if (i >= queue.length) return modeDone('Puzzles done for today ✓'); show(); },
  next() { i += 1; puzzles.show(); },
};

// ---------------------------------------------------------------- modes, clock, day end
function tick() {
  const now = Date.now();
  used = practise(used, { gap: now - lastTick, sinceAction: now - lastAction, visible: document.visibilityState === 'visible' });
  lastTick = now;
  if (dayReady) cache.set('chess_day', { day: today, ms: used });
  const s = Math.floor(used / 1000);
  $('clock').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function showBoard(on) {
  $('board').hidden = !on; $('line').hidden = !on; $('done').hidden = on;
  if (!on) { $('next').hidden = true; $('tapdone').hidden = true; }
}

function modeDone(text) {
  claim();
  $('count').textContent = 'Chess coach';
  showBoard(false);
  const left = Object.entries(modes).filter(([m, x]) => m !== mode && x.count() > 0).map(([m]) => NAMES[m]);
  $('done').innerHTML = `${text}${left.length ? `<br><small>Still for today: ${left.join(', ')}.</small>` : ''}`;
}

function finishDay() {
  claim();
  showBoard(false);
  $('count').textContent = 'Chess coach';
  $('done').innerHTML = `Done for today ✓<br><small>${done.ok} right · ${done.bad} to repeat · puzzle rating ${Math.round(profile.rating)}</small>`;
}

const NAMES = { puzzles: 'Puzzles', openings: 'Openings', win: 'Win', endgames: 'Endgames' };
function refreshChips() {
  for (const b of document.querySelectorAll('#modes .chip')) {
    const n = modes[b.dataset.mode]?.count() ?? 0;
    b.querySelector('small').textContent = n ? String(n) : '✓';
    b.classList.toggle('on', b.dataset.mode === mode);
  }
}

function select(m) {
  mode = m;
  $('today').hidden = false; $('progress').hidden = true; $('toggle').textContent = 'Progress';
  refreshChips();
  if (timeUp()) return finishDay();
  showBoard(true);
  $('next').hidden = true; $('tapdone').hidden = true;
  modes[m].show();
}

// the day's practice time goes to the server every 30 s and when the page goes to the background
function saveUsed() {
  if (!dayReady || used === savedUsed) return;     // never before the saved time is read: 0 would overwrite it
  savedUsed = used;
  store.save('chess_days', { day: today, ms: Math.round(used), updated_at: new Date().toISOString() });
}
for (const ev of ['pointerdown', 'keydown', 'touchstart']) document.addEventListener(ev, () => { lastAction = Date.now(); }, { passive: true });
document.addEventListener('visibilitychange', () => { lastTick = Date.now(); if (document.visibilityState === 'hidden') saveUsed(); });

$('next').onclick = () => {
  $('next').hidden = true;
  if (timeUp()) return finishDay();
  if (mode === 'puzzles') {           // after 12 minutes of puzzles the drills get their turn
    const m = pickMode(used, today, { ...counts(), puzzles: puzzles.count() - 1 });
    if (m !== 'puzzles') { i += 1; return select(m); }
  }
  modes[mode].next();
  refreshChips();
};

async function fetchJson(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url} ${r.status}`);
  return r.json();
}

async function load() {
  client = createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: false },
  });
  const insert = (t, row) => (t === 'chess_attempts' ? client.from(t).insert(row) : client.from(t).upsert(row));
  store = makeStore({ insert, storage: localStorage });
  store.flush();                                   // in the background: a hanging connection must not block the board

  const since = new Date(Date.now() - 14 * 864e5).toISOString();
  const failed = [{ error: 1 }, { error: 1 }, { error: 1 }];
  // a database that does not answer in 8 s: go on with this phone's saved copy instead of "Loading…" for ever
  const [c, pr, at, dy] = await withTimeout(Promise.all([
    fetchAll((a, b) => client.from('chess_cards').select('*').order('puzzle_id').range(a, b))
      .then(data => ({ data, error: null }), error => ({ data: null, error })),
    client.from('chess_profile').select('*').eq('id', 1),
    client.from('chess_attempts').select('ok,tags,at').gte('at', since),
    client.from('chess_days').select('ms').eq('day', today),
  ]), 8000).catch(() => [...failed, { error: 1 }]);
  const cardRows = c.error ? cache.get('chess_cards_cache', []) : c.data;
  cards = new Map(cardRows.map(r => [r.puzzle_id, r]));
  if (!pr.error && pr.data?.length) { profile = pr.data[0]; profileSource = 'server'; }
  else if (cache.get('chess_profile_cache', null)) { profile = cache.get('chess_profile_cache', profile); profileSource = 'cache'; }
  const attempts = at.error ? [] : at.data;
  recent = attempts;
  used = mergeUsed(cache.get('chess_day', null), dy.error ? 0 : dy.data?.[0]?.ms, today);
  dayReady = true;

  const progressData = await fetchJson('data/progress.json').catch(() => ({}));
  let checkRows = [];
  $('toggle').onclick = (e) => {
    e.preventDefault();
    const showing = !$('progress').hidden;
    if (!showing) renderProgress($('progress'), progressData, profile, recent, today, checkRows);
    $('progress').hidden = showing; $('today').hidden = !showing;
    $('toggle').textContent = showing ? 'Progress' : 'Today';
  };
  const [own, openings, wins, endgames, checks, bankList] = await Promise.all([
    fetchJson('data/puzzles.json'),
    fetchJson('data/openings.json').catch(() => []),
    fetchJson('data/wins.json').catch(() => []),
    fetchJson('data/endgames.json').catch(() => []),
    fetchJson('data/checks.json').catch(() => []),     // the nightly check of his new games
    Promise.all(THEMES.map(async t => [t, await fetchJson(`data/bank/${t}.json`)])),
  ]);
  checkRows = checks;
  const cardList = [...cards.values()];
  queue = build(today, own, Object.fromEntries(bankList), cardList, profile, attempts, {
    ownNew: newToday(cardList, today, isOwn), bankNew: newToday(cardList, today, (id) => id.startsWith('bank-')),
    relearn: relearn(checks, cardList, own, today), gameMisses: gameMisses(checks),
  });
  puzzlesDone = doneToday(cardList, today, isPuzzle);

  const ctx = {
    board, today, claim, say, engine: makeEngine(),
    header: (t) => { $('count').textContent = t; },
    nextButton: () => { $('next').hidden = false; },
    save: (r) => saveResult({ ...r, cardMs: 1e9 }),    // drills never skip a repeat step for speed
    modeDone,
  };
  modes = { puzzles, openings: makeOpenings(ctx, openings), win: makeEngineDrill(ctx, 'win', wins), endgames: makeEngineDrill(ctx, 'endgame', endgames) };
  modes.openings.load(cardList, { back: comeBack(checks, cardList) });
  modes.win.load(cardList, { fresh: winFresh(checks) });
  modes.endgames.load(cardList);
  for (const b of document.querySelectorAll('#modes .chip')) b.onclick = () => select(b.dataset.mode);
  $('modes').classList.remove('off');

  lastTick = Date.now();
  setInterval(tick, 1000);
  setInterval(saveUsed, 30000);
  select(pickMode(used, today, counts()));
}

function start() {
  load().catch((err) => {
    $('count').textContent = 'Chess coach';
    say(`Could not load today's puzzles (${err.message || err}). Check the connection and reload.`, 'bad');
  });
}

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js', { type: 'module' }).catch(() => {});
localStorage.removeItem('chess_key');   // the device key was removed on 12 Dec 2026: the page is open
say('Loading…');
start();

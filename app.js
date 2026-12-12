// The page: today's queue on the lichess board, one-line explanations, repeats, puzzle rating, saving.
import { Chessground } from '@lichess-org/chessground';
import { chessgroundDests } from 'chessops/compat';
import { parseUci } from 'chessops/util';
import { makeFen } from 'chessops/fen';
import { createClient } from '@supabase/supabase-js';
import { position, judge, normaliseUci, attackedBy, tapActive, puzzleTimer } from './play.js';
import { build, limitMinutes } from './session.js';
import { next as nextCard } from './srs.js';
import { update as glicko, DEFAULT } from './glicko.js';
import { makeStore, fetchAll, keyAccepted, sessionStart, profileToSave } from './store.js';
import { renderProgress } from './progress.js';
import { SUPABASE_URL, SUPABASE_KEY, BANK_RD } from './config.js';

const $ = (id) => document.getElementById(id);
const today = new Date().toLocaleDateString('en-CA');           // YYYY-MM-DD, local day
const THEMES = ['mateIn1', 'mateIn2', 'fork', 'pin', 'skewer', 'discoveredAttack', 'hangingPiece', 'trappedPiece',
  'backRankMate', 'deflection', 'attraction', 'capturingDefender', 'exposedKing', 'defensiveMove', 'advantage'];

let client, store, queue = [], i = 0, step = 0, fen = '', started = 0, timer = puzzleTimer(0), missed = false, profileSource = 'default';
let cards = new Map(), profile = { ...DEFAULT, started: today }, done = { ok: 0, bad: 0 }, recent = [];
const cg = Chessground($('board'), { animation: { duration: 200 }, highlight: { lastMove: true, check: true } });

const sideColor = (p) => (p.side === 'w' ? 'white' : 'black');
const sq = (n) => (n.charCodeAt(0) - 97) + 8 * (Number(n[1]) - 1);
const cache = { get: (k, d) => JSON.parse(localStorage.getItem(k) || 'null') ?? d, set: (k, v) => localStorage.setItem(k, JSON.stringify(v)) };

function setBoard(p, lastMove) {
  const pos = position(fen);
  cg.set({
    fen, orientation: sideColor(p), turnColor: pos.turn, lastMove, check: pos.isCheck() ? pos.turn : false,
    movable: { free: false, color: sideColor(p), dests: chessgroundDests(pos), events: { after: onMove } },
    drawable: { autoShapes: [] },
  });
}

function show() {
  const p = queue[i];
  step = 0; fen = p.fen; timer = puzzleTimer(Date.now()); missed = false;
  $('count').textContent = `${i + 1} of ${queue.length}`;
  $('line').textContent = ' '; $('line').className = 'line';
  $('next').hidden = true;
  setBoard(p, p.last_move ? [p.last_move.slice(0, 2), p.last_move.slice(2, 4)] : undefined);
  if (p.source !== 'bank' && p.last_move && tapActive(profile.started || today, today, recent, p.tags || [])) startTap(p);
}

// threat check: before moving, he taps what their last move attacked; shown, not scored
function startTap(p) {
  const tapped = new Set();
  const circles = (set, brush) => [...set].map(k => ({ orig: k, brush }));
  cg.set({ movable: { color: undefined }, events: { select: (k) => {
    tapped.has(k) ? tapped.delete(k) : tapped.add(k);
    cg.setAutoShapes(circles(tapped, 'blue'));
  } } });
  $('line').textContent = 'After their move: which of your pieces are under attack? Tap them, then Done.';
  $('tapdone').hidden = false;
  $('tapdone').onclick = () => {
    const answer = attackedBy(p.fen, p.last_move, p.side);
    const pos = position(p.fen);
    const names = answer.map(k => `${pos.board.get(sq(k)).role} on ${k}`).join(' and ');
    const right = answer.length === tapped.size && answer.every(k => tapped.has(k));
    $('line').textContent = (right ? '✓ ' : '') + (answer.length ? `Under attack: your ${names}. Now find your move.` : 'Nothing of yours is under attack. Now find your move.');
    $('line').className = 'line ' + (right ? 'ok' : '');
    $('tapdone').hidden = true;
    cg.set({ events: { select: undefined }, movable: { color: sideColor(p), dests: chessgroundDests(position(fen)) } });
    cg.setAutoShapes(circles(new Set(answer), 'red'));
    timer.restart(Date.now());
  };
}

function play(uci) {
  const pos = position(fen);
  pos.play(parseUci(uci));
  fen = makeFen(pos.toSetup());
}

async function record(p, uci, ok) {
  const ms = timer.elapsed(Date.now());
  const source = p.source || 'own';
  ok ? done.ok++ : done.bad++;
  await store.save('chess_attempts', { puzzle_id: p.id, source, uci, ok, ms, step, tags: p.tags || [], at: new Date().toISOString() });
  const c = { puzzle_id: p.id, ...nextCard(cards.get(p.id) || null, ok, ms, today), last_at: new Date().toISOString() };
  cards.set(p.id, c);
  await store.save('chess_cards', c);
  if (source === 'bank' && !cache.get(`seen-${p.id}-${today}`, false)) {   // rating moves on lichess puzzles only, once a day each
    cache.set(`seen-${p.id}-${today}`, true);
    profile = { ...profile, ...glicko(profile, [{ rating: p.rating, rd: BANK_RD, score: ok ? 1 : 0 }]) };
    const row = profileToSave(profile, profileSource);
    if (row) await store.save('chess_profile', row);
  }
  cache.set('chess_cards_cache', [...cards.values()]);
  cache.set('chess_profile_cache', profile);
}

function onMove(orig, dest) {
  const p = queue[i];
  const role = position(fen).board.get(sq(orig))?.role;
  const lastRank = (p.side === 'w' && dest[1] === '8') || (p.side === 'b' && dest[1] === '1');
  const uci = normaliseUci(orig, dest, role, role === 'pawn' && lastRank ? 'queen' : undefined);
  const r = judge(p, uci, step);
  cg.setAutoShapes([]);
  $('line').textContent = (r.ok ? '' : '✗ ') + r.phrase;
  $('line').className = 'line ' + (r.ok ? 'ok' : 'bad');
  cg.set({ movable: { color: undefined } });
  if (r.ok && r.reply) {
    play(uci);
    setTimeout(() => { play(r.reply); step += 2; setBoard(p, [r.reply.slice(0, 2), r.reply.slice(2, 4)]); }, 450);
    return;
  }
  if (!r.ok) {
    missed = true;
    const want = p.source === 'bank' ? p.solution[step] : p.best;
    cg.setAutoShapes([{ orig: want.slice(0, 2), dest: want.slice(2, 4), brush: 'green' }]);
  }
  record(p, uci, r.ok && !missed);
  $('next').hidden = false;
}

function tick() {
  const s = Math.floor((Date.now() - started) / 1000);
  $('clock').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function finish(text = 'Done for today ✓') {
  $('today').hidden = false; $('progress').hidden = true; $('toggle').textContent = 'Progress';
  $('today').innerHTML =
    `<p class="done">${text}<br><small>${done.ok} right · ${done.bad} to repeat · puzzle rating ${Math.round(profile.rating)}</small></p>`;
}

$('next').onclick = () => {
  i += 1;
  if (i >= queue.length || Date.now() - started >= limitMinutes(today) * 60000) return finish();
  show();
};

async function fetchJson(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url} ${r.status}`);
  return r.json();
}

async function load(key) {
  client = createClient(SUPABASE_URL, SUPABASE_KEY, {
    global: { headers: { 'x-chess-key': key } }, auth: { persistSession: false },
  });
  const insert = (t, row) => (t === 'chess_attempts' ? client.from(t).insert(row) : client.from(t).upsert(row));
  store = makeStore({ insert, storage: localStorage });
  store.flush();                                   // in the background: a hanging connection must not block the board

  const since = new Date(Date.now() - 14 * 864e5).toISOString();
  const [c, pr, at] = await Promise.all([
    fetchAll((a, b) => client.from('chess_cards').select('*').order('puzzle_id').range(a, b))
      .then(data => ({ data, error: null }), error => ({ data: null, error })),
    client.from('chess_profile').select('*').eq('id', 1),
    client.from('chess_attempts').select('ok,tags,at').gte('at', since),
  ]).catch(() => [{ error: 1 }, { error: 1 }, { error: 1 }]);
  if (keyAccepted(pr) === false) return askKey('Key not accepted. Check it and type it again.');
  const cardRows = c.error ? cache.get('chess_cards_cache', []) : c.data;
  cards = new Map(cardRows.map(r => [r.puzzle_id, r]));
  if (!pr.error && pr.data?.length) { profile = pr.data[0]; profileSource = 'server'; }
  else if (cache.get('chess_profile_cache', null)) { profile = cache.get('chess_profile_cache', profile); profileSource = 'cache'; }
  const attempts = at.error ? [] : at.data;
  recent = attempts;

  const progressData = await fetchJson('data/progress.json').catch(() => ({}));
  $('toggle').onclick = (e) => {
    e.preventDefault();
    const showing = !$('progress').hidden;
    if (!showing) renderProgress($('progress'), progressData, profile, recent, today);
    $('progress').hidden = showing; $('today').hidden = !showing;
    $('toggle').textContent = showing ? 'Progress' : 'Today';
  };
  const own = await fetchJson('data/puzzles.json');
  const bank = Object.fromEntries(await Promise.all(THEMES.map(async t => [t, await fetchJson(`data/bank/${t}.json`)])));
  queue = build(today, own, bank, [...cards.values()], profile, attempts);
  if (!queue.length) return finish('Nothing due today ✓');
  started = sessionStart(localStorage, today, Date.now());
  if (Date.now() - started >= limitMinutes(today) * 60000) return finish();   // time already used today (reload)
  setInterval(tick, 1000);
  show();
}

function askKey(message) {
  localStorage.removeItem('chess_key');
  $('keyform').hidden = false;
  $('today').hidden = false;
  $('board').hidden = true;
  $('count').textContent = 'Chess coach';
  if (message) $('keyform').querySelector('p').textContent = message;
  $('keyform').onsubmit = (e) => {
    e.preventDefault();
    const k = $('key').value.trim();
    if (!k) return;
    localStorage.setItem('chess_key', k);
    $('keyform').hidden = true; $('board').hidden = false;
    start(k);
  };
}

function start(key) {
  load(key).catch((err) => {
    $('count').textContent = 'Chess coach';
    $('line').className = 'line bad';
    $('line').textContent = `Could not load today's puzzles (${err.message || err}). Check the connection and reload.`;
  });
}

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js', { type: 'module' }).catch(() => {});
const saved = localStorage.getItem('chess_key');
if (saved) start(saved);
else askKey();

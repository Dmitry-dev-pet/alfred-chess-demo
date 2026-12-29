// A game against Yup, who moves his pieces with his own hand. Esca keeps the rules; what Yup plays comes from ../yup/yup.mjs.
import {loadEsca, options, canonicalReply, initial, restore, advance, active, result, winner} from '../yup/chess.mjs';
import {recall, pickRemembered, legalTrap, openEngine, say, has, farewell, plural, LINES} from '../yup/yup.mjs';
import {openScene} from './scene.mjs';
import {Planner, square, YB, TOP} from './plan.mjs';
import {soft} from './body.mjs';
import {Life} from './life.mjs';

const byId = id => document.getElementById(id), KEY = 'alfred-chess-yup3d.v1', query = new URLSearchParams(location.search);
const place = s => square('abcdefgh'.indexOf(s[0]), Number(s[1]) - 1), index = s => (Number(s[1]) - 1) * 8 + 'abcdefgh'.indexOf(s[0]);
const pause = ms => new Promise(resolve => setTimeout(resolve, ms)), now = () => performance.now() / 1000;
// Beaten pieces stand beside the board: the player's at Yup's right hand, Yup's by the player.
const hisTray = i => [-.268 - .043 * Math.floor(i / 6), YB + .115 - .042 * (i % 6)], yourTray = i => [.250 + .043 * Math.floor(i / 6), YB + .045 - .042 * (i % 6)];
let scene, life, worker, analyze, game, pieces = [], slides = [], selected = null, thinking = false, moving = false, owns = false, fault = false, turnId = 0, asked = null, live = null, fur = Number(localStorage.getItem('yup3d-fur') ?? 24), clock = null;

// ---------- pieces on the table
function setUp(fen) {
  pieces = []; let id = 0; const count = {}; fen.split(' ')[0].split('/').forEach((row, r) => { let f = 0; for (const c of row) { if (/\d/.test(c)) { f += Number(c); continue; } const s = 'abcdefgh'[f++] + (8 - r), [x, y] = place(s), white = c < 'a'; count[c] = (count[c] || 0) + 1; pieces.push({id: 'p' + id++, kind: c.toLowerCase(), white, x, y, z: 0, yaw: white ? Math.PI : 0, at: s}); } });
  const full = {p: 8, r: 2, n: 2, b: 2, q: 1, k: 1}; for (const white of [true, false]) { let extra = 0, i = 0; for (const k of 'rnbq') extra += Math.max(0, (count[white ? k.toUpperCase() : k] || 0) - full[k]); for (const k of 'qrbnp') for (let n = full[k] - (count[white ? k.toUpperCase() : k] || 0) - (k === 'p' ? extra : 0); n > 0; n--) { const [x, y] = white ? hisTray(i++) : yourTray(i++); pieces.push({id: 'p' + id++, kind: k, white, x, y, z: 0, yaw: white ? Math.PI : 0, at: null}); } }
  slides = [];
}
const pieceAt = s => pieces.find(p => p.at === s), beaten = white => pieces.filter(p => p.white === white && !p.at).length;
// What a move does to the pieces: [who, where to (a square, or null: beside the board)]
function steps(wire) {
  const from = wire.slice(0, 2), to = wire.slice(2, 4), me = pieceAt(from), out = [], hit = pieceAt(to) || (me.kind === 'p' && from[0] !== to[0] ? pieceAt(to[0] + from[1]) : null); if (hit) out.push([hit, null]); out.push([me, to]);
  if (me.kind === 'k' && Math.abs(from.charCodeAt(0) - to.charCodeAt(0)) === 2) out.push([pieceAt((to[0] === 'g' ? 'h' : 'a') + from[1]), (to[0] === 'g' ? 'f' : 'd') + from[1]]); return out;
}
const letter = p => p.kind === 'n' && p.white ? 'N' : p.kind;
function slide(p, to, delay = 0, high = 0) { slides.push({p, from: [p.x, p.y], to, since: now() + delay, take: .30 + 1.1 * Math.hypot(to[0] - p.x, to[1] - p.y), high}); }
function playerMoves(wire) {
  const s = steps(wire), last = s.at(-1); for (const [p, to] of s) { const xy = to ? place(to) : yourTray(beaten(false)); slide(p, xy, to ? 0 : .12, !to || p.kind === 'n' ? .07 : s.length > 1 && p.kind === 'r' && wire[0] === 'e' && p !== s[0][0] ? .11 : .012); p.at = to; if (to) life.watch([...xy, TOP + .04], 1.4, now()); } if (wire.length === 5) last[0].kind = wire[4];
}
let planWait = new Map(), planId = 0;
const planned = (carries, opts) => new Promise((resolve, reject) => { const id = ++planId; planWait.set(id, {resolve, reject}); worker.postMessage({id, pieces: pieces.map(p => ({id: p.id, kind: letter(p), x: p.x, y: p.y})), carries, options: opts}); });
const until = async test => { while (!test()) await pause(40); };
// He moves it himself. Settles when the last piece stands; the hand goes home on its own.
async function yupMoves(wire, stillMine) {
  await until(() => !life.moving && !slides.length || !stillMine()); if (!stillMine()) return; const s = steps(wire), n = beaten(true), goal = s.map(([p, to]) => [p, to, to ? place(to) : hisTray(n)]); let plan = null;
  try { plan = await planned(goal.map(([p, , xy]) => ({id: p.id, to: xy}))); } catch (error) { console.warn(error); } if (!stillMine()) return;
  if (plan) { life.start(plan, now()); const by = new Map(pieces.map(p => [p.id, p])); for (const t of plan.tracks) { const p = by.get(t.id); slides.push({p, track: t, yaw: p.yaw, since: life.since}); } await until(() => now() > life.since + plan.jobs.at(-1).off || document.hidden || !stillMine()); }
  else { goal.forEach(([p, , xy], i) => slide(p, xy, i * .35, .08)); await pause(700 + 350 * goal.length); }
  if (!stillMine()) return; for (const [p, to] of goal) p.at = to; if (wire.length === 5) s.at(-1)[0].kind = wire[4];
}
async function yupReaches(s) { const p = pieceAt(s); await until(() => !life.moving && !slides.length); try { const plan = await planned([], {feint: p.id}); life.start(plan, now()); await pause(1000 * plan.jobs[0].off); } catch (error) { console.warn(error); } }

// ---------- the turn
const playable = () => !!game && owns && !thinking && !moving && !asked && active(game) && game.position.fen.split(' ')[1] === 'w';
function commit(action) { const next = advance(analyze, game, action); localStorage.setItem(KEY, JSON.stringify(next.state)); game = next; }
function you(uci) {
  if (!playable()) return; const before = game; try { commit({type: 'move', actor: 'human', uci}); } catch (error) { live = error.message; return show(); } selected = null; live = null; fault = false; playerMoves(options(before.position).find(m => m.uci === uci).wire); show(); reply();
}
function spoken() { const y = game.state.yup, last = y.said.at(-1); return last && last.ply >= game.state.moves.length - 1 ? last.text : ''; }
async function reply() {
  if (!owns || thinking || !active(game) || game.position.fen.split(' ')[1] !== 'b') return; const mine = ++turnId, ok = () => mine === turnId && owns; thinking = true; fault = false; let engine = null; show();
  const turn = game, {moves, skill} = turn.state, wire = turn.wire, ply = moves.length, yup = structuredClone(turn.state.yup), began = performance.now(), speak = (key, text) => { say(yup, key, ply, text); live = yup.said.at(-1).text; show(); }, mind = async () => engine ??= await openEngine(() => new Worker('../engine/stockfish-19-lite-single.js'));
  try {
    let known = null, uci = null;
    if (yup.alone === null) {
      try { known = await recall(moves); } catch { yup.silent = true; yup.alone = ply; } if (!ok()) return;
      if (known) { yup.seen[ply - 1] = known.count; if (!known.count) yup.alone = ply; }
      if (yup.silent) speak('silent'); else if (known.count > 0 && known.count <= 4) speak('few', LINES.few(known.count)); else if (known.count >= 100 && known.count < 1000) speak('crowd');
    }
    // The queen that must not be taken: he reaches for her and stops.
    const trap = yup.trap === null ? legalTrap(analyze, moves) : null; if (trap) { await yupReaches('d1'); if (!ok()) return; yup.trap = ply; speak('trap'); await pause(4200); if (!ok()) return; }
    const legal = options(turn.position).filter(m => m.uci !== trap?.avoid);
    if (known?.count) { uci = pickRemembered(known, legal); if (uci) yup.seen[ply] = known.moves.find(m => legal.some(l => l.uci === uci && (l.uci === m.uci || l.wire === m.uci))).count; else yup.alone = ply; }
    if (!uci) {
      const m = await mind(); if (!ok()) return; const {best, value} = await m.search(wire); if (!ok()) return;
      if (!yup.silent && !has(yup, 'alone') && (yup.trap === null || ply >= yup.trap + 6)) { yup.aloneValue = value; speak('alone'); life.watch(life.eye, 2.6, now()); await pause(2600); }
      else if ((yup.silent || has(yup, 'alone')) && yup.own !== null && yup.own < 6 && value - yup.own >= 1.5 && !has(yup, 'mistake')) { speak('mistake'); life.watch(life.eye, 2.6, now()); await pause(2600); }
      if (!ok()) return; yup.own = value; yup.bad = value >= 6.5 ? yup.bad + 1 : 0; if (yup.bad >= 2) { commit({type: 'yield', yup}); return; }
      if (trap) { uci = canonicalReply(turn.position, (await m.search(wire, {only: legal.map(q => q.wire)})).best); speak('thanks'); } else uci = canonicalReply(turn.position, skill === 20 ? best : (await m.search(wire, {skill, movetime: 120})).best); if (!ok()) return;
    } else if (trap) speak('thanks');
    await pause(Math.max(0, (yup.alone === null ? 700 : 1300) - (performance.now() - began))); if (!ok()) return;
    if (yup.seen[ply] > 0 && yup.seen[ply] <= 3 && !has(yup, 'few')) say(yup, 'few', ply + 1, LINES.few(yup.seen[ply]));
    const w = options(turn.position).find(m => m.uci === uci).wire; commit({type: 'move', actor: 'yup', uci, yup}); live = null; moving = true; show(); await yupMoves(w, ok);
  } catch (error) { if (ok()) { fault = true; live = null; console.error(error); } }
  finally { engine?.close(); if (mine === turnId) { thinking = moving = false; live = null; if (!active(game)) life.watch(life.eye, 6, now()); show(); } }
}
function reset() { turnId++; thinking = moving = false; closeSheets(); commit({type: 'reset'}); life.drop(now()); selected = null; live = null; fault = false; setUp(game.position.fen); show(); }
function closeSheets() { asked = null; byId('promotion').hidden = byId('ask').hidden = true; }

// ---------- what is on the screen
function show() {
  const status = byId('status'), words = byId('words'); if (!game) return; const over = !active(game), y = game.state.yup, seen = y.seen.filter(Number.isFinite).at(-1), memory = y.silent || y.alone !== null || !seen ? '' : ` · Юп помнит ${seen.toLocaleString('ru-RU')} ${plural(seen, 'партию', 'партии', 'партий')} с такой позицией`;
  status.textContent = !owns ? 'Партия открыта в другой вкладке' : fault ? 'Юп не ответил' : over ? result(game) : thinking && !moving ? (y.alone === null ? 'Юп вспоминает…' : 'Юп думает…') : moving ? 'Ход Юпа' : game.position.fen.split(' ')[1] === 'w' ? (check() ? 'Шах! ' : '') + (game.state.moves.length ? 'Ваш ход' + memory : 'Коснитесь своей фигуры, потом клетки') : 'Ход Юпа';
  const text = live ?? (over ? farewell(y, game.state.moves.length, winner(game)) : spoken()) ?? ''; if (words.textContent !== text) words.textContent = text;
  byId('retry').hidden = !(fault && owns); byId('new-game').disabled = !owns; byId('skill').value = game.state.skill; byId('skill').disabled = !playable(); document.body.dataset.state = !owns ? 'watch' : over ? 'over' : thinking || moving ? 'yup' : fault ? 'fault' : 'you';
  if (life) { life.mood.smile = over ? (winner(game) === 'b' ? .75 : .35) : text ? .3 : .12; life.mood.brows = thinking && !moving ? .35 : text ? .3 : 0; }
}
const check = () => !!game.position.checkers?.length || game.position.in_check === true;
const marks = new Float32Array(64);
function mark() { marks.fill(0); if (!game) return; const last = game.wire.at(-1); if (last && !moving) { marks[index(last.slice(0, 2))] = 3; marks[index(last.slice(2, 4))] = 3; } if (selected && playable()) { marks[index(selected)] = 1; for (const m of options(game.position)) if (m.uci.startsWith(selected)) marks[index(m.target)] = pieceAt(m.target) ? 2.4 : 2; } }
// What is seen under the finger comes first, then the square, then what the finger only passed near. A piece that cannot move does not catch the touch.
function tap(x, y) {
  byId('more').open = false; if (!playable()) return; const cell = scene.info.cell, hit = scene.touch(x, y, pieces.filter(p => p.at), life.P.d.outline), f = Math.floor(hit.x / cell + 4), r = Math.floor((hit.y - YB) / cell + 4), at = id => pieces.find(p => p.id === id).at, all = options(game.position);
  const list = [...new Set([...hit.met.map(at), ...(f >= 0 && f < 8 && r >= 0 && r < 8 ? ['abcdefgh'[f] + (r + 1)] : []), ...hit.near.map(at)])];
  if (selected) for (const to of list) { const m = all.filter(q => q.uci.startsWith(selected) && q.target === to); if (m.length === 1) return you(m[0].uci); if (m.length > 1) { asked = m; byId('promotion').hidden = false; return; } if (pieceAt(to)?.white && to !== selected && all.some(q => q.uci.startsWith(to))) break; }
  const mine = list.find(s => all.some(q => q.uci.startsWith(s))); selected = mine && mine !== selected ? mine : null;
}
function frame(ms) {
  const t = ms / 1000, dt = clock === null ? 1 / 60 : Math.min(.1, Math.max(.001, t - clock)); clock = t;
  slides = slides.filter(s => {
    if (s.track) { const k = Math.max(0, (t - s.since) * 60), n = s.track.p.length / 4 - 1, i = Math.min(n - 1, Math.floor(k)), u = Math.min(1, k - i), v = c => s.track.p[i * 4 + c] * (1 - u) + s.track.p[(i + 1) * 4 + c] * u; if (k >= n || k / 60 > s.track.come + .1) { const q = c => s.track.p[n * 4 + c]; Object.assign(s.p, {x: q(0), y: q(1), z: 0, yaw: s.p.kind === 'n' ? s.yaw + q(3) : s.yaw}); return false; } Object.assign(s.p, {x: v(0), y: v(1), z: v(2), yaw: s.yaw + v(3)}); return true; }
    const u = Math.max(0, Math.min(1, (t - s.since) / s.take)), w = soft(u); Object.assign(s.p, {x: s.from[0] + (s.to[0] - s.from[0]) * w, y: s.from[1] + (s.to[1] - s.from[1]) * w, z: s.high * 4 * w * (1 - w)}); return u < 1; });
  const face = life.tick(t, dt, scene.Q, scene.T); mark(); scene.draw({Q: scene.Q, T: scene.T, face, pieces, marks, fur});
}
function run() {
  let count = 0, since = 0; const loop = ms => { requestAnimationFrame(loop); frame(ms); count++; if (ms - since > 1000) { byId('fps').textContent = Math.round(count * 1000 / (ms - since)); count = 0; since = ms; } }; requestAnimationFrame(loop);
}
const setFur = n => { fur = n; localStorage.setItem('yup3d-fur', String(n)); document.querySelectorAll('[data-fur]').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.fur) === n))); };
function open() { const raw = localStorage.getItem(KEY); let g; try { g = restore(analyze, raw === null ? initial() : JSON.parse(raw)); } catch { g = restore(analyze, initial()); } game = g; setUp(game.position.fen); }
async function start() {
  const text = async r => { if (!r.ok) throw Error('Не загрузился файл ' + r.url); return r; };
  const [data, wasm] = await Promise.all([fetch('hands.json').then(text).then(r => r.json()), fetch('../engine/esca.wasm.gz').then(text).then(r => new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()), openScene(byId('view')).then(s => { scene = s; })]); analyze = await loadEsca(wasm);
  scene.Q = new Float32Array(scene.info.names.length * 4); scene.T = new Float32Array(scene.info.names.length * 3); const P = new Planner(data, scene.info.names); life = new Life(P, scene.info.eye);
  worker = new Worker('worker.mjs', {type: 'module'}); worker.onmessage = ({data: d}) => { const w = planWait.get(d.id); if (!w) return; planWait.delete(d.id); d.plan ? w.resolve(d.plan) : w.reject(Error(d.error)); }; worker.onerror = () => { for (const w of planWait.values()) w.reject(Error('worker')); planWait.clear(); }; worker.postMessage({data});
  open(); show(); setFur(fur); planned([{id: 'p0', to: [0, YB]}]).catch(() => {});       // the first plan is slow: do it now, for nothing
  byId('view').addEventListener('click', e => tap(e.clientX, e.clientY)); byId('view').addEventListener('webglcontextlost', e => { e.preventDefault(); byId('status').textContent = 'Телефону не хватило сил на 3D. Обновите страницу.'; });
  byId('new-game').onclick = () => { if (!game.state.moves.length || !active(game)) return reset(); closeSheets(); asked = 'new'; byId('ask').hidden = false; }; byId('ask-yes').onclick = reset; byId('ask-no').onclick = closeSheets; byId('retry').onclick = () => reply();
  byId('promotion').querySelectorAll('button').forEach(b => { b.onclick = () => { const m = asked?.find?.(q => q.uci.endsWith(b.dataset.piece)); closeSheets(); if (m) you(m.uci); }; }); document.querySelectorAll('[data-fur]').forEach(b => { b.onclick = () => setFur(Number(b.dataset.fur)); }); byId('skill').onchange = e => { if (playable()) commit({type: 'skill', skill: e.target.valueAsNumber}); };
  if (query.has('test')) window.yup3d = {get game() { return game; }, get pieces() { return pieces; }, get life() { return life; }, get slides() { return slides; }, scene, frame, planned, tap, you, setUp, yupMoves, playerMoves, options, analyze};
  // Only one tab leads the game.
  const lead = () => navigator.locks.request(KEY, async () => { open(); owns = true; show(); document.body.dataset.ready = 'yes'; reply(); await new Promise(() => {}); }); lead(); show(); if (!query.has('still')) run();
}
start().catch(error => { console.error(error); byId('status').textContent = /3D/.test(error.message) ? error.message : 'Не получилось начать. Обновите страницу.'; });

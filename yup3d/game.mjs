// A game against Yup, who moves his pieces with his own hand. Esca keeps the rules; what Yup plays comes from ../yup/yup.mjs.
import {loadEsca, options, canonicalReply, initial, restore, advance, active, result, winner} from '../yup/chess.mjs';
import {recall, pickRemembered, legalTrap, say, has, plural, LINES} from '../yup/yup.mjs';
import {Mind} from './mind.mjs';
import {judge, remark, own, hint, summary, missedNote, STOP, chance, checked, read} from './coach.mjs';
import {study as takeApart} from './study.mjs';
import {openScene} from './scene.mjs';
import {openFlat} from './flat.mjs';
import {Planner, square, YB, TOP} from './plan.mjs';
import {soft} from './body.mjs';
import {Life} from './life.mjs';

const byId = id => document.getElementById(id), KEY = 'alfred-chess-yup3d.v1', query = new URLSearchParams(location.search);
const place = s => square('abcdefgh'.indexOf(s[0]), Number(s[1]) - 1), index = s => (Number(s[1]) - 1) * 8 + 'abcdefgh'.indexOf(s[0]);
const pause = ms => new Promise(resolve => setTimeout(resolve, ms)), now = () => performance.now() / 1000;
// Beaten pieces stand beside the board: the player's at Yup's right hand, Yup's by the player.
const hisTray = i => [-.268 - .043 * Math.floor(i / 6), YB + .115 - .042 * (i % 6)], yourTray = i => [.250 + .043 * Math.floor(i / 6), YB + .045 - .042 * (i % 6)];
let scene, life, worker, analyze, game, pieces = [], slides = [], selected = null, thinking = false, moving = false, owns = false, fault = false, turnId = 0, asked = null, live = null, flat = null, view = localStorage.getItem('yup3d-view') === 'board' ? 'board' : 'yup', aid = null, fur = Number(localStorage.getItem('yup3d-fur') ?? 24), clock = null;

// ---------- pieces on the table
function setUp(fen) {
  pieces = []; let id = 0; const count = {}; fen.split(' ')[0].split('/').forEach((row, r) => { let f = 0; for (const c of row) { if (/\d/.test(c)) { f += Number(c); continue; } const s = 'abcdefgh'[f++] + (8 - r), [x, y] = place(s), white = c < 'a'; count[c] = (count[c] || 0) + 1; pieces.push({id: 'p' + id++, kind: c.toLowerCase(), white, x, y, z: 0, yaw: white ? Math.PI : 0, at: s}); } });
  const full = {p: 8, r: 2, n: 2, b: 2, q: 1, k: 1}; for (const white of [true, false]) { let extra = 0, i = 0; for (const k of 'rnbq') extra += Math.max(0, (count[white ? k.toUpperCase() : k] || 0) - full[k]); for (const k of 'qrbnp') for (let n = full[k] - (count[white ? k.toUpperCase() : k] || 0) - (k === 'p' ? extra : 0); n > 0; n--) { const [x, y] = white ? hisTray(i++) : yourTray(i++); pieces.push({id: 'p' + id++, kind: k, white, x, y, z: 0, yaw: white ? Math.PI : 0, at: null}); } }
  slides = []; aid = null;
}
const pieceAt = s => pieces.find(p => p.at === s), beaten = white => pieces.filter(p => p.white === white && !p.at).length;
// What a move does to the pieces: [who, where to (a square, or null: beside the board)]
function steps(wire) {
  const from = wire.slice(0, 2), to = wire.slice(2, 4), me = pieceAt(from), out = [], hit = pieceAt(to) || (me.kind === 'p' && from[0] !== to[0] ? pieceAt(to[0] + from[1]) : null); if (hit) out.push([hit, null]); out.push([me, to]);
  if (me.kind === 'k' && Math.abs(from.charCodeAt(0) - to.charCodeAt(0)) === 2) out.push([pieceAt((to[0] === 'g' ? 'h' : 'a') + from[1]), (to[0] === 'g' ? 'f' : 'd') + from[1]]); return out;
}
const letter = p => p.kind === 'n' && p.white ? 'N' : p.kind;
function slide(p, to, delay = 0, high = 0, turn = null) { slides.push({p, turn: turn === null ? null : [p.yaw, turn], from: [p.x, p.y, p.z], to, since: now() + delay, take: .30 + 1.1 * Math.hypot(to[0] - p.x, to[1] - p.y), high}); }
function playerMoves(wire) {
  const s = steps(wire), last = s.at(-1); for (const [p, to] of s) { const xy = to ? place(to) : yourTray(beaten(false)); slide(p, xy, to ? 0 : .12, !to || p.kind === 'n' ? .07 : s.length > 1 && p.kind === 'r' && wire[0] === 'e' && p !== s[0][0] ? .11 : .012); p.at = to; if (to) life.watch([...xy, TOP + .04], 1.4, now()); } if (wire.length === 5) last[0].kind = wire[4];
}
let planWait = new Map(), planId = 0;
const planned = (carries, opts) => new Promise((resolve, reject) => { const id = ++planId; planWait.set(id, {resolve, reject}); worker.postMessage({id, pieces: pieces.map(p => ({id: p.id, kind: letter(p), x: p.x, y: p.y})), carries, options: opts}); });
// The hand has let go of the last piece and is only on its way home: it may be sent straight to the next one.
const handFree = () => !life.moving || !life.plan.jobs.at(-1).feint && now() > life.since + life.plan.jobs.at(-1).off + .15;
const settled = (still = () => true) => until(() => !aid && !life.moving && !slides.length || !still());
const until = async test => { while (!test()) await pause(40); };
// He moves it himself. Settles when the last piece stands; the hand goes home on its own.
async function yupMoves(wire, stillMine) {
  await until(() => !aid && !slides.length && handFree() || !stillMine()); if (!stillMine()) return; const s = steps(wire), n = beaten(true), goal = s.map(([p, to]) => [p, to, to ? place(to) : hisTray(n)]); let plan = null;
  try { plan = await planned(goal.map(([p, , xy]) => ({id: p.id, to: xy}))); } catch (error) { console.warn(error); } if (!stillMine()) return;
  for (const [p, to] of goal) p.leaving = !to;
  if (plan) { perform(plan); await until(() => now() > life.since + plan.jobs.at(-1).off || document.hidden || !stillMine()); }
  else { goal.forEach(([p, , xy], i) => slide(p, xy, i * .35, .08)); await pause(700 + 350 * goal.length); }
  if (!stillMine()) return; for (const [p, to] of goal) { p.at = to; p.leaving = false; } if (wire.length === 5) s.at(-1)[0].kind = wire[4];
}
function perform(plan) { const t = now(), late = life.moving; if (late) life.drop(t, Math.min(.7, plan.jobs[0].touch + .1)); life.start(plan, late ? t + .2 : t); const by = new Map(pieces.map(p => [p.id, p])); for (const t of plan.tracks) slides.push({p: by.get(t.id), track: t, since: life.since}); }
// The player has moved on the flat board: there the piece stands at once, and Yup carries the wooden one after it.
async function yupHelps(wire) {
  const s = steps(wire), goal = s.map(([p, to]) => [p, to ? place(to) : yourTray(beaten(false))]), mine = aid = {}, on = () => aid === mine; for (const [p, to] of s) { p.at = to; p.ahead = true; } if (wire.length === 5) s.at(-1)[0].kind = wire[4];
  try {
    await until(() => !slides.length && handFree() || !on()); if (!on()) return; let plan = null; try { plan = await planned(goal.map(([p, xy]) => ({id: p.id, to: xy}))); } catch (error) { console.warn(error); } if (!on()) return;
    if (plan) { perform(plan); await until(() => now() > life.since + plan.jobs.at(-1).off || document.hidden || !on()); } else { goal.forEach(([p, xy], i) => slide(p, xy, i * .35, .08)); await until(() => !slides.length || document.hidden || !on()); }
  } finally { for (const [p] of s) p.ahead = false; if (on()) aid = null; }
}
async function yupReaches(s, still = () => true) { const p = pieceAt(s); await settled(still); if (!still()) return; try { const plan = await planned([], {feint: p.id}); if (!still()) return; life.start(plan, now()); await pause(1000 * plan.jobs[0].off); } catch (error) { console.warn(error); } }

// ---------- the turn
const playable = () => !!game && owns && !thinking && !moving && !asked && !lecture && active(game) && game.position.fen.split(' ')[1] === 'w';
function commit(action) { const next = advance(analyze, game, action); localStorage.setItem(KEY, JSON.stringify(next.state)); game = next; }

// ---------- the trainer in him
const NOTES = KEY + '-coach', blank = () => ({notes: [], back: 0, said: {}, prior: 50, line: ''});
let mind = null, lesson = blank(), talk = {you: '', me: '', hint: ''}, stopped = null, kept = -1, retried = false, hinted = 0, undo = null; const looked = new Map();
const brain = () => mind && !mind.dead ? mind : mind = new Mind(() => new Worker('engine.js#../engine/stockfish-19-lite-single.wasm'));
const keepLesson = () => { lesson.line = game.state.moves.join(' '); try { localStorage.setItem(NOTES, JSON.stringify(lesson)); } catch { /* the lesson is not worth losing the game for */ } };
function openLesson() { lesson = blank(); try { const s = JSON.parse(localStorage.getItem(NOTES)), now_ = game.state.moves.join(' '); if (s && Array.isArray(s.notes) && s.notes.every(n => game.state.moves[n.ply] === n.uci && typeof n.fact === 'string' && typeof n.lesson === 'string' && Number.isFinite(n.drop)) && typeof s.said === 'object' && s.said && Number.isFinite(s.prior) && Number.isInteger(s.back) && (now_ === s.line || now_.startsWith(s.line + ' '))) lesson = s; } catch { /* a new one */ } }
// The engine's look at a position, kept so that nothing is counted twice.
function look(wire, lines = 1, movetime = 300) { const key = wire.join(' ') + '|' + lines + '|' + movetime; if (!looked.has(key)) { const p = brain().search(wire, {lines, movetime}); p.catch(() => looked.delete(key)); looked.set(key, p); if (looked.size > 12) looked.delete(looked.keys().next().value); } return looked.get(key); }
// While the player thinks, he thinks too: deeper and deeper, up to PONDER ms, and gives way as soon as anything else is asked.
const PONDER = 9000; let deep = {key: null, lines: [], depth: 0, spent: 0};
async function ahead(wire) {
  const key = wire.join(' '), r = await look(wire, 2, 450); if (deep.key !== key && game?.wire.join(' ') === key) { deep = {key, lines: r.lines, depth: r.depth, spent: 0}; ponder(wire); } return deep.key === key && deep.lines.length ? {best: deep.lines[0].pv[0], lines: deep.lines, depth: deep.depth} : r;
}
function ponder(wire) {
  const mine = deep, left = PONDER - mine.spent; if (mine.key !== wire.join(' ') || mine.busy || left < 400 || !active(game) || game.wire.length !== wire.length || document.hidden) return; mine.busy = true; const since = performance.now(), keep = (lines, depth) => { if (depth >= mine.depth && lines.length) { mine.lines = lines; mine.depth = depth; } };
  brain().search(wire, {lines: 3, movetime: left, easy: true, seen: keep}).then(r => { if (r) keep(r.lines, r.depth); }).catch(error => console.warn(error)).finally(() => { mine.busy = false; mine.spent += performance.now() - since; });
}
async function verdict(turn) {
  const {moves} = turn.state, wire = turn.wire, was = analyze(moves.slice(0, -1)), before = await ahead(wire.slice(0, -1)), of = async ms => judge(was.fen, turn.position.fen, wire.at(-1), before, await look(wire, 1, ms), lesson.prior, lesson.said.took ? wire.at(-2)?.slice(2, 4) : null, lesson.said.took || 'p'); let v = await of(300); if (v.stop) v = await of(1100);       // before he stops anybody he looks twice
  return {...v, fen0: was.fen, wire: wire.at(-1)};
}
// He puts his hand over the piece and asks.
async function halt(v) { stopped = {...STOP[v.why.kind](v.why), v}; life.watch(life.eye, 4, now()); show(); const mine = stopped, at = v.why.take ? v.why.at : null; if (at) await yupReaches(at, () => stopped === mine); }
function takeBack() {
  if (!stopped || !owns) return; const ply = game.state.moves.length - 1; turnId++; stopped = aid = null; retried = true; for (const p of pieces) p.ahead = false; game = restore(analyze, {...game.state, moves: game.state.moves.slice(0, -1), revision: game.state.revision + 1}); localStorage.setItem(KEY, JSON.stringify(game.state)); life.drop(now()); slides = [];
  if (undo?.ply === ply) for (const o of undo.list) { const p = o.p; if (p.at !== o.at || Math.hypot(p.x - o.x, p.y - o.y) > 1e-4) slide(p, [o.x, o.y], 0, p.at === null || o.kind === 'n' ? .07 : .012, o.yaw); p.kind = o.kind; p.at = o.at; } else setUp(game.position.fen); undo = null; talk = {you: 'Хорошо. Ищи другой ход.', me: '', hint: ''}; hinted = 0; ahead(game.wire).catch(() => {}); show();
}
function leave() { if (!stopped || !owns) return; const {v, fact, lesson: rule} = stopped; kept = game.state.moves.length; lesson.notes.push({ply: kept - 1, uci: game.state.moves[kept - 1], drop: v.drop, fact, lesson: rule}); keepLesson(); stopped = null; life.drop(now()); show(); reply(v); }
async function advise() {
  if (!playable()) return; const wire = game.wire, step = Math.min(2, hinted + 1); talk = {you: '', me: '', hint: 'Сейчас посмотрю…'}; show(); try { const r = await ahead(wire); if (wire !== game.wire || !playable()) return; hinted = step; talk.hint = hint(game.position.fen, r.lines[0], step === 2); talk.move = step === 2 ? r.lines[0].pv[0] : null; } catch { talk.hint = 'Не могу сосредоточиться. Спроси ещё раз.'; } show();
}
// After his move: did he err himself, does he threaten mate?
async function afterwards(before) {
  const wire = game.wire, fen = game.position.fen; try {
    const r = await ahead(wire); if (wire !== game.wire) return; const top = r.lines[0], c = chance(top), b = read(fen);
    if (before !== null && c - before >= 20 && c >= 55) { talk.me = top.mate > 0 ? 'Кажется, я ошибся, и сильно. Найдёшь, где?' : 'Кажется, я ошибся. Найдёшь, где?'; life.mood.brows = .6; }
    else if (!checked(b, true)) { const f = fen.split(' '); f[1] = 'b'; f[3] = '-'; const t = await brain().search([], {fen: f.join(' '), movetime: 150}); if (wire !== game.wire) return; const m = t.lines[0]?.mate; if (m > 0 && m <= 2) talk.me = 'Осторожно: я грожу матом.'; } show();
  } catch (error) { console.warn(error); }
}
// ---------- he takes the position to pieces: words, page by page, then the line itself, played by his own hand and put back
let lecture = null;
async function analyse() {
  if (!playable()) return; const wire = game.wire, fen = game.position.fen, ply = wire.length, mine = lecture = {phase: 'think', page: 0, mark: null}, on = () => lecture === mine; selected = null; live = null; life.watch([0, YB, TOP + .03], 4, now()); show();
  try {
    await ahead(wire); if (!on()) return; ponder(wire); const began = performance.now(), here = deep; await until(() => !on() || !here.busy || here.spent + performance.now() - began > 2600 && here.depth >= 14 || performance.now() - began > 4500); if (!on()) return;
    const lines = (here.lines.length ? here.lines : (await look(wire, 2, 450)).lines).map(l => ({...l, pv: legal(l.pv)})).filter(l => l.pv.length), pv = lines[0].pv; let idle = null;
    while (pv.length < 7 && lines[0].mate === null) { const end = analyze([...game.state.moves, ...uciOf(pv)]); if (end.outcome !== null) break; const r = await brain().search([...wire, ...pv], {movetime: 120}); if (!on()) return; const more = legal([...pv, ...r.lines[0].pv]).slice(pv.length); if (!more.length) break; pv.push(...more); }
    if (!checked(read(fen), true)) { const f = fen.split(' '); f[1] = 'b'; f[3] = '-'; try { idle = (await brain().search([], {fen: f.join(' '), movetime: 350})).lines[0] ?? null; } catch (error) { console.warn(error); } if (!on()) return; }
    Object.assign(mine, takeApart(fen, lines, idle, ply), {phase: 'talk', depth: here.depth}); life.watch(life.eye, 4, now());
  } catch (error) { console.warn(error); if (!on()) return; lecture = null; talk.hint = 'Не могу сосредоточиться. Спроси ещё раз.'; } show(); if (on()) { mark(); fit(); }
}
// The engine's line in the words of the rules, as far as every move is allowed.
function walk(pv) { const uci = [], wire = []; let p = game.position; for (const w of pv) { const m = options(p).find(o => o.wire === w); if (!m) break; uci.push(m.uci); wire.push(w); p = analyze([...game.state.moves, ...uci]); } return {uci, wire}; }
const legal = pv => walk(pv).wire, uciOf = pv => walk(pv).uci;
function forward() { const l = lecture; if (!l) return; if (l.phase === 'talk' && l.page < l.pages.length - 1) { l.page++; show(); } else if (l.phase === 'talk') demonstrate(l); else if (l.phase === 'end') { putBack(l); l.phase = 'talk'; demonstrate(l); } }
async function demonstrate(l) {
  l.phase = 'show'; l.at = -1; show(); const on = () => lecture === l && l.phase === 'show'; await settled(on); if (!on()) return; l.kept = pieces.map(p => ({p, kind: p.kind, at: p.at, x: p.x, y: p.y, yaw: p.yaw})); const carries = [], turn = [];       // turn[i]: the first carry of move i
  for (const w of l.line) { turn.push(carries.length); for (const [p, to] of steps(w)) { carries.push({p, to: to ? place(to) : p.white ? hisTray(beaten(true)) : yourTray(beaten(false))}); p.at = to; } } const tell = i => { l.at = i; l.mark = l.line[i]; if (l.line[i][4]) pieceAt(l.line[i].slice(2, 4)).kind = l.line[i][4]; show(); }; let plan = null;
  try { plan = await planned(carries.map(c => ({id: c.p.id, to: c.to}))); } catch (error) { console.warn(error); } if (!on()) return;
  if (plan) { perform(plan); const since = life.since; for (let i = 0; i < l.line.length; i++) { await until(() => now() > since + plan.jobs[turn[i]].touch - .25 || !on()); if (!on()) return; tell(i); } await until(() => now() > since + plan.jobs.at(-1).off + .5 || !on()); }
  else for (let i = 0; i < l.line.length; i++) { for (const c of carries.slice(turn[i], turn[i + 1])) slide(c.p, c.to, 0, .07); tell(i); await pause(1600); if (!on()) return; }
  if (!on()) return; l.phase = 'end'; life.watch(life.eye, 4, now()); show();
}
function putBack(l) { if (!l.kept) return; life.drop(now()); slides = []; for (const o of l.kept) { const p = o.p; p.at = o.at; p.kind = o.kind; if (Math.hypot(p.x - o.x, p.y - o.y) > 1e-4 || p.z || Math.abs(p.yaw - o.yaw) > 1e-3) slide(p, [o.x, o.y], 0, .05, o.yaw); } l.kept = l.mark = null; }
function enough() { const l = lecture; if (!l) return; putBack(l); lecture = null; show(); ponder(game.wire); }

function you(uci) {
  if (!playable()) return; const before = game; undo = {ply: game.state.moves.length, list: pieces.map(p => ({p, kind: p.kind, at: p.at, x: p.x, y: p.y, yaw: p.yaw}))}; try { commit({type: 'move', actor: 'human', uci}); } catch (error) { live = error.message; return show(); } selected = null; live = null; fault = false; hinted = 0; talk = {you: '', me: '', hint: ''}; const wire = options(before.position).find(m => m.uci === uci).wire; if (view === 'board') yupHelps(wire); else playerMoves(wire); show(); reply();
}
function spoken() { const y = game.state.yup, last = y.said.at(-1); return last && last.ply >= game.state.moves.length - 1 ? last.text : ''; }
async function reply(taken = null) {
  if (!owns || thinking || stopped || !active(game) || game.position.fen.split(' ')[1] !== 'b') return; const mine = ++turnId, ok = () => mine === turnId && owns; thinking = true; fault = false; show();
  const turn = game, {moves, skill} = turn.state, wire = turn.wire, ply = moves.length, yup = structuredClone(turn.state.yup), began = performance.now(), speak = (key, text) => { say(yup, key, ply, text); live = yup.said.at(-1).text; show(); };
  try {
    const recalling = yup.alone === null ? recall(moves) : null; recalling?.catch(() => {}); let known = null, uci = null, v = taken;
    if (!v) { try { v = await verdict(turn); } catch (error) { console.warn(error); } if (!ok()) return; if (v?.stop && kept !== ply) { halt(v).catch(error => console.warn(error)); return; } }
    if (recalling) {
      try { known = await recalling; } catch { yup.silent = true; yup.alone = ply; } if (!ok()) return;
      if (known) { yup.seen[ply - 1] = known.count; if (!known.count) yup.alone = ply; }
      if (yup.silent) speak('silent'); else if (known.count > 0 && known.count <= 4) speak('few', LINES.few(known.count));
    }
    if (v) { const earlier = yup.seen[ply - 2] ?? (ply === 1 ? null : yup.seen[ply - 3]); if (retried && v.drop < 9) lesson.back++; talk.you = taken ? 'Ладно. Играем дальше.' : remark(v.fen0, turn.position.fen, wire.at(-1), {drop: v.drop, best: v.best, line: v.line, share: known?.count && earlier > 20 ? known.count / earlier : .3, retried, before: wire.slice(0, -1), took: lesson.said.took}, lesson.said); if (!taken && v.drop >= 14) lesson.notes.push({ply: ply - 1, uci: moves.at(-1), drop: v.drop, ...missedNote(v)}); lesson.prior = v.after; lesson.said.taken = !!read(v.fen0)[index(wire.at(-1).slice(2, 4))]; keepLesson(); show(); } retried = false;
    // The queen that must not be taken: he reaches for her and stops.
    const trap = yup.trap === null && !taken ? legalTrap(analyze, moves) : null; if (trap) { talk.you = ''; await yupReaches('d1'); if (!ok()) return; yup.trap = ply; speak('trap'); await pause(4200); if (!ok()) return; }
    const legal = options(turn.position).filter(m => m.uci !== trap?.avoid);
    if (taken) uci = canonicalReply(turn.position, taken.why.wire);       // he asked, he was told to go on: now he takes
    else if (known?.count) { uci = pickRemembered(known, legal); if (uci) yup.seen[ply] = known.moves.find(m => legal.some(l => l.uci === uci && (l.uci === m.uci || l.wire === m.uci))).count; else yup.alone = ply; }
    if (!uci) {
      const r = await look(wire, 1, 300); if (!ok()) return; const l = r.lines[0], value = l ? -(l.mate !== null ? (l.mate > 0 ? 100 : -100) : l.cp / 100) : 0;
      if (!yup.silent && !has(yup, 'alone') && (yup.trap === null || ply >= yup.trap + 6)) { yup.aloneValue = value; speak('alone'); life.watch(life.eye, 2.6, now()); await pause(2600); }
      if (!ok()) return; yup.own = value; yup.bad = value >= 6.5 ? yup.bad + 1 : 0; if (yup.bad >= 2) { commit({type: 'yield', yup}); return; }
      if (trap) { uci = canonicalReply(turn.position, (await brain().search(wire, {only: legal.map(q => q.wire), movetime: 200})).best); speak('thanks'); } else uci = canonicalReply(turn.position, skill === 20 ? r.best : (await brain().search(wire, {skill, movetime: 120})).best); if (!ok()) return;
    } else if (trap) speak('thanks');
    await pause(Math.max(0, 1500 - (performance.now() - began))); if (!ok()) return;
    if (yup.seen[ply] > 0 && yup.seen[ply] <= 3 && !has(yup, 'few')) say(yup, 'few', ply + 1, LINES.few(yup.seen[ply]));
    const w = options(turn.position).find(m => m.uci === uci).wire; commit({type: 'move', actor: 'yup', uci, yup}); if (!trap) live = null; talk.me = own(turn.position.fen, game.position.fen, w, wire, lesson.said); lesson.said.took = read(turn.position.fen)[index(w.slice(2, 4))]?.k ?? null; keepLesson(); moving = true; if (active(game)) afterwards(v ? v.after : null); show(); await yupMoves(w, ok);
  } catch (error) { if (ok()) { fault = true; live = null; console.error(error); } }
  finally { if (mine === turnId) { thinking = moving = false; live = null; if (!active(game)) life.watch(life.eye, 6, now()); show(); } }
}
function reset() { turnId++; thinking = moving = false; closeSheets(); commit({type: 'reset'}); lesson = blank(); keepLesson(); talk = {you: '', me: '', hint: ''}; stopped = undo = lecture = null; deep = {key: null, lines: [], depth: 0, spent: 0}; kept = -1; retried = false; hinted = 0; ahead([]).catch(() => {}); life.drop(now()); selected = null; live = null; fault = false; setUp(game.position.fen); show(); }
function closeSheets() { asked = null; byId('promotion').hidden = byId('ask').hidden = true; }
const lastWords = () => summary(lesson.notes, lesson.back, winner(game) === 'w');

// ---------- what is on the screen
// Long words are set smaller, so that they do not lie on the player's own pieces.
function fit() { const w = byId('words'); w.style.fontSize = ''; if (!scene || !w.textContent) return; if (view === 'board') { for (let s = parseFloat(getComputedStyle(w).fontSize); s > 12 && w.scrollHeight > w.clientHeight + 1; ) w.style.fontSize = --s + 'px'; return; } const side = matchMedia('(min-aspect-ratio: 3/4)').matches, least = side || active(game) ? 13 : 16, edge = scene.edge(), floor = document.querySelector('footer').getBoundingClientRect().top - 6, over = () => { const r = w.getBoundingClientRect(); return side ? r.bottom > floor : r.top < edge; }; for (let s = parseFloat(getComputedStyle(w).fontSize); s > least && over(); ) w.style.fontSize = --s + 'px'; }
// He does not make speeches: when his own move is told too, the end of what he said about yours goes, it has been read by then.
const lectured = l => l.phase === 'think' ? 'Дай посмотрю внимательно…' : l.phase === 'talk' ? l.pages[l.page] : l.phase === 'end' ? l.end : l.at < 0 ? 'Смотри на доску.' : l.says[l.at];
function speech() { const rest = [live ?? spoken(), talk.me].filter(Boolean), you = talk.you ? talk.you.split(/(?<=[.!?]) /) : []; while (rest.length && you.length > 1 && you.join(' ').length + rest.join(' ').length > 115) you.pop(); return [you.join(' '), ...rest].filter(Boolean).join('\n'); }
function show() {
  const status = byId('status'), words = byId('words'); if (!game) return; const over = !active(game), y = game.state.yup, seen = y.seen.filter(Number.isFinite).at(-1), memory = y.silent || y.alone !== null || !seen ? '' : ` · Юп помнит ${seen.toLocaleString('ru-RU')} ${plural(seen, 'партию', 'партии', 'партий')} с такой позицией`;
  status.textContent = !owns ? 'Партия открыта в другой вкладке' : fault ? 'Юп не ответил' : over ? result(game) : stopped ? 'Юп просит подумать' : lecture ? {think: 'Юп считает варианты…', talk: `Разбор · ${lecture.page + 1} из ${lecture.pages?.length}`, show: 'Юп показывает вариант', end: 'Разбор · вариант показан'}[lecture.phase] : thinking && !moving ? (y.alone === null ? 'Юп вспоминает…' : 'Юп думает…') : moving ? 'Ход Юпа' : game.position.fen.split(' ')[1] === 'w' ? (check() ? 'Шах! ' : '') + (game.state.moves.length ? 'Ваш ход' + memory : 'Коснитесь своей фигуры, потом клетки') : 'Ход Юпа';
  const text = over ? lastWords() : stopped ? (stopped.told ? stopped.why : stopped.ask) : lecture ? lectured(lecture) : talk.hint || speech(); if (words.textContent !== text) { words.textContent = text; fit(); }
  byId('retry').hidden = !(fault && owns); byId('new-game').disabled = !owns; byId('skill').value = game.state.skill; byId('skill').disabled = !playable(); for (const id of ['back', 'leave']) byId(id).hidden = !stopped; byId('why').hidden = !stopped || !!stopped.told; for (const id of ['hint', 'more']) byId(id).hidden = !!stopped || !!lecture; byId('study').hidden = byId('hint').hidden || over; byId('study').disabled = !playable(); if (over) byId('hint').hidden = true; byId('again').hidden = !over; byId('again').disabled = !owns;
  byId('enough').hidden = !lecture; byId('enough').textContent = lecture?.kept ? 'Верни фигуры' : 'Хватит'; byId('next').hidden = !lecture || !['talk', 'end'].includes(lecture.phase); if (lecture) byId('next').textContent = lecture.phase === 'end' ? 'Покажи ещё раз' : lecture.page < lecture.pages?.length - 1 ? 'Дальше' : 'Покажи на доске'; byId('hint').disabled = !playable(); byId('hint').textContent = hinted === 1 ? 'Покажи ход' : 'Подскажи';
  document.body.dataset.state = !owns ? 'watch' : over ? 'over' : stopped ? 'stop' : thinking || moving ? 'yup' : fault ? 'fault' : lecture ? 'study' : 'you';
  if (life) { life.mood.smile = stopped ? .2 : over ? (winner(game) === 'b' ? .75 : .35) : text ? .3 : .12; life.mood.brows = stopped ? .55 : thinking && !moving ? .35 : text ? .3 : 0; }
}
const check = () => checked(read(game.position.fen), true);
const marks = new Float32Array(64); let arrow = '';
function mark() { marks.fill(0); arrow = ''; if (!game) return; if (lecture && lecture.phase !== 'think') { const w = lecture.mark ?? (lecture.phase === 'talk' && lecture.page === lecture.pages.length - 1 ? lecture.line[0] : null); if (w) { arrow = w; marks[index(w.slice(0, 2))] = lecture.mark ? 3 : 1; marks[index(w.slice(2, 4))] = lecture.mark ? 3 : 2; } return; } const last = game.wire.at(-1); if (last && !moving) { marks[index(last.slice(0, 2))] = 3; marks[index(last.slice(2, 4))] = 3; } if (talk.move && hinted === 2 && !selected) { arrow = talk.move; marks[index(talk.move.slice(0, 2))] = 1; marks[index(talk.move.slice(2, 4))] = 2; } if (selected && playable()) { marks[index(selected)] = 1; for (const m of options(game.position)) if (m.uci.startsWith(selected)) marks[index(m.target)] = pieceAt(m.target) ? 2.4 : 2; } }
// What is seen under the finger comes first, then the square, then what the finger only passed near. A piece that cannot move does not catch the touch.
function tap(x, y) {
  byId('more').open = false; if (!playable()) return; const cell = scene.info.cell, hit = scene.touch(x, y, pieces.filter(p => p.at), life.P.d.outline), f = Math.floor(hit.x / cell + 4), r = Math.floor((hit.y - YB) / cell + 4), at = id => pieces.find(p => p.id === id).at;
  pick([...new Set([...hit.met.map(at), ...(f >= 0 && f < 8 && r >= 0 && r < 8 ? ['abcdefgh'[f] + (r + 1)] : []), ...hit.near.map(at)])]);
}
// The squares the finger may have meant, the likeliest first: a move, or another piece to move.
function pick(list) {
  byId('more').open = false; if (!playable()) return; const all = options(game.position);
  if (selected) for (const to of list) { const m = all.filter(q => q.uci.startsWith(selected) && q.target === to); if (m.length === 1) return you(m[0].uci); if (m.length > 1) { asked = m; byId('promotion').hidden = false; return; } if (pieceAt(to)?.white && to !== selected && all.some(q => q.uci.startsWith(to))) break; }
  const mine = list.find(s => all.some(q => q.uci.startsWith(s))); selected = mine && mine !== selected ? mine : null;
}
function frame(ms) {
  const t = ms / 1000, dt = clock === null ? 1 / 60 : Math.min(.1, Math.max(.001, t - clock)); clock = t;
  slides = slides.filter(s => {
    if (s.track) { const k = Math.max(0, (t - s.since) * 60); if (k / 60 < s.track.go - .05) return true; s.yaw ??= s.p.yaw; const n = s.track.p.length / 4 - 1, i = Math.min(n - 1, Math.floor(k)), u = Math.min(1, k - i), v = c => s.track.p[i * 4 + c] * (1 - u) + s.track.p[(i + 1) * 4 + c] * u; if (k >= n || k / 60 > s.track.come + .1) { const q = c => s.track.p[n * 4 + c]; Object.assign(s.p, {x: q(0), y: q(1), z: 0, yaw: s.p.kind === 'n' ? s.yaw + q(3) : s.yaw}); return false; } Object.assign(s.p, {x: v(0), y: v(1), z: v(2), yaw: s.yaw + v(3)}); return true; }
    const u = Math.max(0, Math.min(1, (t - s.since) / s.take)), w = soft(u); Object.assign(s.p, {x: s.from[0] + (s.to[0] - s.from[0]) * w, y: s.from[1] + (s.to[1] - s.from[1]) * w, z: s.from[2] * (1 - w) + s.high * 4 * w * (1 - w)}); if (s.turn) s.p.yaw = s.turn[0] + (s.turn[1] - s.turn[0]) * w; return u < 1; });
  const face = life.tick(t, dt, scene.Q, scene.T); mark(); if (!fingers.size && Math.abs(spin) > 2) { scene.orbit(spin * dt, 0); spin *= Math.exp(-dt / .22); } byId('front').hidden = !scene.turned; scene.draw({Q: scene.Q, T: scene.T, face, pieces, marks, fur, dt}); flat.draw(pieces, marks, arrow, dt);
}
// The finger leads the camera round the table; two fingers bring it nearer. A short touch is still a touch.
const fingers = new Map(); let spin = 0, led = false, touched = null;
function turnable(el, when) {
  const middle = () => { const f = [...fingers.values()]; return f.length < 2 ? null : {x: (f[0].x + f[1].x) / 2, y: (f[0].y + f[1].y) / 2, wide: Math.max(20, Math.hypot(f[0].x - f[1].x, f[0].y - f[1].y))}; };
  el.addEventListener('pointerdown', e => { if (!when() || e.button || fingers.size > 1) return; if (!fingers.size) led = false; else led = true; spin = 0; fingers.set(e.pointerId, {x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: e.timeStamp}); el.setPointerCapture(e.pointerId); });
  el.addEventListener('pointermove', e => {
    const f = fingers.get(e.pointerId); if (!f) return; const a = middle(), dx = e.clientX - f.x, dy = e.clientY - f.y; if (!led && Math.hypot(e.clientX - f.x0, e.clientY - f.y0) > 8) { led = true; f.x = e.clientX; f.y = e.clientY; f.t = e.timeStamp; return; } if (!led) return; f.x = e.clientX; f.y = e.clientY;
    if (a) { const b = middle(); scene.zoom(b.wide / a.wide, b.x, b.y, b.x - a.x, b.y - a.y); return; } const took = Math.max(1, e.timeStamp - f.t) / 1000; f.t = e.timeStamp; spin = calm ? 0 : spin * .6 + dx / took * .4; scene.orbit(dx, dy);
  });
  const up = e => { const f = fingers.get(e.pointerId); if (!f) return; fingers.delete(e.pointerId); if (fingers.size || e.timeStamp - f.t > 70) spin = 0; spin = Math.max(-1600, Math.min(1600, spin)); }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('lostpointercapture', up);
  el.addEventListener('wheel', e => { if (!when()) return; e.preventDefault(); scene.zoom(Math.exp(-Math.max(-120, Math.min(120, e.deltaY)) * .0015), e.clientX, e.clientY); }, {passive: false});
}
// Two touches beside the board and the pieces bring the usual view back.
function aside(x, y) { const hit = scene.touch(x, y, pieces, life.P.d.outline), c = scene.info.cell * 4, off = !hit.met.length && !(Math.abs(hit.x) < c && Math.abs(hit.y - YB) < c), t = now(); if (off && touched && t - touched.t < .4 && Math.hypot(x - touched.x, y - touched.y) < 40) { touched = null; scene.front(); } else touched = off ? {x, y, t} : null; }
// Two views of one game: Yup large and the flat board small, or the other way round. The small one, when touched, becomes the large one.
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
function setView(v, quick = calm) {
  const board = byId('flat'), a = board.getBoundingClientRect(); view = v; localStorage.setItem('yup3d-view', v); document.body.dataset.view = v; scene.near = v === 'board'; selected = null; byId('more').open = false; board.tabIndex = v === 'board' ? 0 : -1; byId('swap').setAttribute('aria-label', v === 'board' ? 'Сделать Юпа большим' : 'Сделать доску большой'); show(); fit();
  const b = board.getBoundingClientRect(); if (!quick && a.width && b.width) { board.animate([{transformOrigin: '0 0', transform: `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width})`}, {transformOrigin: '0 0', transform: 'none'}], {duration: 260, easing: 'cubic-bezier(.2,.7,.2,1)'}); byId('view').animate([{opacity: .25}, {opacity: 1}], {duration: 260}); }
}
function run() {
  let count = 0, since = 0; const loop = ms => { requestAnimationFrame(loop); frame(ms); count++; if (ms - since > 1000) { byId('fps').textContent = Math.round(count * 1000 / (ms - since)); count = 0; since = ms; } }; requestAnimationFrame(loop);
}
const setFur = n => { fur = n; localStorage.setItem('yup3d-fur', String(n)); document.querySelectorAll('[data-fur]').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.fur) === n))); };
function open() { const raw = localStorage.getItem(KEY); let g; try { g = restore(analyze, raw === null ? initial() : JSON.parse(raw)); } catch { g = restore(analyze, initial()); } game = g; setUp(game.position.fen); openLesson(); if (active(game) && game.position.fen.split(' ')[1] === 'w') ahead(game.wire).catch(() => {}); }
async function start() {
  const text = async r => { if (!r.ok) throw Error('Не загрузился файл ' + r.url); return r; };
  const [data, wasm] = await Promise.all([fetch('hands.json').then(text).then(r => r.json()), fetch('../engine/esca.wasm.gz').then(text).then(r => new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()), openScene(byId('view')).then(async s => { scene = s; flat = await openFlat(byId('flat'), byId('spot'), {cell: s.info.cell, boardY: YB, still: calm}, {can: s => playable() && options(game.position).some(m => m.uci.startsWith(s)), goes: (a, b) => playable() && options(game.position).some(m => m.uci.startsWith(a) && m.target === b), pick: s => pick([s]), chosen: () => selected, pieces: () => pieces}); })]); analyze = await loadEsca(wasm);
  scene.Q = new Float32Array(scene.info.names.length * 4); scene.T = new Float32Array(scene.info.names.length * 3); const P = new Planner(data, scene.info.names); life = new Life(P, scene.info.you);
  worker = new Worker('worker.mjs', {type: 'module'}); worker.onmessage = ({data: d}) => { const w = planWait.get(d.id); if (!w) return; planWait.delete(d.id); d.plan ? w.resolve(d.plan) : w.reject(Error(d.error)); }; worker.onerror = () => { for (const w of planWait.values()) w.reject(Error('worker')); planWait.clear(); }; worker.postMessage({data});
  byId('back').onclick = takeBack; byId('leave').onclick = leave; byId('why').onclick = () => { if (stopped) { stopped.told = true; show(); } }; byId('hint').onclick = advise; addEventListener('resize', () => setTimeout(fit, 150));
  byId('swap').onclick = e => { const drag = led && view === 'board' && e.detail; led = false; if (drag) return; setView(view === 'board' ? 'yup' : 'board'); };
  open(); setView(view, true); setFur(fur); planned([{id: 'p0', to: [0, YB]}]).catch(() => {});       // the first plan is slow: do it now, for nothing
  turnable(byId('view'), () => true); turnable(byId('swap'), () => view === 'board'); byId('front').onclick = () => { spin = 0; scene.front(); };
  byId('view').addEventListener('click', e => { if (led) return; aside(e.clientX, e.clientY); tap(e.clientX, e.clientY); }); byId('view').addEventListener('webglcontextlost', e => { e.preventDefault(); byId('status').textContent = 'Телефону не хватило сил на 3D. Обновите страницу.'; });
  const fresh = () => { if (!game.state.moves.length || !active(game)) return reset(); closeSheets(); asked = 'new'; byId('ask').hidden = false; }; byId('new-game').onclick = byId('again').onclick = () => { byId('more').open = false; enough(); fresh(); }; byId('study').onclick = analyse; byId('next').onclick = forward; byId('enough').onclick = enough; byId('ask-yes').onclick = reset; byId('ask-no').onclick = closeSheets; byId('retry').onclick = () => reply();
  byId('promotion').querySelectorAll('button').forEach(b => { b.onclick = () => { const m = asked?.find?.(q => q.uci.endsWith(b.dataset.piece)); closeSheets(); if (m) you(m.uci); }; }); document.querySelectorAll('[data-fur]').forEach(b => { b.onclick = () => setFur(Number(b.dataset.fur)); }); byId('skill').onchange = e => { if (playable()) commit({type: 'skill', skill: e.target.valueAsNumber}); };
  if (query.has('test')) window.yup3d = {get game() { return game; }, get pieces() { return pieces; }, get life() { return life; }, get slides() { return slides; }, scene, frame, planned, tap, you, setView, get view() { return view; }, get aid() { return aid; }, get arrow() { return arrow; }, get flat() { return flat; }, setUp, yupMoves, playerMoves, options, analyze, show, get stopped() { return stopped; }, get lesson() { return lesson; }, get talk() { return talk; }, get lecture() { return lecture; }, get deep() { return deep; }};
  // Only one tab leads the game.
  const lead = () => navigator.locks.request(KEY, async () => { open(); owns = true; show(); document.body.dataset.ready = 'yes'; reply(); await new Promise(() => {}); }); lead(); show(); if (!query.has('still')) run(); keepOffline().catch(error => { console.warn(error); byId('kept').textContent = NOT_KEPT; });
}

// ---------- without a network: sw.js keeps every file of the game in this browser
const NOT_KEPT = 'Игра не сохранилась на телефон. Без интернета она не откроется.';
async function keepOffline() {
  const opened = performance.now(), sw = navigator.serviceWorker, note = t => { byId('kept').textContent = t; }; if (!sw) return note(NOT_KEPT); const had = !!sw.controller, reg = await sw.register('sw.js'), take = w => w?.addEventListener('statechange', () => { if (w.state === 'installed' && reg.active) w.postMessage('take'); if (w.state === 'redundant' && !reg.active) note(NOT_KEPT); });
  take(reg.installing); reg.addEventListener('updatefound', () => take(reg.installing)); if (reg.waiting && reg.active) reg.waiting.postMessage('take');
  // A new release has come: show it at once if nothing has been done here yet, otherwise the next time the game is opened.
  const moves = game.state.revision; sw.addEventListener('controllerchange', () => { if (had && performance.now() - opened < 60000 && game.state.revision === moves && playable() && !selected) location.reload(); });
  await sw.ready; if (navigator.userAgentData) navigator.storage?.persist?.().catch(() => {}); note('Игра сохранена на телефоне и работает без интернета.');
}
start().catch(error => { console.error(error); byId('status').textContent = /3D/.test(error.message) ? error.message : 'Не получилось начать. Обновите страницу.'; });

// The trainer in Yup. Everything he says is counted from the board or found by the engine; the phrases are written beforehand.
// The player is never given a gender: no "ты пошёл" here.

// ---------- the board, read from FEN: square 0 = a1, 63 = h8
const VALUE = {p: 1, n: 3, b: 3, r: 5, q: 9, k: 100}, sq = s => (Number(s[1]) - 1) * 8 + s.charCodeAt(0) - 97, name = i => 'abcdefgh'[i & 7] + ((i >> 3) + 1);
const STEP = {n: [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]], b: [[1, 1], [1, -1], [-1, 1], [-1, -1]], r: [[1, 0], [-1, 0], [0, 1], [0, -1]]}; STEP.q = STEP.k = [...STEP.b, ...STEP.r];
export function read(fen) { const b = new Array(64).fill(null); fen.split(' ')[0].split('/').forEach((row, r) => { let f = 0; for (const c of row) if (/\d/.test(c)) f += Number(c); else b[(7 - r) * 8 + f++] = {k: c.toLowerCase(), w: c < 'a'}; }); return b; }
export function play(b, wire) {
  const o = b.slice(), from = sq(wire), to = sq(wire.slice(2)), p = o[from]; if (p.k === 'p' && (from & 7) !== (to & 7) && !o[to]) o[(from & 56) | (to & 7)] = null; o[from] = null; o[to] = wire[4] ? {k: wire[4], w: p.w} : p;
  if (p.k === 'k' && Math.abs((from & 7) - (to & 7)) === 2) { const home = from & 56, short = (to & 7) === 6; o[home | (short ? 5 : 3)] = o[home | (short ? 7 : 0)]; o[home | (short ? 7 : 0)] = null; } return o;
}
// The squares a piece strikes.
export function strikes(b, i) {
  const p = b[i], out = [], f = i & 7, r = i >> 3, on = (x, y) => x >= 0 && x < 8 && y >= 0 && y < 8; if (p.k === 'p') { for (const d of [-1, 1]) if (on(f + d, r + (p.w ? 1 : -1))) out.push((r + (p.w ? 1 : -1)) * 8 + f + d); return out; }
  for (const [dx, dy] of STEP[p.k]) for (let n = 1; n < (p.k === 'n' || p.k === 'k' ? 2 : 8); n++) { const x = f + dx * n, y = r + dy * n; if (!on(x, y)) break; out.push(y * 8 + x); if (b[y * 8 + x]) break; } return out;
}
export const striking = (b, i, white) => { const out = []; for (let j = 0; j < 64; j++) if (b[j] && b[j].w === white && strikes(b, j).includes(i)) out.push(j); return out.sort((x, y) => VALUE[b[x].k] - VALUE[b[y].k]); };
// What the side gains by taking on a square, if both take with the cheapest.
function gain(b, to, white) { const by = striking(b, to, white); if (!by.length || !b[to]) return 0; const from = by[0]; if (b[from].k === 'k' && striking(b, to, !white).length) return 0; const o = b.slice(), v = VALUE[b[to].k]; o[to] = o[from]; o[from] = null; return Math.max(0, v - gain(o, to, !white)); }
export function trade(b, wire) { const from = sq(wire), to = sq(wire.slice(2)), white = b[from].w, en = b[from].k === 'p' && (from & 7) !== (to & 7) && !b[to], v = b[to] ? VALUE[b[to].k] : en ? 1 : 0; return v - gain(play(b, wire), to, !white); }
export const kingOf = (b, white) => b.findIndex(p => p && p.k === 'k' && p.w === white);
export const checked = (b, white) => striking(b, kingOf(b, white), !white).length > 0;
// Men of a side that can be won by a plain capture: the dearest first. A pinned taker is not counted.
export function loose(b, white) { const out = []; for (let i = 0; i < 64; i++) if (b[i] && b[i].w === white && b[i].k !== 'k') { const by = striking(b, i, !white).filter(j => !checked(play(b, name(j) + name(i)), !white)); if (!by.length) continue; const g = Math.max(...by.map(j => trade(b, name(j) + name(i)))); if (g > 0) out.push({i, g}); } return out.sort((x, y) => y.g - x.g); }
// Whom the piece on i strikes with profit (the king too).
const prey = (b, i) => strikes(b, i).filter(j => b[j] && b[j].w !== b[i].w && (b[j].k === 'k' || VALUE[b[j].k] > VALUE[b[i].k] || !striking(b, j, b[j].w).length) && (b[j].k === 'k' || trade(b, name(i) + name(j)) > 0)).sort((x, y) => VALUE[b[y].k] - VALUE[b[x].k]);

// A double blow worth the name: both are pieces, or one is the king.
const fork = (b, i) => { const t = prey(b, i).filter(j => VALUE[b[j].k] >= 3); return t.length > 1 ? t : null; };

// ---------- Russian
const W = {p: ['пешка', 'пешку', 'пешки', 'пешкой', 1], n: ['конь', 'коня', 'коня', 'конём', 0], b: ['слон', 'слона', 'слона', 'слоном', 0], r: ['ладья', 'ладью', 'ладьи', 'ладьёй', 1], q: ['ферзь', 'ферзя', 'ферзя', 'ферзём', 0], k: ['король', 'короля', 'короля', 'королём', 0]};
const word = (k, i) => (W[k] ?? W.p)[i], who = k => word(k, 0), whom = k => word(k, 1), of = k => word(k, 2), by = k => word(k, 3), she = k => word(k, 4), Up = s => s[0].toUpperCase() + s.slice(1), him = k => she(k) ? 'её' : 'его', end = (k, m, f) => she(k) ? f : m, my = k => end(k, 'моего', 'мою'), your = k => end(k, 'твоего', 'твою');
const step = (b, wire) => { const p = b[sq(wire)], to = wire.slice(2, 4); if (p.k === 'k' && Math.abs(sq(wire) - sq(to)) === 2) return 'рокировка'; const hit = b[sq(to)] || p.k === 'p' && wire[0] !== wire[2]; return `${who(p.k)} ${hit ? 'берёт ' : ''}на ${to}`; };

// ---------- how good a move is
export const chance = l => !l ? 50 : l.mate !== null ? (l.mate > 0 ? 100 : 0) : 100 / (1 + Math.exp(-.00368 * l.cp));
const flip = l => l && {cp: l.cp === null ? null : -l.cp, mate: l.mate === null ? null : l.mate === 0 ? 1 : -l.mate, pv: l.pv}, points = l => l.mate !== null ? (l.mate > 0 ? 2000 : -2000) : Math.max(-2000, Math.min(2000, l.cp));

// Why the move is bad: what Yup does next. b1: the board after it, line: Yup's best answer.
export function reason(b0, b1, wire, line, depth = 0) {
  const r = line.pv[0], from = sq(r), to = sq(r.slice(2)), me = b1[from], T = b1[to], moved = sq(wire.slice(2)), mover = b1[moved], b2 = play(b1, r), m = {wire: r, me: me.k, sq: name(to), step: Up(step(b1, r))};
  if (line.mate !== null && line.mate > 0) return line.mate === 1 ? {...m, kind: 'mate1'} : {...m, kind: 'mate', n: line.mate, check: checked(b2, true)};
  // something dearer hangs than what he would take first
  const g0 = T ? Math.max(0, trade(b1, r)) : 0, dear = loose(b1, true)[0]; if (dear && dear.i !== to && dear.g >= g0 + 2 && VALUE[b1[dear.i].k] >= 5) { const j = striking(b1, dear.i, false).find(j => !checked(play(b1, name(j) + name(dear.i)), false) && trade(b1, name(j) + name(dear.i)) === dear.g); if (j !== undefined && !depth) return reason(b0, b1, wire, {cp: line.cp, mate: null, pv: [name(j) + name(dear.i)]}, 1); }
  if (T && trade(b1, r) > 0) {
    m.k = T.k; m.at = name(to); m.take = true; m.bare = !striking(b1, to, true).length; m.g = trade(b1, r); if (to === moved) return {...m, kind: m.bare ? 'bare' : VALUE[me.k] < VALUE[T.k] ? 'cheap' : 'many'};
    if (loose(b0, true).some(x => x.i === to)) return {...m, kind: 'ignored'}; if (b0[to] && strikes(b0, sq(wire)).includes(to)) return {...m, kind: 'left', mover: mover.k}; return {...m, kind: 'opened'};
  }
  const two = fork(b2, to); if (two && !gain(b2, to, true)) return {...m, kind: 'fork', a: b2[two[0]].k, b: b2[two[1]].k};
  let b = b1, sum = 0, lost = null; line.pv.slice(0, 8).forEach((w, i) => { const p = b[sq(w)]; if (!p) return; const hit = b[sq(w.slice(2))]; if (hit) { sum += (i % 2 ? -1 : 1) * VALUE[hit.k]; if (!(i % 2) && (!lost || VALUE[hit.k] > VALUE[lost])) lost = hit.k; } b = play(b, w); }); return sum >= 2 && lost && lost !== 'p' ? {...m, kind: 'later', k: lost} : {...m, kind: 'other'};
}
const PIECE = x => x === 'p' ? 'пешку' : 'фигуру';
// ask: said when he stops you; why: if you ask him; lesson and fact: at the end of the game
export const STOP = {
  mate1: x => ({ask: 'Стой. Посмотри на своего короля. Чем я сейчас закончу?', why: `${x.step}, и это мат.`, fact: 'король остался без защиты', lesson: 'перед каждым ходом смотри, какой шах есть у соперника'}),
  mate: x => ({ask: x.check ? 'Стой. Представь, что я дал шах. Куда уйдёт твой король?' : 'Стой. Я вижу дорогу к твоему королю. Видишь её?', why: `Я начну так: ${low(x.step)}. И король уже не убежит.`, fact: 'королю стало некуда идти', lesson: 'следи, чтобы у короля было куда отойти'}),
  bare: x => ({ask: `Посмотри на ${whom(x.k)} ещё раз. Кто ${him(x.k)} защищает?`, why: `Никто. Я просто возьму ${him(x.k)} ${by(x.me)}.`, fact: `${who(x.k)} на ${x.at} без защиты`, lesson: 'прежде чем отпустить фигуру, спроси, кто её защищает'}),
  cheap: x => ({ask: `Посмотри, чем я могу взять ${your(x.k)} ${whom(x.k)} на ${x.at}.`, why: `${Up(by(x.me))}. Ты заберёшь ${him(x.me)}, но ${who(x.k)} дороже.`, fact: `${who(x.k)} на ${x.at} под боем у ${of(x.me)}`, lesson: 'считай не только защитников, но и цену фигур'}),
  many: x => ({ask: `Посчитай, сколько моих фигур смотрит на ${x.at}. И сколько твоих.`, why: `Моих больше. Я возьму ${whom(x.k)}, и защитников не хватит.`, fact: `на ${x.at} не хватило защитников`, lesson: 'сначала посчитай, кто сколько раз бьёт это поле'}),
  ignored: x => ({ask: 'Подожди. Ты видишь, на кого я сейчас смотрю?', why: `На ${your(x.k)} ${whom(x.k)} на ${x.at}. Возьму ${by(x.me)}.`, fact: `${who(x.k)} на ${x.at} остал${end(x.k, 'ся', 'ась')} под боем`, lesson: 'после каждого хода соперника спроси себя, чего он хочет'}),
  left: x => ({ask: `${Up(who(x.mover))} уш${end(x.mover, 'ёл', 'ла')}. А кого ${end(x.mover, 'он', 'она')} держал${end(x.mover, '', 'а')}?`, why: `${Up(whom(x.k))} на ${x.at}. Теперь я ${him(x.k)} возьму.`, fact: `${who(x.k)} на ${x.at} остал${end(x.k, 'ся', 'ась')} без защитника`, lesson: 'фигура, которая защищает, не свободна'}),
  opened: x => ({ask: 'Подожди. Этот ход открыл мне дорогу. Куда?', why: `К ${x.k === 'p' ? 'пешке' : x.k === 'r' ? 'ладье' : x.k === 'q' ? 'ферзю' : x.k === 'b' ? 'слону' : 'коню'} на ${x.at}. Возьму ${by(x.me)}.`, fact: `${who(x.k)} на ${x.at} остал${end(x.k, 'ся', 'ась')} под боем`, lesson: 'смотри не только куда идёт фигура, но и что она за собой открывает'}),
  fork: x => ({ask: x.me === 'n' ? 'Подожди. Куда теперь может прыгнуть мой конь?' : 'Подожди. У меня есть ход, который нападает сразу на двоих. Какой?', why: `${x.step}. Там ${end(x.me, 'он', 'она')} бьёт сразу ${whom(x.a)} и ${whom(x.b)}.`, fact: `двойной удар на ${x.sq}`, lesson: 'ищи поля, с которых одна фигура бьёт сразу двоих'}),
  answer: x => ({ask: `Подожди. Я только что взял ${your(x.lost)} ${whom(x.lost)}. А ты?`, why: `${x.best}. Долг надо возвращать сразу, потом будет поздно.`, fact: `не было ответа на взятие на ${x.bestAt}`, lesson: 'если у тебя что-то взяли, сначала проверь, можно ли забрать обратно'}),
  missed: x => ({ask: `Подожди. Посмотри, что у меня стоит плохо. Это важнее.`, why: `${x.best}. Такое пропускать нельзя.`, fact: `можно было взять ${whom(x.prize)} на ${x.bestAt}`, lesson: 'каждый ход смотри, что у соперника стоит без защиты'}),
  under: x => ({ask: `Подожди. Пешка может стать кем угодно. Почему именно ${who(x.k)}?`, why: x.q === 'q' ? 'Ферзь сильнее всех. Бери его, если нет причины для другого.' : `Здесь нужен не самый сильный, а самый полезный: ${who(x.q)}.`, fact: `пешка стала ${by(x.k)}, а не ${by(x.q)}`, lesson: 'превращая пешку, подумай, кто здесь нужнее'}),
  later: x => ({ask: 'Подожди. Как, по-твоему, я отвечу?', why: `${x.step}. И через пару ходов ты потеряешь ${whom(x.k)}.`, fact: `после ответа ${x.sq} пропадал${end(x.k, '', 'а')} ${who(x.k)}`, lesson: 'перед ходом представь мой лучший ответ'}),
  other: x => ({ask: x.sq.charCodeAt(0) % 2 ? 'Подожди. Мне этот ход очень нравится. Подумай почему.' : 'Стой. Поставь себя на моё место. Какой ответ здесь сильнее всего?', why: `Я отвечу: ${low(x.step)}. И мне станет намного легче, чем тебе.`, fact: `ответ ${x.sq} всё изменил`, lesson: 'перед ходом представь мой лучший ответ'}),
};
const low = s => s[0].toLowerCase() + s.slice(1);

// What there was to find: about the best move, for a hint and for a reproach.
function chanceMissed(b, wire, line, done = null) {
  if (line.mate !== null && line.mate > 0) return {kind: 'mate', n: line.mate}; const from = sq(wire), to = sq(wire.slice(2)), p = b[from], b1 = play(b, wire); if (b[to] && trade(b, wire) > 0) return {kind: 'take', k: b[to].k, at: name(to)};
  if (p.k === 'k' && Math.abs(from - to) === 2) return {kind: 'castle'}; const at = i => i === from ? to : i, risk = loose(b, true).find(x => !loose(b1, true).some(y => y.i === at(x.i)) && (!done || done[x.i]?.k === b[x.i].k && done[x.i].w && loose(done, true).some(y => y.i === x.i))); if (risk) return {kind: 'save', k: b[risk.i].k, at: name(risk.i)}; if (fork(b1, to) && !gain(b1, to, false)) return {kind: 'fork'};
  if ((p.k === 'n' || p.k === 'b') && from < 8) return {kind: 'out'}; return {kind: 'move'};
}
export function hint(fen, line, second) {
  const b = read(fen), wire = line.pv[0], p = b[sq(wire)], c = chanceMissed(b, wire, line), from = wire.slice(0, 2); if (second) return `${Up(step(b, wire))}.`;
  return {mate: c.n === 1 ? 'Здесь мат в один ход. Ищи.' : 'Здесь можно поставить мат. Ищи сильный шах или тихий ход рядом с моим королём.', take: c.k === 'p' ? 'Одна моя пешка стоит плохо. Найди её.' : 'Одна моя фигура стоит плохо. Найди её.', castle: 'Подумай о короле. Ему здесь не место.', save: 'Сначала посмотри, кто из твоих под боем.', fork: 'Есть ход, который нападает сразу на двоих.', out: `Посмотри на ${whom(p.k)} на ${from}. ${end(p.k, 'Ему', 'Ей')} пора в игру.`, move: `Посмотри на ${whom(p.k)} на ${from}. ${end(p.k, 'Он', 'Она')} может больше.`}[c.kind];
}

// ---------- a word about the player's move
// said: what has been said in this game already, so as not to repeat himself. info: {drop, best, line (the best one), share, retried, before: the wire so far}
export function remark(fen0, fen1, wire, info, said) {
  const b0 = read(fen0), b1 = read(fen1), from = sq(wire), to = sq(wire.slice(2)), p = b0[from], ply = info.before.length, last = info.before.at(-1), hit = b0[to], out = [], once = (key, text, limit = 1) => { if ((said[key] || 0) >= limit) return false; said[key] = (said[key] || 0) + 1; out.push(text); return true; }, more = () => out.length < 2;
  const home = [1, 2, 5, 6].filter(i => b1[i]?.w && b1[i].k === (i === 1 || i === 6 ? 'n' : 'b')).length, castled = p.k === 'k' && Math.abs(from - to) === 2, black = b1.filter(q => q && !q.w && q.k !== 'p' && q.k !== 'k').length;
  if (info.retried && info.drop < 9) out.push(['Вот. Так лучше.', 'Другое дело.', 'Да, теперь держится.'][ply % 3]);
  // something was missed
  if (info.drop >= 9 && info.best !== wire && info.line) { const c = chanceMissed(b0, info.best, info.line, b1); out.push({mate: `Здесь был мат: ${step(b0, info.best)}.`, take: `Можно было взять ${whom(c.k)} на ${c.at}.`, castle: 'Сильнее было спрятать короля.', save: `${Up(who(c.k || 'p'))} на ${c.at} остал${end(c.k || 'p', 'ся', 'ась')} под боем.`, fork: `Был двойной удар: ${step(b0, info.best)}.`, out: `Сильнее было вывести ${whom(b0[sq(info.best)].k)}: ${info.best.slice(2, 4)}.`, move: `Сильнее было: ${step(b0, info.best)}.`}[c.kind]); return out.join(' '); }
  const chk = checked(b1, false), two = fork(b1, to), safe = !gain(b1, to, false), was = loose(b0, true), now = loose(b1, true), aim = prey(b1, to).find(j => b1[j].k !== 'k');
  if (wire[4]) out.push(`Пешка дошла до конца. Теперь это ${who(wire[4])}.`);
  else if (castled) out.push(wire[2] === 'g' ? 'Король спрятан, ладья вышла. Так и надо.' : 'Король укрыт, а ладья сразу в центре. Смело.');
  else if (p.k === 'p' && wire[0] !== wire[2] && !hit) out.push('Взятие на проходе. Его многие забывают.');
  else if (hit) { const t = trade(b0, wire), back = last && last.slice(2, 4) === wire.slice(2, 4) && info.took; if (back) out.push(['Правильно, отыграться надо сразу.', 'Да, забрать обратно.', 'Верно. Счёт снова ровный.'][ply % 3].replace('Верно. Счёт снова ровный.', 'Верно, долг надо возвращать.')); else if (t >= VALUE[hit.k] && !striking(b0, to, false).length) out.push(hit.k === 'p' ? `Пешка на ${name(to)} была без защиты. Чисто.` : `${Up(end(hit.k, 'мой', 'моя'))} ${who(hit.k)} сто${end(hit.k, 'ял', 'яла')} без защиты. Хороший глаз.`); else if (t > 0) out.push(VALUE[hit.k] > VALUE[p.k] ? `${Up(whom(hit.k))} за ${whom(p.k)}. Выгодно для тебя.` : `Ты выигрываешь ${whom(hit.k)}. Посчитано верно.`); else if (t === 0) out.push(['Размен. Теперь моя очередь.', 'Поровну. Меняемся.'][Math.floor(ply / 2) % 2]); else out.push('Жертва. Посмотрим, кто считал дальше.'); }
  if (more() && two && safe) out.push(`${chk ? 'Шах и вилка' : 'Вилка'}! ${Up(who(b1[to].k))} бьёт сразу ${whom(b1[two[0]].k)} и ${whom(b1[two[1]].k)}.`);
  else if (more() && chk) out.push(['Шах. Вижу.', 'Шах. Придётся отвечать.', 'Шах. Мой король недоволен.'][ply % 3]);
  else if (more() && b1[53]?.k === 'p' && !b1[53].w && ply < 24 && striking(b1, 53, true).length > 1 && strikes(b1, to).includes(53) && striking(b1, 53, false).every(j => b1[j].k === 'k')) once('two7', 'Теперь на f7 смотрят двое, а держит её один король. Это уже серьёзно.');
  else if (more() && aim !== undefined && safe) out.push(`${Up(who(b1[to].k))} напал${end(b1[to].k, '', 'а')} на ${my(b1[aim].k)} ${whom(b1[aim].k)}. ${(said.aim = (said.aim || 0) + 1) === 1 ? 'Ход с угрозой всегда лучше.' : ['Надо отвечать.', 'Вижу.'][ply % 2]}`);
  else if (more()) { const hid = loose(b1, false).find(x => !loose(b0, false).some(y => y.i === x.i) && !strikes(b1, to).includes(x.i)); if (hid) out.push(`Ход открыл линию: теперь под боем ${end(b1[hid.i].k, 'мой', 'моя')} ${who(b1[hid.i].k)} на ${name(hid.i)}.`); }
  if (more() && was.length && !hit) { const x = was[0]; if (x.i === from && !now.some(y => y.i === to)) out.push(`Правильно, ${whom(p.k)} надо было спасать.`); else if (x.i !== from && b1[x.i]?.w && !now.some(y => y.i === x.i)) out.push(`${Up(who(b1[x.i].k))} на ${name(x.i)} теперь под защитой. Я как раз туда смотрел.`); }
  // the opening
  if (!out.length && ply < 20) {
    const t = wire.slice(2, 4), early = p.k === 'q' && home >= 2 && ply < 12, again = info.before.some((m, i) => i % 2 === 0 && m.slice(2, 4) === wire.slice(0, 2));
    if (early) once('queen', 'Ферзь вышел рано. Я буду гонять его и заодно выводить фигуры.');
    else if (p.k === 'p' && ['e4', 'd4'].includes(t) && ply < 6) once('centre' + t, said.centree4 || said.centred4 ? 'Две пешки в центре. Теперь фигурам просторно.' : 'Пешка в центре. Она держит поля и открывает дорогу слону.');
    else if (p.k === 'p' && t === 'c4' && ply < 4) once('c4', 'Пешка сбоку, а давит на центр. Хитро.');
    else if (p.k === 'p' && 'ah'.includes(t[0]) && home >= 2) once('edge', 'Крайняя пешка подождёт. Сначала центр и фигуры.');
    else if (p.k === 'p' && 'fg'.includes(wire[0]) && kingOf(b1, true) !== 2 && (wire !== 'g2g3' || said.fian)) once('cover', 'Эта пешка прикрывала короля. Двигай её осторожно.');
    else if (p.k === 'n' && from < 8 && 'ah'.includes(t[0])) once('rim', 'Конь на краю видит вдвое меньше полей. Ему место ближе к центру.');
    else if (again && home >= 2 && p.k !== 'p') once('again', `${Up(who(p.k))} ходит второй раз, а другие ещё дома.`);
    else if (p.k === 'b' && ['c4', 'b3', 'd5'].includes(t) && b1[53]?.k === 'p' && striking(b1, 53, false).every(j => b1[j].k === 'k') && strikes(b1, to).includes(53)) once('f7', 'Слон смотрит на f7. Её держит только король. Запомни это место.');
    else if (p.k === 'b' && ['g2', 'b2'].includes(t)) once('fian', 'Слон встал на самую длинную диагональ.');
    else if (p.k === 'n' && ['f3', 'c3'].includes(t)) once('knight' + t, said.knightf3 || said.knightc3 ? 'Второй конь тоже в игре. Хорошо.' : 'Конь вышел к центру. Отсюда у него восемь полей.');
    else if ((p.k === 'n' || p.k === 'b') && from < 8) once('out' + p.k, `${Up(who(p.k))} вышел. ${home ? 'Ещё одна фигура в игре.' : 'Все лёгкие фигуры в игре. Молодец.'}`, 2);
  }
  if (more() && ply < 24 && !castled && b1[4]?.k === 'k' && b1[4].w && b1[7]?.k === 'r' && !b1[5] && !b1[6] && ![4, 5, 6].some(i => striking(b1, i, false).length) && fen1.split(' ')[2].includes('K')) once('ready', 'Путь для рокировки свободен.');
  if (!out.length && p.k === 'r' && !b1.some((q, i) => q?.k === 'p' && (i & 7) === (to & 7)) && (from & 7) !== (to & 7)) once('open', 'Ладья на открытой линии. Там ей и место.', 2);
  if (!out.length && p.k === 'p' && (to >> 3) >= 4 && !b1.some((q, i) => q?.k === 'p' && !q.w && Math.abs((i & 7) - (to & 7)) < 2 && i >> 3 > to >> 3)) once('passed', 'Проходная. Пешками я её уже не остановлю.', 2);
  if (!out.length && p.k === 'k' && black <= 2) once('king', 'В конце партии король тоже боец.');
  if (!out.length && info.share >= .5) once('often', 'Так здесь ходят чаще всего.', 2); if (!out.length && info.share <= .03) once('rare', 'Так здесь ходят редко. Интересно.', 2);
  if (!out.length && info.best === wire && ply > 6) { const n = said.same = (said.same || 0) + 1; out.push(['На твоём месте я выбрал бы то же самое.', 'Сильный ход.', 'Да. Лучше не найти.', 'Точно.'][(n - 1) % 4]); }
  else if (!out.length && info.drop >= 5 && info.best) out.push(`Можно и так. Я бы подумал про ход: ${step(b0, info.best)}.`);
  else if (!out.length) { const n = said.calm = (said.calm || 0) + 1; if (n % 3) out.push(['Спокойный ход. Ничего не ослабляет.', 'Крепко.', 'Хорошо. Держишь.'][Math.floor(n * 2 / 3) % 3]); }
  return out.slice(0, 2).join(' ');
}

// ---------- a word about his own move, and what it threatens
export function own(fen0, fen1, wire, before, said) {
  const b0 = read(fen0), b1 = read(fen1), from = sq(wire), to = sq(wire.slice(2)), p = b0[from], hit = b0[to], last = before.at(-1), out = [], chk = checked(b1, true), risk = loose(b1, true).filter(x => VALUE[b1[x.i].k] >= (before.length < 30 ? 1 : 3)), two = fork(b1, to);
  const back = hit && last?.slice(2, 4) === wire.slice(2, 4) && read(fen0) && said.taken; if (hit) out.push(back ? 'Забираю обратно.' : !striking(b0, to, true).length ? `Беру ${whom(hit.k)}. ${end(hit.k, 'Его', 'Её')} никто не держал.` : `Беру ${whom(hit.k)}.`);
  else if (p.k === 'k' && Math.abs(from - to) === 2) out.push('Прячу короля.');
  if (two && !gain(b1, to, true)) out.push(`${chk ? 'Шах и вилка' : 'Вилка'}: ${whom(b1[two[0]].k)} и ${whom(b1[two[1]].k)}. Думай, кого спасать.`); else { if (chk) out.push('Шах.'); const x = risk[0], stale = x && said.lookAt === name(x.i) && said.lookN >= 2; if (x && !stale) { said.lookN = said.lookAt === name(x.i) ? said.lookN + 1 : 1; said.lookAt = name(x.i); const n = said.look = (said.look || 0) + 1; out.push(VALUE[b1[x.i].k] >= 3 || n % 2 ? [`Я смотрю на ${your(b1[x.i].k)} ${whom(b1[x.i].k)} на ${name(x.i)}.`, `Проверь ${whom(b1[x.i].k)} на ${name(x.i)}.`][n % 2] : ''); } }
  const saved = loose(b0, false)[0]; if (!out.join('') && saved && saved.i !== from && b1[saved.i] && !loose(b1, false).some(y => y.i === saved.i)) out.push(`Защищаю ${whom(b1[saved.i].k)} на ${name(saved.i)}.`); if (!out.join('') && saved?.i === from) out.push(`Увожу ${whom(p.k)}.`);
  if (!out.join('') && before.length === 1 && ['e5', 'd5'].includes(wire.slice(2, 4))) out.push('Я тоже беру центр.'); if (!out.join('') && (p.k === 'n' || p.k === 'b') && from > 55 && !(said.develop > 1)) { said.develop = (said.develop || 0) + 1; out.push(`Вывожу ${whom(p.k)}.`); }
  return out.filter(Boolean).slice(0, 2).join(' ');
}

// ---------- the end: where it was decided
// notes: [{ply, drop, fact, lesson}], back: how many times a move was taken back
export function summary(notes, back, won) {
  const n = [...notes].sort((a, b) => b.drop - a.drop).slice(0, 2).sort((a, b) => a.ply - b.ply), turn = x => Math.floor(x.ply / 2) + 1, out = [];
  if (n.length) { out.push(n.length === 1 ? `Главное случилось на ходу ${turn(n[0])}: ${n[0].fact}.` : `Главное случилось на ходу ${turn(n[0])}: ${n[0].fact}. И на ходу ${turn(n[1])}: ${n[1].fact}.`); out.push(`Запомни: ${[...n].sort((a, b) => b.drop - a.drop)[0].lesson}.`); }
  else out.push(won ? 'Ни одной грубой ошибки. Чистая работа.' : 'Грубых ошибок не было. Решили мелочи.'); if (back) out.push(back === 1 ? 'Один раз ход назад спас дело.' : `Ходы назад помогли: ${back}.`); return out.join(' ');
}

// ---------- judging a move of the player
// before: a search of the position before the move (2 lines), after: of the position after it. prior: the player's chances one move ago.
// lastTook: the square where Yup has just taken something, lostTo: what it was.
export function judge(fen0, fen1, wire, before, after, prior, lastTook = null, lostTo = 'p') {
  const top = before.lines[0], got = flip(after.lines[0]), best = before.best, same = best === wire, a = chance(top), b = chance(got), drop = same ? 0 : Math.max(0, a - b), loss = same ? 0 : points(top) - points(got), b0 = read(fen0), b1 = read(fen1), to = best.slice(2, 4), prize = b0[sq(to)] ? trade(b0, best) : 0; let why = after.lines[0] ? reason(b0, b1, wire, after.lines[0]) : null;
  const lead = why && !same && !['mate', 'mate1'].includes(why.kind) && (prize || lastTook === to) && (prize >= 2 || lastTook === to) && !(why.take && why.g >= Math.max(prize, 3)) ? {...why, take: false, kind: lastTook === to ? 'answer' : 'missed', best: Up(step(b0, best)), bestAt: to, prize: b0[sq(to)]?.k, lost: lostTo} : null;
  const missed = b >= prior - 6 && !(why?.take && why.g >= 2) && !['mate', 'mate1'].includes(why?.kind), plain = why?.take && why.g >= 2 && loss >= 150, stop = !!why && !missed && (drop >= 18 || plain || why.kind === 'mate1' && drop > 3);
  if (stop && wire[4] && !same && best.slice(0, 4) === wire.slice(0, 4)) why = {...why, take: false, kind: 'under', k: wire[4], q: best[4]};
  const late = lead && (drop >= 18 || lead.kind === 'answer' && drop >= 12); if (late) why = lead; return {drop, loss, best, line: top, after: b, stop: stop || !!late, why};
}

// A chance that went by, for the end of the game.
export function missedNote(v) { const c = chanceMissed(read(v.fen0), v.best, v.line, play(read(v.fen0), v.wire)); return {mate: {fact: 'был мат, и он ушёл', lesson: 'перед каждым ходом проверь все шахи'}, take: {fact: `можно было взять ${c.k ? whom(c.k) : ''} на ${c.at}`, lesson: 'каждый ход смотри, что у соперника стоит без защиты'}, castle: {fact: 'король остался в центре', lesson: 'рокируй раньше, чем начнётся бой'}, save: {fact: `${who(c.k)} на ${c.at} осталась под боем`.replace('осталась', end(c.k, 'остался', 'осталась')), lesson: 'после каждого хода соперника спроси себя, чего он хочет'}, fork: {fact: 'был двойной удар', lesson: 'ищи поля, с которых одна фигура бьёт сразу двоих'}, out: {fact: 'фигуры задержались дома', lesson: 'сначала выведи всех, потом нападай'}, move: {fact: `лучше был ход «${step(read(v.fen0), v.best)}»`, lesson: 'не бери первый хороший ход, поищи второй'}}[c.kind]; }
export {VALUE, sq, name, prey, fork, gain, who, whom, by, end, Up, my, your, step, chanceMissed};

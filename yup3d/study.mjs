// The trainer takes a position to pieces: who stands better and why, what he threatens, what to play. The moves and the count are the engine's;
// the "why" is read off the board by the rules below. Where no rule speaks, he says so and shows the moves instead.
import {VALUE, sq, name, prey, fork, gain, who, whom, by, end, Up, my, your, step, chance, read, play, strikes, striking, trade, loose, kingOf, checked} from './coach.mjs';
const FILES = 'abcdefgh', NUM = ['ни одной', 'одна', 'две', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь'], file = i => i & 7, rank = i => i >> 3, men = (b, w, kinds) => b.flatMap((p, i) => p && p.w === w && kinds.includes(p.k) ? [i] : []);
const pawns = (b, w, f) => men(b, w, 'p').filter(i => file(i) === f), free = (b, f) => !pawns(b, true, f).length && !pawns(b, false, f).length;
const passed = (b, i) => { const w = b[i].w; return !men(b, !w, 'p').some(j => Math.abs(file(j) - file(i)) < 2 && (w ? rank(j) > rank(i) : rank(j) < rank(i))); };
// No pawn of the other side can ever drive a piece off this square.
const secure = (b, i, w) => !men(b, !w, 'p').some(j => Math.abs(file(j) - file(i)) === 1 && (w ? rank(j) > rank(i) : rank(j) < rank(i)));
const count = (b, w) => b.reduce((s, p) => s + (p && p.k !== 'k' && p.w === w ? VALUE[p.k] : 0), 0);

// What one side has more of, in words: "у тебя лишняя пешка". null when it is level.
function material(b) {
  const d = {}; let sum = 0; for (const k of 'pnbrq') { d[k] = men(b, true, k).length - men(b, false, k).length; sum += d[k] * VALUE[k]; } if (!sum) return null;
  const w = sum > 0, s = w ? 1 : -1, more = [...'qrbnp'].filter(k => d[k] * s > 0), less = [...'qrbnp'].filter(k => d[k] * s < 0), at = w ? 'у тебя' : 'у меня', n = k => d[k] * s; let text;
  if (!less.length && more.length === 1) { const k = more[0]; text = n(k) === 1 ? `${at} ${end(k, 'лишний', 'лишняя')} ${who(k)}` : k === 'p' ? `${at} ${NUM[n(k)] ?? 'много'} ${n(k) < 5 ? 'лишние пешки' : 'лишних пешек'}` : `${at} больше фигур`; }
  else if (more.length === 1 && less.length === 1 && less[0] === 'p' && n(more[0]) === 1) text = `${at} ${end(more[0], 'лишний', 'лишняя')} ${who(more[0])}, ${w ? 'у меня' : 'у тебя'} за ${end(more[0], 'него', 'неё')} ${n('p') === -1 ? 'пешка' : 'пешки'}`;
  else if (more.length === 1 && less.length === 1 && n(more[0]) === 1 && n(less[0]) === -1) text = `${at} ${who(more[0])} против ${{q: 'ферзя', r: 'ладьи', b: 'слона', n: 'коня', p: 'пешки'}[less[0]]}`;
  else text = men(b, w, 'nbrq').length > men(b, !w, 'nbrq').length ? `${at} больше фигур` : men(b, true, 'nbrq').length === men(b, false, 'nbrq').length && !['r', 'q'].some(k => d[k]) ? `${at} больше пешек` : `${at} фигуры дороже`; return {w, text, sum: Math.abs(sum)};
}
// What is good for a side (w), the weightiest first: [weight, words]
export function assets(b, w, ply = 99) {
  const out = [], a = w ? {mine: 'твой', mineF: 'твоя', whose: 'твои', at: 'у тебя', foe: 'мой', foeF: 'моя', ofFoe: 'моего', foeAt: 'у меня'} : {mine: 'мой', mineF: 'моя', whose: 'мои', at: 'у меня', foe: 'твой', foeF: 'твоя', ofFoe: 'твоего', foeAt: 'у тебя'}, say = (v, t) => out.push([v, t]), K = kingOf(b, !w), up = r => w ? r : 7 - r, heavy = men(b, w, 'qr').length > 0, queen = men(b, w, 'q').length > 0;
  const ring = b.map((_, i) => i).filter(i => i !== K && Math.abs(file(i) - file(K)) < 2 && Math.abs(rank(i) - rank(K)) < 2), hunters = men(b, w, 'nbrq').filter(i => strikes(b, i).some(j => ring.includes(j))).length;
  if (hunters >= 3) say(70, `на ${a.ofFoe} короля смотрят ${NUM[hunters]} ${hunters < 5 ? 'фигуры' : 'фигур'}`);
  const back = w ? 7 : 0; if (rank(K) === back && [3, 4].includes(file(K)) && queen && free(b, file(K)) && heavy) say(60, `${a.foe} король ещё в центре, а линия ${FILES[file(K)]} открыта`);
  if (rank(K) === back && (file(K) > 5 || file(K) < 3) && queen && count(b, w) > 14) { const guard = men(b, !w, 'p').filter(i => Math.abs(file(i) - file(K)) < 2 && Math.abs(rank(i) - rank(K)) <= 2).length; if (guard < 2) say(45, `вокруг ${a.ofFoe} короля мало пешек`); }
  const home = s => [1, 2, 5, 6].filter(f => { const p = b[(s ? 0 : 56) + f]; return p?.w === s && p.k === (f === 1 || f === 6 ? 'n' : 'b'); }).length, h = home(!w), g = home(w); if (ply < 30 && h - g >= 2) say(50, `${a.foeAt} дома ещё ${NUM[h]} лёгкие фигуры, а ${a.at} ${g ? 'только ' : ''}${NUM[g]}`);
  for (const i of men(b, w, 'r')) { const f = file(i); if (up(rank(i)) === 6 && (men(b, !w, 'p').some(j => rank(j) === rank(i)) || up(rank(K)) === 7)) say(46, w ? 'твоя ладья забралась на седьмой ряд' : 'моя ладья забралась к тебе на второй ряд'); else if (ply > 8 && free(b, f) && !men(b, !w, 'rq').some(j => file(j) === f)) say(35, `${a.mineF} ладья держит открытую линию ${FILES[f]}`); }
  for (const i of men(b, w, 'p')) if (up(rank(i)) >= 4 && passed(b, i)) say(10 * up(rank(i)) + (count(b, true) + count(b, false) < 30 ? 15 : -10), `${a.at} проходная на ${name(i)}`);
  for (const i of men(b, !w, 'p')) if (![-1, 1].some(d => pawns(b, !w, file(i) + d).length) && striking(b, i, w).some(j => b[j].k !== 'k')) say(26, `${a.foeF} пешка на ${name(i)} слабая: соседних пешек нет, и защищать её должны фигуры`);
  const c = w ? [27, 28, 35, 36] : [35, 36, 27, 28]; if (b[c[0]]?.k === 'p' && b[c[0]].w === w && b[c[1]]?.k === 'p' && b[c[1]].w === w && !c.slice(2).some(i => b[i]?.k === 'p' && b[i].w !== w)) say(30, `${a.whose} пешки держат центр`);
  for (const i of men(b, w, 'n')) if ([4, 5].includes(up(rank(i))) && file(i) > 0 && file(i) < 7 && secure(b, i, w) && men(b, w, 'p').some(j => strikes(b, j).includes(i))) say(38, `${a.mine} конь стоит на ${name(i)}, и пешкой его не прогнать`);
  if (men(b, w, 'b').length === 2 && men(b, !w, 'b').length < 2) say(16, `${a.at} два слона, они видят и белые поля, и чёрные`);
  const room = s => men(b, s, 'nbrq').reduce((n, i) => n + strikes(b, i).filter(j => b[j]?.w !== s).length, 0), r = room(w), q = room(!w); if (r - q >= 12 && r >= 1.5 * q) say(24, `${w ? 'твоим' : 'моим'} фигурам намного просторнее`);
  if (ply > 18) for (const i of men(b, !w, 'b')) if (strikes(b, i).filter(j => b[j]?.w === !w && b[j].k === 'p').length > 1 && !strikes(b, i).some(j => !b[j])) say(22, `${a.foe} слон на ${name(i)} заперт своими пешками`);
  const seen = new Set(); return out.sort((x, y) => y[0] - x[0]).filter(([, t]) => { const k = t.replace(/( на [a-h]\d| линию [a-h]).*/, ''); return !seen.has(k) && seen.add(k); });
}
const flip = l => l && {cp: l.cp === null ? null : -l.cp, mate: l.mate === null ? null : -l.mate, pv: l.pv};

// First page: who stands better.
function standing(b, line, second, last, ply) {
  if (line.mate !== null) return line.mate > 3 ? `Ты выигрываешь: я вижу мат в ${line.mate} ${line.mate < 5 ? 'хода' : 'ходов'}.` : line.mate > 0 ? 'Ты выигрываешь: мат уже на доске, его надо только найти.' : 'У тебя совсем плохо: я вижу мат. Держись как можно дольше, я тоже ошибаюсь.';
  let c = b; for (const w of line.pv.slice(0, 6)) { if (!c[sq(w.slice(2))]) break; c = play(c, w); }       // the exchange that is already going on is counted to its end
  const cp = line.cp, w = cp >= 0, n = Math.abs(cp), now = material(c), then = material(last), m = now && then && now.w === then.w ? (then.sum < now.sum ? then : now) : null, later = m === now && c !== b && material(b)?.text !== m?.text ? 'после размена ' : '', out = [], only = w && second && second.mate === null && chance(line) - chance(second) >= 12, bare = x => later || x.text === '' ? x.text : x.text.replace(/^у (тебя|меня) /, '');
  if (n < 35) { out.push('Примерно поровну.'); const a = assets(b, true, ply)[0], z = assets(b, false, ply)[0]; if (m) out.push(`${Up(later + m.text)}, но ${m.w ? 'мне' : 'тебе'} есть чем ответить.`); else if (a && z) out.push(`${Up(a[1])}. Зато ${z[1]}.`); else if (a || z) out.push(`${Up((a ?? z)[1])}. Но одного этого мало.`); return out.join(' '); }
  const at = w ? 'У тебя' : 'У меня'; out.push(n < 90 ? `${at} чуть лучше.` : n < 200 ? `${at} заметно лучше.` : n < 500 ? `${at} большой перевес.` : w ? 'Ты выигрываешь.' : 'Я выигрываю.'); const good = assets(b, w, ply).filter(x => x[0] >= 20);
  if (m && m.w === w && (m.sum > 1 || n < 200)) { out.push(`${Up(later + bare(m))}.`); if (good[0]?.[0] >= 45) out.push(`И ${good[0][1]}.`); }
  else if (only) out.push('Но всё держится на одном ходе. Его надо найти.'); else { if (good.length) out.push(`${Up(good[0][1])}.`); if (good.length > 1 && out.join(' ').length + good[1][1].length < 120) out.push(`И ${good[1][1]}.`); if (!good.length) out.push('Одной причины нет, перевес набрался из мелочей.'); if (m && m.w !== w) out.push(`Хотя ${m.text}.`); }
  return out.join(' ');
}
// Second page: what he would do if it were his move. idle: his best line then.
function danger(b, line, idle) {
  if (checked(b, true)) return {text: 'Тебе шах. Сначала ответь на него, остальное подождёт.'}; if (!idle) return null; const w = idle.pv[0], me = b[sq(w)], hit = b[sq(w.slice(2))], loss = chance(line) - chance(flip(idle)); if (!me) return null;
  if (idle.mate > 0) return {wire: w, text: idle.mate === 1 ? `Я грожу матом: ${step(b, w)}. Это нельзя пропустить.` : `Я грожу матом. Начну так: ${step(b, w)}.`};
  if (hit && trade(b, w) > 0 && loss >= 6) return {wire: w, text: `Я грожу взять ${your(hit.k)} ${whom(hit.k)} на ${w.slice(2, 4)} ${by(me.k)}.`}; const b1 = play(b, w), two = fork(b1, sq(w.slice(2)));
  if (two && !gain(b1, sq(w.slice(2)), true) && loss >= 6) return {wire: w, text: `Я грожу двойным ударом: ${step(b, w)}. Под боем сразу ${who(b1[two[0]].k)} и ${who(b1[two[1]].k)}.`};
  if (loss >= 18) return {wire: w, text: `Я хочу сыграть так: ${step(b, w)}. Если это пропустить, тебе станет трудно.`}; return {text: 'Прямой угрозы у меня нет. Есть время на свой план.'};
}
const alive = (b, w) => { const p = b[sq(w)], hit = b[sq(w.slice(2))]; if (!p || p.w) return false; if (hit) return hit.w && trade(b, w) > 0; const c = play(b, w), to = sq(w.slice(2)); return !!fork(c, to) && !gain(c, to, true); };
// Why the best move is good, the weightiest first
function purpose(b, line, last, threat, ply) {
  const w = line.pv[0], from = sq(w), to = sq(w.slice(2, 4)), p = b[from], hit = b[to], b1 = play(b, w), out = [], say = (v, t) => out.push([v, t]), lead = count(b, true) - count(b, false), t = hit ? trade(b, w) : 0, He = end(p.k, 'он', 'она'), first = !men(b, true, 'nb').length;
  if (line.mate > 0) return [line.mate === 1 ? 'Это мат.' : `Мат в ${line.mate} ${line.mate < 5 ? 'хода' : 'ходов'}.`]; if (w[4]) return [w[4] === 'q' ? 'Пешка становится ферзём.' : `Здесь нужнее ${who(w[4])}, а не ферзь.`];
  if (hit) { if (!striking(b, to, false).length) say(95, `${Up(whom(hit.k))} на ${name(to)} никто не держит.`); else if (t > 0) say(92, VALUE[hit.k] > VALUE[p.k] ? `Отдаёшь ${whom(p.k)}, забираешь ${whom(hit.k)}.` : `Так ты выигрываешь ${whom(hit.k)}.`); else if (t === 0 && lead >= 2) say(60, 'Размен тебе на руку: у тебя больше фигур.'); else if (t < 0 && line.cp > 50) say(90, 'Это жертва, но она окупается.'); }
  const at = i => i === from ? to : i, left = loose(b1, true), risk = loose(b, true).find(x => !left.some(y => y.i === at(x.i))); if (risk) say(hit && b[risk.i].k === 'p' ? 30 : 85, risk.i === from ? `Уводишь ${whom(p.k)} из-под боя.` : `Спасаешь ${whom(b[risk.i].k)} на ${name(risk.i)}.`);
  const two = fork(b1, to), safe = !gain(b1, to, false); let hunted; if (two && safe) say(88, `${Up(who(p.k))} бьёт сразу ${whom(b1[two[0]].k)} и ${whom(b1[two[1]].k)}.`); else if (safe) { const j = prey(b1, to).find(j => b1[j].k !== 'k' && !strikes(b, from).includes(j)); if (j !== undefined) hunted = j; if (j !== undefined) say(62, `${Up(who(p.k))} нападает на ${my(b1[j].k)} ${whom(b1[j].k)} на ${name(j)}.`); }
  if (checked(b1, false)) say(40, 'Это шах, и мне придётся отвечать.');
  if (p.k === 'k' && Math.abs(from - to) === 2) say(80, 'Король прячется, а ладья выходит в игру.');
  if (threat?.wire && alive(b, threat.wire) && !alive(b1, threat.wire)) say(75, 'Так моя угроза пропадает.');
  const f = file(from); if (p.k === 'p' && last && pawns(b, true, f).length && !pawns(last, true, f).length) { const r = men(b, true, 'rq').filter(i => file(i) === f && i < from), q = men(b, false, 'q').some(i => file(i) === f), who_ = r.find(i => b[i].k === 'r') ?? r[0]; if (r.length) say(70, `Это вскрывает линию ${FILES[f]}. ${q && b[who_].k === 'q' ? 'Там ферзи стоят друг напротив друга' : `Там ${end(b[who_].k, 'твой', 'твоя')} ${who(b[who_].k)}${q ? ', а напротив мой ферзь' : ''}`}.`); }
  if (p.k === 'r' && free(b, file(to)) && f !== file(to)) say(55, 'Ладья встаёт на открытую линию.');
  if (p.k === 'p' && passed(b, from) && rank(to) >= 3) say(58, rank(to) > 4 ? 'Проходная идёт вперёд, и до ферзя ей уже близко.' : 'Проходная идёт вперёд.');
  if (p.k === 'n' && rank(to) > 3 && secure(b1, to, true) && striking(b1, to, true).some(i => b1[i].k === 'p')) say(57, 'Оттуда коня не прогнать пешкой.');
  if ((p.k === 'n' || p.k === 'b') && from < 8 && ply < 30) say(50, `${Up(who(p.k))} выходит в игру.`);
  if (p.k === 'p' && !hit && ply < 24 && [27, 28, 35, 36].includes(to)) say(52, 'Пешка занимает центр.');
  if (p.k === 'p' && ply < 24) { const o = men(b, true, 'b').find(i => i < 16 && strikes(b1, i).length - strikes(b, i).length >= 3); if (o !== undefined) say(44, 'Открывается дорога слону.'); }
  const K = kingOf(b, false), mine = kingOf(b, true); if (p.k === 'p' && !hit && rank(to) >= 3 && rank(K) === 7 && Math.abs(file(K) - f) < 2 && file(K) !== 4 && file(K) !== 3 && Math.abs(file(mine) - f) > 1) say(48, 'Пешка идёт к моему королю.');
  if (p.k === 'p' && !hit) for (const j of strikes(b1, to)) { if (b1[j] || striking(b, j, true).some(i => b[i].k === 'p')) continue; const guest = men(b, false, 'nb').find(i => strikes(b, i).includes(j) && rank(j) < 4); if (guest !== undefined) { say(42, `Теперь ${end(b[guest].k, 'мой', 'моя')} ${who(b[guest].k)} не сядет на ${name(j)}.`); break; } }
  const weak = p.k !== 'p' && safe ? strikes(b1, to).find(j => b1[j]?.k === 'p' && !b1[j].w && ![-1, 1].some(d => pawns(b1, false, file(j) + d).length) && !strikes(b, from).includes(j)) : undefined; if (weak !== undefined && weak !== hunted) say(43, `${Up(who(p.k))} давит на мою слабую пешку на ${name(weak)}.`);
  if (p.k === 'k' && Math.abs(from - to) !== 2 && first && !checked(b, true)) say(36, 'Фигур осталось мало, и король тоже боец.');
  if ('nbrq'.includes(p.k) && safe && strikes(b1, to).length - strikes(b, from).length >= 4) say(34, `Оттуда ${He} видит больше полей.`);
  if (p.k === 'p' && !hit && ply < 30) { const j = strikes(b1, to).find(j => b1[j]?.k === 'p' && b1[j].w && [27, 28, 35, 36].includes(j) && !striking(b, j, true).some(i => b[i].k === 'p')); if (j !== undefined) say(41, `Пешка на ${name(j)} получает опору.`); }
  if (safe && p.k !== 'k') { const more = strikes(b1, to).filter(j => b1[j] && !b1[j].w && b1[j].k !== 'k' && !strikes(b, from).includes(j) && prey(b1, to)[0] !== j).sort((x, y) => striking(b1, y, true).length - striking(b1, y, false).length - striking(b1, x, true).length + striking(b1, x, false).length || VALUE[b1[y].k] - VALUE[b1[x].k])[0]; if (more !== undefined) say(32, `${Up(who(p.k))} теперь смотрит на ${my(b1[more].k)} ${whom(b1[more].k)} на ${name(more)}.`); }
  if (p.k === 'p' && line.pv[2]?.slice(2, 4) === w.slice(0, 2) && b[sq(line.pv[2])]?.k === 'b') say(47, `Пешка освобождает слону место на ${w.slice(0, 2)}.`);
  if (p.k === 'r' && file(to) !== f) { const j = men(b1, false, 'qk').find(j => file(j) === file(to)); if (j !== undefined) say(33, `Ладья встаёт напротив ${b1[j].k === 'q' ? 'моего ферзя' : 'моего короля'}.`); }
  if (hit && t === 0 && lead < 2) say(20, hit.k === 'p' && p.k === 'p' ? 'Это размен пешек.' : 'Это размен.');
  out.sort((x, y) => y[0] - x[0]); return out.slice(0, out[0]?.[1].length > 60 ? 1 : 2).map(x => x[1]);
}
// How much of the line to show: to a quiet place, not in the middle of an exchange.
export function cut(b, line) {
  const pv = line.pv, B = [b]; for (const w of pv) { if (!B.at(-1)[sq(w)]) break; B.push(play(B.at(-1), w)); } const most = Math.min(pv.length, B.length - 1); if (line.mate > 0 && line.mate <= 4 && most >= 2 * line.mate - 1) return 2 * line.mate - 1;
  const calm = n => { const w = pv[n - 1], to = sq(w.slice(2)); return pv[n] ? !B[n][sq(pv[n].slice(2))] : !gain(B[n], to, n % 2 === 0); }, still = n => !(loose(B[n], n % 2 === 1)[0]?.g >= 2), hits = n => pv.slice(0, n).filter((w, i) => B[i][sq(w.slice(2))]).length; const queen = pv.findIndex(w => w[4]) + 1, top = queen ? Math.min(most, queen) : most;
  const fits = n => n <= top && n + hits(n) <= 11 && calm(n), order = [5, 6, 7, 4, 3, 2, 1]; return order.find(n => fits(n) && still(n)) ?? order.find(fits) ?? Math.min(top, 3);
}
// fen: the player is to move. lines: the engine's best lines, idle: Yup's best line if the player passed (null in check)
export function study(fen, lines, idle, ply) {
  const b = read(fen), line = lines[0], n = cut(b, line), show = line.pv.slice(0, n), B = [b]; for (const w of show) B.push(play(B.at(-1), w)); const last = B.at(-1), threat = danger(b, line, idle), why = purpose(b, line, last, threat, ply), pages = [standing(b, line, lines[1], last, ply)]; if (threat) pages.push(threat.text);
  pages.push(`Сыграй так: ${step(b, show[0])}. ${why.length ? why.join(' ') : show[2] && !B[2][sq(show[2].slice(2))] ? `Следующим по плану идёт ${step(B[2], show[2])}. Лучше покажу.` : 'Коротко не объясню, лучше покажу.'}`);
  const says = show.map((w, i) => { const you = i % 2 === 0, to = w.slice(2, 4), back = i && B[i][sq(to)] && B[i - 1][sq(to)] && show[i - 1].slice(2, 4) === to, chk = checked(B[i + 1], !you), mate = line.mate > 0 && i === 2 * line.mate - 2; return `${you ? 'Ты' : 'Я'}: ${step(B[i], w)}.${back ? you ? ' Забираешь обратно.' : ' Забираю обратно.' : ''}${mate ? ' Мат.' : chk ? ' Шах.' : ''}`; });
  const out = [], was = count(b, true) - count(b, false), now = count(last, true) - count(last, false), traded = show.some((w, i) => B[i][sq(w.slice(2))]); if (line.mate > 0 && n === 2 * line.mate - 1) out.push('Вот и мат.'); else {
    const d = Math.abs(now - was), won = {1: 'пешку', 2: 'две пешки', 3: 'фигуру', 4: 'фигуру и пешку', 5: 'ладью', 6: 'две фигуры', 9: 'ферзя'}[d]; if (now !== was) { if (now > was ? line.cp > -35 : line.cp < 35 && line.cp !== null) out.push(now > was ? won ? `В итоге ты ${was < 0 ? 'отыгрываешь' : 'выигрываешь'} ${won}.` : 'В итоге у тебя становится больше фигур.' : won ? `В итоге я ${was > 0 ? 'отыгрываю' : 'выигрываю'} ${won}, но остальное ещё хуже.` : 'Кое-что я заберу, но остальное ещё хуже.'); } else if (traded) out.push('Разменялись поровну.');
    const old = new Set([...assets(b, true, ply)].map(x => x[1])), fresh = assets(last, true, ply + n).find(x => x[0] >= 22 && !old.has(x[1])); if (fresh) out.push(`${out.length ? 'И' : 'Смотри:'} ${fresh[1]}.`); if (!out.length) out.push('Вот такой план. Мой ответ может быть и другим.'); }
  const o = lines.find(l => l.pv[0] !== line.pv[0]); if (o && line.mate === null && o.mate === null && line.cp - o.cp <= 20) out.push(`Почти так же хорошо: ${step(b, o.pv[0])}.`);
  return {pages, line: show, says, end: out.join(' ')};
}

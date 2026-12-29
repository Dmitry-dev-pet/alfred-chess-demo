// Yup, the opponent. He plays what people have played before him, and says so;
// when that memory ends he plays on alone, with a weakened engine.
// Nothing here owns the game: Esca checks every move that comes out of this file.

const UCI = /^[a-h][1-8][a-h][1-8][qrbn]?$/;
const BOOK = 'https://explorer.lichess.ovh/masters';

// ---------- memory: games of strong players, read from the open Lichess explorer

const cache = new Map();
export async function recall(moves, {fetcher = fetch, timeout = 6000} = {}) {
  const key = moves.join(',');
  if (cache.has(key)) return cache.get(key);
  const url = `${BOOK}?${new URLSearchParams({play: key, moves: '12', topGames: '0'})}`;
  const response = await fetcher(url, {signal: AbortSignal.timeout(timeout), referrerPolicy: 'no-referrer', credentials: 'omit'});
  if (!response.ok) throw Error('memory ' + response.status);
  const data = await response.json();
  const sum = x => {
    const n = x.white + x.draws + x.black;
    if (!Number.isSafeInteger(n) || n < 0) throw Error('memory format');
    return n;
  };
  const known = {
    count: sum(data),
    moves: data.moves.filter(m => UCI.test(m.uci)).map(m => ({uci: m.uci, count: sum(m)})),
  };
  cache.set(key, known);
  return known;
}

// A remembered move, the more often played the more likely.
export function pickRemembered(known, legal, random = Math.random) {
  const usable = known.moves.map(m => ({...m, uci: legal.find(l => l.uci === m.uci || l.wire === m.uci)?.uci}))
    .filter(m => m.uci && m.count > 0);
  let ticket = random() * usable.reduce((n, m) => n + m.count, 0);
  for (const move of usable) { ticket -= move.count; if (ticket < 0) return move.uci; }
  return usable.at(-1)?.uci ?? null;
}

// Legal's trap: White leaves the queen on d1 to the bishop. It counts only if
// taking her really ends in the mate that Saint Brie got.
export function legalTrap(analyze, moves) {
  if (!moves.at(-1)?.endsWith('e5')) return null;
  let line = [...moves];
  for (const step of ['d1', 'f7', 'e7', 'd5']) {
    const position = analyze(line);
    if (position.outcome !== null) return null;
    const wanted = step === 'd1' ? ['g4d1', 'h5d1'] : step === 'f7' ? ['c4f7'] : step === 'e7' ? ['e8e7'] : ['c3d5'];
    const move = position.legal_moves.find(m => wanted.includes(m));
    if (!move) return null;
    line.push(move);
  }
  return analyze(line).outcome?.startsWith('Checkmate') ? {avoid: line[moves.length]} : null;
}

// ---------- thinking alone

// One worker per turn. `value` is always from White's side, in pawns.
export async function openEngine(makeWorker, timeout = 15000) {
  const worker = makeWorker();
  let waiter = null, dead = null, score = null;
  const fail = error => { dead = error; const w = waiter; waiter = null; w?.reject(error); };
  worker.addEventListener('error', () => fail(Error('Юп не может думать: движок недоступен')));
  worker.addEventListener('message', event => {
    for (const line of String(event.data).split(/\r?\n/)) {
      const m = line.match(/ multipv 1 score (cp|mate) (-?\d+)/) || line.match(/ score (cp|mate) (-?\d+)/);
      if (m && !/ multipv [2-9]/.test(line)) score = m[1] === 'mate' ? (m[2].startsWith('-') || m[2] === '0' ? -100 : 100) : Number(m[2]) / 100;
      if (waiter && line.startsWith(waiter.start)) { const w = waiter; waiter = null; w.resolve(line); }
    }
  });
  const ask = (command, start) => new Promise((resolve, reject) => {
    if (dead) return reject(dead);
    const timer = setTimeout(() => { waiter = null; reject(Error('Юп задумался слишком надолго')); }, timeout);
    waiter = {start, resolve: x => { clearTimeout(timer); resolve(x); }, reject: e => { clearTimeout(timer); reject(e); }};
    worker.postMessage(command);
  });
  const search = async (wire, {skill = 20, only = null, movetime = 200} = {}) => {
    if (wire.some(m => !UCI.test(m))) throw Error('Invalid engine arguments');
    worker.postMessage('setoption name Skill Level value ' + skill);
    worker.postMessage('position startpos' + (wire.length ? ' moves ' + wire.join(' ') : ''));
    score = null;
    const best = (await ask(`go movetime ${movetime}` + (only ? ' searchmoves ' + only.join(' ') : ''), 'bestmove ')).split(/\s+/)[1];
    if (!UCI.test(best)) throw Error('Юп не нашёл хода');
    return {best, value: score === null ? null : score * (wire.length % 2 ? -1 : 1)};
  };
  try { await ask('uci', 'uciok'); await ask('isready', 'readyok'); } catch (error) { worker.terminate(); throw error; }
  return {search, close: () => worker.terminate()};
}

// ---------- words

const COUNT = ['', 'один', 'два', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять', 'десять', 'одиннадцать',
  'двенадцать', 'тринадцать', 'четырнадцать', 'пятнадцать', 'шестнадцать', 'семнадцать', 'восемнадцать', 'девятнадцать'];
const TENS = ['', '', 'двадцать', 'тридцать', 'сорок', 'пятьдесят', 'шестьдесят', 'семьдесят', 'восемьдесят', 'девяносто'];
const ORDER = ['', 'Первый', 'Второй', 'Третий', 'Четвёртый', 'Пятый', 'Шестой', 'Седьмой', 'Восьмой', 'Девятый', 'Десятый',
  'Одиннадцатый', 'Двенадцатый', 'Тринадцатый', 'Четырнадцатый', 'Пятнадцатый'];
export function words(n) {
  if (n > 99) return String(n);
  const text = n < 20 ? COUNT[n] : TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + COUNT[n % 10] : '');
  return text[0].toUpperCase() + text.slice(1);
}
export function plural(n, one, few, many) {
  const a = n % 10, b = n % 100;
  return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many;
}
export const LINES = {
  crowd: 'Здесь ещё людно.',
  few: n => n === 1 ? 'Одна партия. Дальше её почти не слышно.' : `${words(n)} партии. Дальше мы их почти не слышим.`,
  trap: 'Один человек его взял. Сен-Бри, против Легаля. Через два хода ему поставили мат.',
  thanks: 'Спасибо, Сен-Бри.',
  alone: 'Всё. Больше никого не помню. Дальше только ты и я.',
  silent: 'Память молчит. Придётся самому.',
  mistake: 'Это я придумал сам. Видно, да?',
};

// ---------- what he knows about this game; saved with it

export const fresh = () => ({v: 1, seen: [], said: [], alone: null, silent: false, trap: null, aloneValue: null, own: null, bad: 0});
export function checked(y) {
  const number = x => x === null || Number.isFinite(x);
  if (!y || y.v !== 1 || !Array.isArray(y.seen) || y.seen.length > 512 || !y.seen.every(number) || !Array.isArray(y.said) || y.said.length > 40 ||
      !y.said.every(s => s && Number.isSafeInteger(s.ply) && typeof s.key === 'string' && typeof s.text === 'string' && s.text.length < 400) ||
      typeof y.silent !== 'boolean' || ![y.alone, y.trap, y.aloneValue, y.own, y.bad].every(number)) throw Error('Invalid stored opponent');
  return y;
}
export const has = (y, key) => y.said.some(s => s.key === key);
export const say = (y, key, ply, text = LINES[key]) => { if (!has(y, key)) y.said.push({key, ply, text}); };

// The last word. Every number in it is counted from the game that was played.
export function farewell(y, plies, winner) {
  const total = Math.ceil(plies / 2);
  if (!total) return null;
  const parts = [`${words(total)} ${plural(total, 'ход', 'хода', 'ходов')}.`];
  if (y.silent) parts.push('Чьи они, я сегодня не вспомнил.');
  else {
    let common = 0;
    for (let ply = 0; ply < plies; ply += 2) if (y.seen[ply] > 0) common++;
    const borrowed = y.trap !== null && !(y.seen[y.trap - 1] > 0) ? 1 : 0, yours = total - common - borrowed;
    if (common) parts.push(`${words(common)} ${plural(common, 'был общий', 'были общие', 'были общие')}.`);
    if (borrowed) parts.push(`${ORDER[(y.trap + 1) / 2] ?? 'Ещё один'} ты взял у Легаля.`);
    if (yours) parts.push(`${words(yours)} ${plural(yours, 'твой', 'твои', 'твои')}.`);
  }
  // "I held while I remembered" is said only when it is true.
  if (winner === 'w' && y.alone !== null && !y.silent && y.aloneValue !== null && y.aloneValue < 3) parts.push('Пока помнил, я держался.');
  if (winner === 'b' && y.alone !== null && !y.silent) parts.push('А один я, оказывается, тоже могу.');
  return parts.join(' ');
}

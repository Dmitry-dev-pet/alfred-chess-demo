// One engine for the whole game: Yup thinks with it, and the trainer in him checks the player's moves with it.
const UCI = /^[a-h][1-8][a-h][1-8][qrbn]?$/;
const single = lines => lines.filter((l, i) => l && lines.findIndex(m => m?.pv[0] === l.pv[0]) === i);       // cut short, the engine can name one move twice
export class Mind {
  constructor(make, timeout = 15000) {
    this.dead = null; this.turn = Promise.resolve(); this.timeout = timeout; this.waiting = 0; this.easy = false; this.worker = make(); this.worker.addEventListener('error', () => this.fail(Error('Юп не может думать: движок недоступен')));
    this.worker.addEventListener('message', e => { for (const line of String(e.data).split(/\r?\n/)) { this.line?.(line); if (this.wait && line.startsWith(this.wait.start)) { const w = this.wait; this.wait = null; w.resolve(line); } } }); this.ready = this.ask('uci', 'uciok').then(() => this.ask('isready', 'readyok')); this.ready.catch(() => {});
  }
  fail(error) { this.dead = error; const w = this.wait; this.wait = null; w?.reject(error); }
  ask(command, start) { return new Promise((resolve, reject) => { if (this.dead) return reject(this.dead); const timer = setTimeout(() => this.fail(Error('Юп задумался слишком надолго')), this.timeout); this.wait = {start, resolve: x => { clearTimeout(timer); resolve(x); }, reject: e => { clearTimeout(timer); reject(e); }}; this.worker.postMessage(command); }); }
  // {best, lines: [{cp, mate, pv}], depth}, from the side that is to move. One search after another; an easy one gives way at once.
  search(wire, options = {}) { this.waiting++; this.rest(); const next = this.turn.then(() => { this.waiting--; return this.run(wire, options); }); this.turn = next.catch(() => {}); return next; }
  rest() { if (this.easy) { this.easy = false; this.worker.postMessage('stop'); } }
  // seen(lines, depth): after every finished depth
  async run(wire, {fen = null, lines = 1, movetime = 300, skill = 20, only = null, easy = false, seen = null}) {
    await this.ready; if (easy && this.waiting) return null; if (wire.some(m => !UCI.test(m)) || only?.some(m => !UCI.test(m))) throw Error('Invalid engine arguments');
    this.worker.postMessage('setoption name Skill Level value ' + skill); this.worker.postMessage('setoption name MultiPV value ' + lines); this.worker.postMessage((fen ? 'position fen ' + fen : 'position startpos') + (wire.length ? ' moves ' + wire.join(' ') : '')); const out = []; let depth = 0;
    this.line = t => { const m = t.match(/ score (cp|mate) (-?\d+)(?! (?:upper|lower)bound).* pv (.+)/); if (!m || / (upper|lower)bound /.test(t)) return; const i = (Number(t.match(/ multipv (\d+)/)?.[1]) || 1) - 1; if (!i && depth) seen?.(single(out), depth); if (!i) depth = Number(t.match(/ depth (\d+)/)?.[1]) || depth; out[i] = {cp: m[1] === 'cp' ? Number(m[2]) : null, mate: m[1] === 'mate' ? Number(m[2]) : null, pv: m[3].trim().split(' ')}; };
    this.easy = easy; const said = this.ask(`go movetime ${movetime}` + (only ? ' searchmoves ' + only.join(' ') : ''), 'bestmove '); const best = (await said).split(/\s+/)[1]; this.line = null; this.easy = false; if (!UCI.test(best)) throw Error('Юп не нашёл хода'); return {best, lines: single(out), depth};
  }
  close() { this.dead ??= Error('closed'); this.worker.terminate(); }
}

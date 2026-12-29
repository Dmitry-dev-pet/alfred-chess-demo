// One engine for the whole game: Yup thinks with it, and the trainer in him checks the player's moves with it.
const UCI = /^[a-h][1-8][a-h][1-8][qrbn]?$/;
export class Mind {
  constructor(make, timeout = 15000) {
    this.dead = null; this.turn = Promise.resolve(); this.timeout = timeout; this.worker = make(); this.worker.addEventListener('error', () => this.fail(Error('Юп не может думать: движок недоступен')));
    this.worker.addEventListener('message', e => { for (const line of String(e.data).split(/\r?\n/)) { this.line?.(line); if (this.wait && line.startsWith(this.wait.start)) { const w = this.wait; this.wait = null; w.resolve(line); } } }); this.ready = this.ask('uci', 'uciok').then(() => this.ask('isready', 'readyok')); this.ready.catch(() => {});
  }
  fail(error) { this.dead = error; const w = this.wait; this.wait = null; w?.reject(error); }
  ask(command, start) { return new Promise((resolve, reject) => { if (this.dead) return reject(this.dead); const timer = setTimeout(() => this.fail(Error('Юп задумался слишком надолго')), this.timeout); this.wait = {start, resolve: x => { clearTimeout(timer); resolve(x); }, reject: e => { clearTimeout(timer); reject(e); }}; this.worker.postMessage(command); }); }
  // {best, lines: [{cp, mate, pv}]}, from the side that is to move. One search after another.
  search(wire, options = {}) { const next = this.turn.then(() => this.run(wire, options)); this.turn = next.catch(() => {}); return next; }
  async run(wire, {fen = null, lines = 1, movetime = 300, skill = 20, only = null}) {
    await this.ready; if (wire.some(m => !UCI.test(m)) || only?.some(m => !UCI.test(m))) throw Error('Invalid engine arguments');
    this.worker.postMessage('setoption name Skill Level value ' + skill); this.worker.postMessage('setoption name MultiPV value ' + lines); this.worker.postMessage((fen ? 'position fen ' + fen : 'position startpos') + (wire.length ? ' moves ' + wire.join(' ') : '')); const out = [];
    this.line = t => { const m = t.match(/ score (cp|mate) (-?\d+)(?! (?:upper|lower)bound).* pv (.+)/); if (!m || / (upper|lower)bound /.test(t)) return; out[(Number(t.match(/ multipv (\d+)/)?.[1]) || 1) - 1] = {cp: m[1] === 'cp' ? Number(m[2]) : null, mate: m[1] === 'mate' ? Number(m[2]) : null, pv: m[3].trim().split(' ')}; };
    const best = (await this.ask(`go movetime ${movetime}` + (only ? ' searchmoves ' + only.join(' ') : ''), 'bestmove ')).split(/\s+/)[1]; this.line = null; if (!UCI.test(best)) throw Error('Юп не нашёл хода'); return {best, lines: out.filter(Boolean)};
  }
  close() { this.dead ??= Error('closed'); this.worker.terminate(); }
}

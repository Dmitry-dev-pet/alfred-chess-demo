// The flat board: the same pieces as on the stone table, seen from straight above. It follows them; it knows no rules.
const NS = 'http://www.w3.org/2000/svg', FILES = 'abcdefgh', C = 40, make = (name, attrs = {}, into = null) => { const e = document.createElementNS(NS, name); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); into?.append(e); return e; };
const corner = s => [FILES.indexOf(s[0]) * C, (8 - s[1]) * C], NAMES = {p: 'пешка', r: 'ладья', n: 'конь', b: 'слон', q: 'ферзь', k: 'король'};

// ask: {can(square): may this piece go, goes(from, to), pick(square or null), chosen(): the chosen square}
export async function openFlat(svg, spot, {cell, boardY, still}, ask) {
  const r = await fetch('../vendor/cm-chessboard/assets/pieces/standard.svg'); if (!r.ok) throw Error('Не загрузился файл ' + r.url);
  const sprite = new DOMParser().parseFromString(await r.text(), 'image/svg+xml'), defs = make('defs', {}, svg); for (const c of 'wb') for (const k of 'kqrbnp') defs.append(document.importNode(sprite.getElementById(c + k), true));
  svg.setAttribute('viewBox', '0 0 320 320'); const squares = make('g', {}, svg), names = make('g', {class: 'names'}, svg), signs = make('g', {}, svg), men = make('g', {}, svg), over = make('g', {}, svg);
  for (let i = 0; i < 64; i++) make('rect', {x: i % 8 * C, y: (i >> 3) * C, width: C, height: C, class: (i % 8 + (i >> 3)) % 2 ? 'dark' : 'light'}, squares);
  for (let i = 0; i < 8; i++) { make('text', {x: 2, y: i * C + 9, class: i % 2 ? 'on-dark' : 'on-light'}, names).textContent = 8 - i; make('text', {x: i * C + 38, y: 317, 'text-anchor': 'end', class: i % 2 ? 'on-light' : 'on-dark'}, names).textContent = FILES[i]; }
  const shown = new Map(); let drawn = '', drag = null, cursor = null;

  // pieces as in the game: ahead: the player has moved it here already, his hand will bring the wooden one; leaving: it is being taken away
  function draw(pieces, marks, arrow, dt) {
    const ids = new Set(); for (const p of pieces) {
      ids.add(p.id); let m = shown.get(p.id); const seen = p.ahead ? !!p.at : Math.abs(p.x) < cell * 4 && Math.abs(p.y - boardY) < cell * 4 && (p.z < .002 || !!p.at && !p.leaving), held = drag?.on && drag.from === p.at;
      if (!m) { if (!seen) continue; m = {e: make('use', {}, men), x: null, code: '', put: ''}; shown.set(p.id, m); }
      const code = (p.white ? 'w' : 'b') + p.kind; if (m.code !== code) { m.code = code; m.e.setAttribute('href', '#' + code); }
      if (m.seen !== seen) { m.seen = seen; m.e.style.opacity = seen ? 1 : 0; if (seen && !m.lay) m.x = null; } m.lay = seen; if (!seen) continue;
      const [x, y] = held ? [drag.x - C / 2, drag.y - C / 2] : p.ahead ? corner(p.at) : [(p.x / cell + 3.5) * C, (3.5 - (p.y - boardY) / cell) * C], near = m.x === null || held || still ? 1 : 1 - Math.exp(-dt / .055);
      if (Math.hypot(x - (m.x ?? x), y - (m.y ?? y)) > 4 && men.lastChild !== m.e) men.append(m.e); m.x = m.x === null ? x : m.x + (x - m.x) * near; m.y = near === 1 ? y : m.y + (y - m.y) * near;
      const put = held ? `translate(${(m.x - 9).toFixed(1)} ${(m.y - 22).toFixed(1)}) scale(1.45)` : `translate(${m.x.toFixed(1)} ${m.y.toFixed(1)})`; if (put !== m.put) m.e.setAttribute('transform', m.put = put);
    }
    for (const [id, m] of shown) if (!ids.has(id)) { m.e.remove(); shown.delete(id); }
    const under = drag?.on ? drag.over : null, now = [...marks].join('') + arrow + under + cursor; if (now === drawn) return; drawn = now; signs.replaceChildren(); over.replaceChildren();
    marks.forEach((v, i) => { if (!v) return; const x = i % 8 * C, y = (7 - (i >> 3)) * C; if (v === 3 || v === 1) make('rect', {x, y, width: C, height: C, class: v === 3 ? 'last' : 'chosen'}, signs); else if (v === 2) make('circle', {cx: x + 20, cy: y + 20, r: 6.5, class: 'may'}, signs); else make('circle', {cx: x + 20, cy: y + 20, r: 17, class: 'take'}, signs); });
    if (under) { const [x, y] = corner(under); make('rect', {x: x + 1.5, y: y + 1.5, width: 37, height: 37, class: 'under'}, over); } if (cursor) { const [x, y] = corner(cursor); make('rect', {x: x + 1.5, y: y + 1.5, width: 37, height: 37, class: 'cursor'}, over); }
    if (arrow) { const [a, b] = [corner(arrow.slice(0, 2)), corner(arrow.slice(2, 4))].map(q => q.map(v => v + 20)), l = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], at = (d, w) => `${(a[0] + u[0] * d - u[1] * w).toFixed(1)} ${(a[1] + u[1] * d + u[0] * w).toFixed(1)}`; make('path', {class: 'arrow', d: `M${at(9, 3.4)}L${at(l - 13, 3.4)}L${at(l - 13, 9)}L${at(l + 2, 0)}L${at(l - 13, -9)}L${at(l - 13, -3.4)}L${at(9, -3.4)}Z`}, over); }
  }

  const where = e => { const r = svg.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 320, (e.clientY - r.top) / r.height * 320]; }, name = (x, y) => x >= 0 && y >= 0 && x < 320 && y < 320 ? FILES[Math.floor(x / C)] + (8 - Math.floor(y / C)) : null;
  svg.addEventListener('pointerdown', e => { if (!e.isPrimary || e.button) return; const [x, y] = where(e), s = name(x, y); cursor = null; drag = {id: e.pointerId, from: s, x, y, x0: e.clientX, y0: e.clientY, on: false, can: !!s && ask.can(s)}; svg.setPointerCapture(e.pointerId); });
  svg.addEventListener('pointermove', e => { if (drag?.id !== e.pointerId || !drag.can) return; [drag.x, drag.y] = where(e); if (!drag.on && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 8 && ask.can(drag.from)) { drag.on = true; if (ask.chosen() !== drag.from) ask.pick(drag.from); } const s = name(drag.x, drag.y); drag.over = s && ask.goes(drag.from, s) ? s : null; });
  svg.addEventListener('pointerup', e => { if (drag?.id !== e.pointerId) return; const d = drag; drag = null; if (!d.on) { if (d.from) ask.pick(d.from); return; } if (d.over && ask.chosen() === d.from) ask.pick(d.over); else if (ask.chosen() === d.from) ask.pick(d.from); });
  svg.addEventListener('pointercancel', () => { if (drag?.on && ask.chosen() === drag.from) ask.pick(drag.from); drag = null; });
  // From the keyboard: the arrows lead a frame over the squares, Enter or the space bar takes and puts.
  const tell = pieces => { const p = pieces().find(q => q.at === cursor); spot.textContent = cursor + (p ? `, ${p.white ? 'белые' : 'чёрные'}, ${NAMES[p.kind]}` : ', пусто') + (ask.chosen() === cursor ? ', выбрано' : ''); };
  svg.addEventListener('keydown', e => { const go = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1]}[e.key]; if (go) { if (!cursor) cursor = 'e2'; else cursor = FILES[Math.max(0, Math.min(7, FILES.indexOf(cursor[0]) + go[0]))] + Math.max(1, Math.min(8, Number(cursor[1]) + go[1])); } else if ((e.key === 'Enter' || e.key === ' ') && cursor) ask.pick(cursor); else if (e.key === 'Escape' && ask.chosen()) ask.pick(ask.chosen()); else return; e.preventDefault(); tell(ask.pieces); });
  svg.addEventListener('blur', () => { cursor = null; });
  return {draw, get held() { return drag?.on ? drag.from : null; }};
}

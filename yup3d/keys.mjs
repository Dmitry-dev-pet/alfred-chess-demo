// The board from the keyboard: the arrows lead a frame over the squares, Enter or the space bar takes and puts.
const FILES = 'abcdefgh', NAMES = {p: 'пешка', r: 'ладья', n: 'конь', b: 'слон', q: 'ферзь', k: 'король'};
// ask: {pick(square), chosen(): the chosen square, pieces()}
export function openKeys(el, spot, ask) {
  let at = null; const tell = () => { const p = ask.pieces().find(q => q.at === at); spot.textContent = at + (p ? `, ${p.white ? 'белые' : 'чёрные'}, ${NAMES[p.kind]}` : ', пусто') + (ask.chosen() === at ? ', выбрано' : ''); };
  el.addEventListener('keydown', e => { const go = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1]}[e.key]; if (go) { if (!at) at = 'e2'; else at = FILES[Math.max(0, Math.min(7, FILES.indexOf(at[0]) + go[0]))] + Math.max(1, Math.min(8, Number(at[1]) + go[1])); } else if ((e.key === 'Enter' || e.key === ' ') && at) ask.pick(at); else if (e.key === 'Escape' && ask.chosen()) ask.pick(ask.chosen()); else return; e.preventDefault(); tell(); });
  el.addEventListener('blur', () => { at = null; });
  return {get at() { return at; }};
}

// The gym of the film, box by box (the same numbers as in ChimpGym.cpp: centimetres, he looks along +X, the picture's right is -Y).
const C = {wall: 0, shutter: 1, pad: 2, orange: 3, dark: 4, steel: 5, post: 6, roof: 7, box: 8, tube: 9, red: 10, green: 11, mat: 12};
export function hall() {
  const list = [], add = (skin, a, b) => list.push([C[skin], a, b]), Back = -1000, Behind = 900, Side = 850, Top = 440, ways = [-1, 1];
  add('mat', [Back, -Side, -20], [Behind, Side, 0]); add('roof', [Back, -Side, Top], [Behind, Side, Top + 10]); add('wall', [Back - 20, -Side, 0], [Back, Side, Top]); add('wall', [Behind, -Side, 0], [Behind + 20, Side, Top]);
  for (const w of ways) {
    const s = (p, q) => [Math.min(w * p, w * q), Math.max(w * p, w * q)], [a, b] = s(Side, Side + 20); add('wall', [Back, a, 0], [Behind, b, Top]);
    const [c, d] = s(Side, Side - 6); for (let x = Back; x < Behind - 1; x += 190) add('pad', [x + 1, c, 4], [x + 189, d, 172]);
    const [e, f] = s(184, Side); add('pad', [Behind - 7, e, 4], [Behind, f, 172]); add('orange', [Behind - 2, e, 180], [Behind, f, 198]);
    const [g, h] = s(Side, Side - 2); add('orange', [Back, g, 180], [Behind, h, 198]); add('post', [Behind - 9, w * 175 - 5, 0], [Behind, w * 175 + 5, 318]);
    const [m, n] = s(Side - 52, Side - 14); for (const x of [-620, -200, 220]) { add('box', [x, m, 40], [x + 300, n, 45]); for (const l of [20, 272]) add('dark', [x + l, m + 3, 0], [x + l + 8, n - 3, 40]); }
  }
  for (const [a, b] of [[-375, -55], [420, 740]]) { add('shutter', [Back, a, 0], [Back + 5, b, 318]); add('box', [Back, a - 8, 318], [Back + 34, b + 8, 350]); add('post', [Back, a - 9, 0], [Back + 9, a, 318]); add('post', [Back, b, 0], [Back + 9, b + 9, 318]); }
  for (const [skin, sign, y] of [['dark', 'green', 70], ['orange', 'red', 200]]) { add('dark', [Back, y - 7, 0], [Back + 5, y + 97, 212]); add(skin, [Back + 5, y, 0], [Back + 8, y + 90, 205]); add('dark', [Back + 8, y + 8, 98], [Back + 14, y + 82, 103]); add(sign, [Back, y + 28, 226], [Back + 6, y + 62, 243]); }
  add('pad', [Back, -Side, 4], [Back + 7, -400, 172]); add('box', [Back + 40, -190, 352], [Back + 95, -125, 418]); for (const y of [-392, 32, 390]) add('post', [Back, y - 9, 0], [Back + 20, y + 9, Top]);
  add('shutter', [Behind - 5, -170, 0], [Behind, 170, 318]); add('box', [Behind - 34, -178, 318], [Behind, 178, 350]);
  for (const x of [-720, -270, 180, 630]) add('steel', [x - 8, -Side, Top - 34], [x + 8, Side, Top - 26]);
  for (let y = -800; y <= 800; y += 80) add('roof', [Back, y - 3, Top - 18], [Behind, y + 3, Top]);
  for (const x of [-880, -480, -60, 420]) for (const y of [-210, 210]) { add('box', [x - 12, y - 64, Top - 48], [x + 12, y + 64, Top - 42]); for (const k of [-6, 6]) add('tube', [x + k - 1.8, y - 60, Top - 52], [x + k + 1.8, y + 60, Top - 48.5]); }
  const v = [], t = [], l = [], faces = [[0, 1], [0, 0], [1, 1], [1, 0], [2, 1], [2, 0]];
  for (const [skin, a, b] of list) {
    for (const [axis, high] of faces) {
      const k = v.length / 7, [p, q] = [0, 1, 2].filter(i => i !== axis), n = [0, 0, 0]; n[axis] = high ? 1 : -1;
      for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const c = [0, 0, 0]; c[axis] = high ? b[axis] : a[axis]; c[p] = i ? b[p] : a[p]; c[q] = j ? b[q] : a[q]; v.push(-c[1] / 100, -c[0] / 100, c[2] / 100, -n[1], -n[0], n[2], skin); }
      t.push(k, k + 1, k + 2, k, k + 2, k + 3); if (axis === 0 || (axis === 2 && high) || skin === 0) l.push(k, k + 1, k + 1, k + 2, k + 2, k + 3, k + 3, k);
    }
  }
  return {v: new Float32Array(v), t: new Uint16Array(t), l: new Uint16Array(l)};
}

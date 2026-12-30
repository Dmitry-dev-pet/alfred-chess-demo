// The demonstration board of a chess class: a pine frame, an orange field with letters, flat black and white figures cut out of thick plastic, each on a sheet of magnet. Drawn by us after photographs of real ones.
import {PLATE, THICK, RISE} from './plan.mjs';
const SIDE = 256, KINDS = 'kqrbnp', LAYERS = 12, ball = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
const FOOT = 'M24 97Q19 97 19 92L19 87Q19 82 24 82L76 82Q81 82 81 87L81 92Q81 97 76 97Z', CUT = {
  k: 'M29 84C29 70 7 54 7 35C7 19 20 13 32 15C39 16 43 20 45 18C47 15 48 9 50 4C52 9 53 15 55 18C57 20 61 16 68 15C80 13 93 19 93 35C93 54 71 70 71 84Z',
  q: 'M29 84C27 66 18 48 7 27L29 47L27 14L43 43L50 9L57 43L73 14L71 47L93 27C82 48 73 66 71 84Z' + [[8, 26], [27, 14], [50, 9], [73, 14], [92, 26]].map(([x, y]) => ball(x, y, 5.5)).join(''),
  r: 'M32 84C38 70 39 52 37 38L26 30L24 9L38 9L39 17L44 17L44 9L56 9L56 17L61 17L62 9L76 9L74 30L63 38C61 52 62 70 68 84Z',
  b: 'M33 84C39 77 41 72 40 67C28 55 31 38 44 21L56 21C69 38 72 55 60 67C59 72 61 77 67 84Z' + ball(50, 13, 8.5),
  n: 'M29 84C29 67 47 61 49 46C43 48 37 49 33 54C29 60 20 59 17 53C15 47 21 40 25 32C28 24 34 17 42 14L47 4L53 12C75 15 86 36 83 58C82 68 78 76 76 84Z',
  p: 'M30 84C38 74 42 60 42 46L58 46C58 60 62 74 70 84Z' + ball(50, 35, 14)};
const canvas = w => { const c = document.createElement('canvas'); c.width = c.height = w; return c; };

// solid: puts a mesh into things under its name. Returns what draws the board, and the flat figures if they are the ones in play.
export function openBoard(gl, info, solid, things) {
  const HALF = info.cell * .54, FIELD = info.cell * 4.36;
  // the figures, one under another; alpha says how far inside the figure a point is, .5 is its edge
  gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D_ARRAY, gl.createTexture()); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 7, gl.RGBA8, SIDE, SIDE, 6); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  for (let i = 0; i < 6; i++) { const c = figure(CUT[KINDS[i]]); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, SIDE, SIDE, 1, gl.RGBA, gl.UNSIGNED_BYTE, c); }
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, field(FIELD / info.cell)); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  const sharp = gl.getExtension('EXT_texture_filter_anisotropic'); if (sharp) { gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 8); gl.activeTexture(gl.TEXTURE6); gl.texParameterf(gl.TEXTURE_2D_ARRAY, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 8); }
  for (const [name, s] of [['magnet', HALF], ['field', FIELD]]) solid(name, new Float32Array([-s, -s, 0, s, -s, 0, s, s, 0, -s, s, 0]), new Int8Array([0, 0, 127, 0, 0, 0, 127, 0, 0, 0, 127, 0, 0, 0, 127, 0]), new Uint16Array([0, 1, 2, 0, 2, 3]));
  // the frame: four laths of pine with a chamfer, mitred at the corners
  const P = [], N = [], T = [], lath = [[FIELD, -.001, -1, 0], [FIELD, .0062, -1, 0], [FIELD, .0062, -.6, .8], [FIELD + .0018, .0080, -.6, .8], [FIELD + .0018, .0080, 0, 1], [PLATE - .0018, .0080, 0, 1], [PLATE - .0018, .0080, .6, .8], [PLATE, .0062, .6, .8], [PLATE, .0062, 1, 0], [PLATE, -RISE - .001, 1, 0]];
  for (const [c, s] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) for (let i = 0; i < lath.length; i += 2) { const at = P.length / 3; for (const [r, z, n, up] of [lath[i], lath[i + 1]]) for (const e of [-1, 1]) { P.push(c * r - s * e * r, s * r + c * e * r + info.boardY, info.top + z); N.push(c * n * 127, s * n * 127, up * 127, 0); } T.push(at, at + 1, at + 2, at + 1, at + 3, at + 2); }
  solid('frame', new Float32Array(P), new Int8Array(N), new Uint16Array(T));

  // seen: the picture itself; otherwise the shadow is being made. The stone goes first: soft shadows lie on it and on the field.
  return function lay(u, now, seen, plain) {
    const put = (name, kind) => { gl.uniform1i(u.uKind, kind); gl.bindVertexArray(things[name].v); gl.drawElements(gl.TRIANGLES, things[name].n, gl.UNSIGNED_SHORT, 0); }; gl.uniform2f(u.uTurn, 1, 0);
    if (seen) { gl.uniform1f(u.uHalf, PLATE); gl.uniform3f(u.uMove, 0, 0, -RISE); put('table', 2); put('under', 2); gl.uniform1f(u.uHalf, FIELD); gl.uniform3f(u.uMove, 0, info.boardY, info.top); put('field', 5); }
    gl.uniform3f(u.uMove, 0, 0, 0); put('frame', 6); if (!plain) return; gl.uniform1i(u.uKind, 4); gl.uniform1f(u.uHalf, HALF); gl.bindVertexArray(things.magnet.v); const quad = () => gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
    if (seen) { gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); for (const p of now.pieces) { const out = Math.max(Math.abs(p.x), Math.abs(p.y - info.boardY)) > PLATE, floor = out ? -RISE : 0; gl.uniform1f(u.uPic, KINDS.indexOf(p.kind)); gl.uniform1f(u.uUp, -1 - Math.max(0, p.z - floor) * 40); gl.uniform3f(u.uMove, p.x, p.y, info.top + .0004 + floor); quad(); } gl.disable(gl.BLEND); gl.depthMask(true); }
    for (const p of now.pieces) { gl.uniform1f(u.uPic, KINDS.indexOf(p.kind)); if (seen) gl.uniform1f(u.uTone, p.white ? 1 : 0); for (let l = seen ? 0 : LAYERS - 1; l < LAYERS; l++) { const h = l / (LAYERS - 1); if (seen) gl.uniform1f(u.uUp, h); gl.uniform3f(u.uMove, p.x, p.y, info.top + .0006 + p.z + THICK * h); quad(); } }
  };
}
function figure(cut) {
  const big = canvas(SIDE), x = big.getContext('2d'), k = SIDE * .0078; x.translate(SIDE / 2, SIDE / 2); x.scale(k, k); x.translate(-50, -50); x.fillStyle = '#fff'; for (const d of (cut + FOOT).split('Z')) if (d) x.fill(new Path2D(d + 'Z')); return soften(x);
}
// A soft edge without the canvas filter, which Safari does not have: the mean over a small square, three times.
function soften(x) {
  const image = x.getImageData(0, 0, SIDE, SIDE), d = image.data, r = 4; let a = new Float32Array(SIDE * SIDE); for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3];
  for (let pass = 0; pass < 6; pass++) { const o = new Float32Array(a.length), down = pass % 2; for (let i = 0; i < SIDE; i++) { const at = j => down ? j * SIDE + i : i * SIDE + j; let sum = 0; for (let j = -r; j < SIDE; j++) { if (j + r < SIDE) sum += a[at(j + r)]; if (j - r - 1 >= 0) sum -= a[at(j - r - 1)]; if (j >= 0) o[at(j)] = sum / (2 * r + 1); } } a = o; }
  for (let i = 0; i < a.length; i++) { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 255; d[i * 4 + 3] = a[i]; } const c = canvas(SIDE); c.getContext('2d').putImageData(image, 0, 0); return c;
}
function field(half) {
  const W = 2048, c = canvas(W), x = c.getContext('2d'), q = W / (2 * half), e = (W - 8 * q) / 2; x.fillStyle = '#e9ab62'; x.fillRect(0, 0, W, W); for (let i = 0; i < 64; i++) { x.fillStyle = (i % 8 + (i >> 3)) % 2 ? '#96501f' : '#efb871'; x.fillRect(e + i % 8 * q, e + (i >> 3) * q, q + 1, q + 1); }
  x.strokeStyle = '#7d3512'; x.lineWidth = 5; x.strokeRect(e - 3, e - 3, 8 * q + 6, 8 * q + 6); x.fillStyle = '#4a2410'; x.font = `600 ${e * .66}px Arial, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; for (let i = 0; i < 8; i++) for (const s of [e * .50, W - e * .46]) { x.fillText('abcdefgh'[i], e + (i + .5) * q, s - e * .06); x.fillText(String(8 - i), s, e + (i + .5) * q); } return c;
}

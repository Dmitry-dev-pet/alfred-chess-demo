// The picture: Yup, the stone table and the pieces, drawn by the browser itself (WebGL 2, no libraries).
import {VERT, FRAG, SHADOW_FRAG, BACK_VERT, BACK_FRAG} from './shaders.mjs';
import {openBoard} from './magnet.mjs';
import {PLATE} from './plan.mjs';
let gl;
function program(vs, fs, defines = '') {
  const p = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type); gl.shaderSource(s, `#version 300 es\n${defines}\n${source}`); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[n] = gl.getUniformLocation(p, n); }
  return {p, u};
}
const sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => a.map(v => v / Math.hypot(...a));
function mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; }
function look(eye, at) { const z = unit(sub(eye, at)), x = unit(cross([0, 0, 1], z)), y = cross(z, x); return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1]); }
function lens(fy, aspect, n, f) { const t = 1 / Math.tan(fy / 2); return new Float32Array([t / aspect, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]); }
function box(w, h, n, f) { return new Float32Array([1 / w, 0, 0, 0, 0, 1 / h, 0, 0, 0, 0, 2 / (n - f), 0, 0, 0, (n + f) / (n - f), 1]); }
function buffer(data, target = gl.ARRAY_BUFFER) { const b = gl.createBuffer(); gl.bindBuffer(target, b); gl.bufferData(target, data, gl.STATIC_DRAW); return b; }
async function picture(name) {
  const image = new Image(); image.src = name; await image.decode();
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, image); gl.generateMipmap(gl.TEXTURE_2D); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); return t;
}

// Everything the page needs of the picture: bones and pieces go in, a frame comes out.
export async function openScene(canvas) {
  gl = canvas.getContext('webgl2', {antialias: true, alpha: false, powerPreference: 'high-performance'});
  if (!gl) throw new Error('Этот браузер не умеет рисовать 3D: нужен WebGL 2.');
  const [info, bytes, ...pics] = await Promise.all([fetch('scene.json').then(r => r.json()), fetch('scene.bin').then(r => { if (!r.ok) throw new Error('scene.bin'); return r.arrayBuffer(); }), ...['head.jpg', 'body.jpg', 'eye.jpg', 'head-normal.jpg'].map(picture)]);
  const TYPES = {float32: Float32Array, int16: Int16Array, uint16: Uint16Array, uint32: Uint32Array, int8: Int8Array, uint8: Uint8Array}, A = name => { const a = info.arrays[name]; return new TYPES[a.type](bytes, a.at, a.n); };
  const main = program(VERT, FRAG), coat = program(VERT, FRAG, '#define FUR'), shade = program(VERT, SHADOW_FRAG, '#define SHADOW'), back = program(BACK_VERT, BACK_FRAG);

  // Yup: one mesh; its fur is the same mesh drawn again and again, each time a little farther out.
  const body = gl.createVertexArray(); gl.bindVertexArray(body); buffer(A('body')); const S = info.stride;
  [[3, gl.SHORT, 0], [1, gl.SHORT, 6, false], [4, gl.BYTE, 8], [2, gl.UNSIGNED_SHORT, 12], [4, gl.UNSIGNED_BYTE, 16, 'int'], [4, gl.UNSIGNED_BYTE, 20], [4, gl.BYTE, 24], [4, gl.BYTE, 28], [4, gl.BYTE, 32], [4, gl.BYTE, 36]].forEach(([n, type, at, norm = true], i) => {
    gl.enableVertexAttribArray(i); if (norm === 'int') gl.vertexAttribIPointer(i, n, type, S, at); else gl.vertexAttribPointer(i, n, type, norm, S, at);
  });
  const all = A('bodyTris'), hairy = A('furTris'), joined = new all.constructor(all.length + hairy.length); joined.set(all); joined.set(hairy, all.length); buffer(joined, gl.ELEMENT_ARRAY_BUFFER);
  const INDEX = all.BYTES_PER_ELEMENT === 4 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;
  const things = {}; gl.vertexAttribI4ui(4, 0, 0, 0, 0);
  const solid = (name, p, n, t) => { const v = gl.createVertexArray(); gl.bindVertexArray(v); buffer(p); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0); buffer(n); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.BYTE, true, 0, 0); buffer(t, gl.ELEMENT_ARRAY_BUFFER); things[name] = {v, n: t.length}; };
  for (const k of ['p', 'r', 'n', 'b', 'q', 'k', 'table']) solid(k, A(`${k}_p`), A(`${k}_n`), A(`${k}_t`));
  const flat = (x, y0, y1, z) => new Float32Array([-x, y0, z, x, y0, z, x, y1, z, -x, y1, z]); solid('under', flat(.38, info.boardY - .385, info.boardY + .395, info.top - .008), new Int8Array([0, 0, 127, 0, 0, 0, 127, 0, 0, 0, 127, 0, 0, 0, 127, 0]), new Uint16Array([0, 1, 2, 0, 2, 3]));       // the scan of the table has small holes: stone is laid under them
  const lay = openBoard(gl, info, solid, things), empty = gl.createVertexArray();

  const B = info.names.length, pose = new Float32Array(B * 8);
  const poseTexture = gl.createTexture(); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, poseTexture); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, B * 2, 1);
  for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
  const SIZE = 1024, shadowMap = gl.createTexture(), frame = gl.createFramebuffer(); gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, shadowMap); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SIZE, SIZE);
  for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
  for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shadowMap, 0); gl.drawBuffers([gl.NONE]); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  pics.forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); });

  const SUN = unit([.55, -.62, 1.05]), middle = [0, info.boardY + .22, info.top + .08], sun = mul(box(.72, .72, .1, 3), look(middle.map((v, i) => v + SUN[i] * 1.5), middle));
  let view, tall = 1, width = 0, height = 0, plain = false;
  // The camera stands as near as the board and his head allow; above is his head, below the buttons. The flat pieces are read from high up, the carved ones from lower: from there one sees which is which.
  const HIGH = 62 / 57.29578, LOW = 55 / 57.29578, FY = 27 / 57.29578, HEAD = [0, -.15, 1.15]; let above = null, aboveFor = '', PITCH = LOW;
  function over() {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (aboveFor === w + 'x' + h + plain || !w || !h) return above ?? {eye: [...info.eye], at: [...info.at]}; PITCH = plain ? HIGH : LOW; const aspect = w / h, up = [0, Math.sin(PITCH), Math.cos(PITCH)], back = [0, -Math.cos(PITCH), Math.sin(PITCH)], Y = info.boardY, Z = info.top, pts = [[-PLATE, Y - PLATE, Z], [PLATE, Y - PLATE, Z], [-PLATE, Y + PLATE, Z], [PLATE, Y + PLATE, Z], HEAD, [-.1, HEAD[1], HEAD[2] - .08], [.1, HEAD[1], HEAD[2] - .08]], t = Math.tan(FY / 2), lo = -1 + 2 * (aspect < .75 ? 122 : 108) / h, hi = .93; let at = [0, Y, Z], d = 1.5;
    for (let i = 0; i < 60; i++) { let x = 0, a = 9, b = -9; const e = at.map((v, k) => v + back[k] * d); for (const p of pts) { const q = sub(p, e), z = -dot(q, back), y = dot(q, up) / (z * t); x = Math.max(x, Math.abs(q[0]) / (z * t * aspect)); a = Math.min(a, y); b = Math.max(b, y); } const need = Math.max(x / .97, (b - a) / (hi - lo)), off = (a + b) / 2 - (lo + hi) / 2; at = at.map((v, k) => v + up[k] * off * d * t * .7); d *= 1 + (need - 1) * .6; }
    aboveFor = w + 'x' + h + plain; return above = {eye: at.map((v, k) => v + back[k] * d), at};
  }
  // The camera goes round the table: yaw and pitch from the player's seat, zoom, and how far the middle of the picture is moved. `turn` is where the finger wants it, `cam` is where it is.
  const HUB = [0, -.42, .80], straight = () => ({yaw: 0, pitch: 0, zoom: 1, off: [0, 0, 0]}), {sin, cos, PI, abs, min, max, hypot, exp} = Math, clamp = (v, a, b) => max(a, min(b, v)), wrap = a => a - 2 * PI * Math.round(a / (2 * PI)); let turn = straight(), cam = straight(), back_ = false; info.you = [...info.eye];
  const isTurned = () => abs(turn.yaw) + abs(turn.pitch) + abs(turn.zoom - 1) + hypot(...turn.off) > .02;
  function stand(c, aspect) {
    const behind = (1 - cos(cam.yaw)) / 2, rise = cam.pitch + .42 * behind, far = cam.zoom * (1 + (aspect < 1 ? .55 : .15) * sin(cam.yaw) ** 2 + (aspect < 1 ? .45 : .30) * behind), s = sin(cam.yaw), k = cos(cam.yaw), mid = [0, HUB[1] + (aspect < 1 ? .17 : .08) * s * s, HUB[2]];       // from the side both he and the board are to be seen
    const put = (v, size) => { const flat = -v[1], out = flat * cos(rise) - v[2] * sin(rise), up = flat * sin(rise) + v[2] * cos(rise); return [s * out * size + k * v[0], -k * out * size + s * v[0], up * size]; };       // v: from the hub, seen from the seat
    const at = put(sub(c.at, HUB), 1).map((v, i) => v + mid[i] + cam.off[i]); let arm = put(sub(c.eye, HUB), far).map((v, i) => v + mid[i] + cam.off[i] - at[i]);
    // never inside him: a ball round his body, seen from the middle of the picture
    const d = hypot(...arm), u = arm.map(v => v / d), o = sub(at, [0, .06, .92]), b = dot(o, u), q = b * b - dot(o, o) + .52 * .52; if (q > 0 && -b + Math.sqrt(q) > d && isTurned()) arm = u.map(v => v * (-b + Math.sqrt(q)));
    for (let i = 0; i < 3; i++) { info.at[i] = at[i]; info.eye[i] = at[i] + arm[i]; } info.eye[2] = max(info.eye[2], info.top + .10);
    const seen = abs(wrap(cam.yaw)) < 2; for (let i = 0; i < 3; i++) info.you[i] = seen ? info.eye[i] : c.eye[i];       // who stands behind him he does not see: he looks at the seat
  }
  const rise0 = () => { const c = over(), v = sub(c.eye, HUB); return Math.atan2(v[2], hypot(v[0], v[1])); };
  function orbit(dx, dy) { back_ = false; turn.yaw -= dx * .0075; const b = .42 * (1 - cos(turn.yaw)) / 2, r = rise0(); turn.pitch = clamp(turn.pitch + dy * .005, .20 - r - b, 1.47 - r - b); }
  // k: how much nearer; x, y: the point of the screen that stays where it is; mx, my: how far it is moved, in pixels
  function zoom(k, x, y, mx = 0, my = 0) {
    back_ = false; const r = canvas.getBoundingClientRect(), was = turn.zoom; turn.zoom = clamp(turn.zoom / k, .30, 1.6); const z = unit(sub(info.eye, info.at)), right = unit(cross([0, 0, 1], z)), top = cross(z, right), h = hypot(...sub(info.eye, info.at)) * Math.tan(tall / 2) * 2 / r.height, keep = 1 - turn.zoom / was, a = (x - r.left - r.width / 2) * h * keep - mx * h, b = -(y - r.top - r.height / 2) * h * keep + my * h;
    turn.off = turn.off.map((v, i) => clamp(v + right[i] * a + top[i] * b, [-.35, -.35, -.25][i], [.35, .45, .30][i]));
  }
  function front() { cam.yaw = wrap(cam.yaw); turn = straight(); back_ = true; }
  function step(dt) {
    turn.pitch = clamp(turn.pitch, .20 - rise0() - .42 * (1 - cos(turn.yaw)) / 2, 1.47 - rise0() - .42 * (1 - cos(turn.yaw)) / 2); const w = 1 - exp(-dt / (back_ ? .16 : .05)); for (const k of ['yaw', 'pitch', 'zoom']) cam[k] = abs(turn[k] - cam[k]) < 5e-4 ? turn[k] : cam[k] + (turn[k] - cam[k]) * w; cam.off = cam.off.map((v, i) => abs(turn.off[i] - v) < 1e-4 ? turn.off[i] : v + (turn.off[i] - v) * w);
  }
  function fit() {
    const c = over();
    const ratio = Math.min(devicePixelRatio || 1, 2), w = Math.round(canvas.clientWidth * ratio), hh = Math.round(canvas.clientHeight * ratio);
    if (!w || !hh) return; if (w !== width || hh !== height) { width = canvas.width = w; height = canvas.height = hh; }
    const aspect = w / hh, fy = tall = FY; stand(c, aspect); view = mul(lens(fy, aspect, .08, 8), look(info.eye, info.at));
  }
  function setPose(Q, T) {
    for (let j = 0; j < B; j++) { const o = j * 8; for (let c = 0; c < 4; c++) pose[o + c] = Q[j * 4 + c]; for (let c = 0; c < 3; c++) pose[o + 4 + c] = T[j * 3 + c]; }
    gl.activeTexture(gl.TEXTURE4); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, B * 2, 1, gl.RGBA, gl.FLOAT, pose);
  }
  function use(prog, matrix, now) {
    gl.useProgram(prog.p); const u = prog.u; gl.uniformMatrix4fv(u.uView, false, matrix); gl.uniform3fv(u.uFace, now.face); if (u.uMark) gl.uniform1fv(u.uMark, now.marks); gl.uniform1i(u.uPose, 4);
    if (u.uSun) { gl.uniformMatrix4fv(u.uSunView, false, sun); gl.uniform3fv(u.uSun, SUN); gl.uniform3fv(u.uEye, info.eye); gl.uniform1i(u.uHead, 0); gl.uniform1i(u.uBody, 1); gl.uniform1i(u.uIris, 2); gl.uniform1i(u.uHeadNormal, 3); gl.uniform1i(u.uShadow, 5); }
    if (u.uPics) gl.uniform1i(u.uPics, 6); if (u.uPlate) gl.uniform1i(u.uPlate, 7);
    if (u.uBoard) gl.uniform3f(u.uBoard, info.boardY, info.top, info.cell);
    return u;
  }
  function solids(u, now, table) {
    lay(u, now, table, plain); if (plain) return; gl.uniform1i(u.uKind, 1);
    for (const p of now.pieces) {
      gl.uniform3f(u.uMove, p.x, p.y, info.top + (p.z || 0)); gl.uniform2f(u.uTurn, Math.cos(p.yaw || 0), Math.sin(p.yaw || 0)); if (u.uTone) gl.uniform1f(u.uTone, p.white ? 1 : 0);
      const t = things[p.kind]; gl.bindVertexArray(t.v); gl.drawElements(gl.TRIANGLES, t.n, gl.UNSIGNED_SHORT, 0);
    }
  }
  // now: {Q, T, face, pieces, marks, fur}
  function draw(now) {
    step(now.dt ?? 1 / 60); fit(); setPose(now.Q, now.T); const fur = now.fur; gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame); gl.viewport(0, 0, SIZE, SIZE); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(2, 4);
    let u = use(shade, sun, now); solids(u, now, false); gl.uniform1i(u.uKind, 0); gl.bindVertexArray(body); gl.drawElements(gl.TRIANGLES, all.length, INDEX, 0); gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, width, height); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    u = use(main, view, now); gl.uniform1f(u.uLayers, fur); gl.uniform1i(u.uKind, 0); gl.bindVertexArray(body); gl.drawElements(gl.TRIANGLES, all.length, INDEX, 0); solids(u, now, true);
    if (fur) {
      u = use(coat, view, now); gl.uniform1i(u.uKind, 0); gl.uniform1f(u.uLayers, fur); gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.bindVertexArray(body);
      gl.drawElementsInstanced(gl.TRIANGLES, hairy.length, INDEX, all.byteLength, fur); gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    }
    gl.useProgram(back.p); gl.uniform1f(back.u.uAspect, width / height); gl.uniform2f(back.u.uTurn, wrap(cam.yaw), cam.pitch + .42 * (1 - cos(cam.yaw)) / 2 + PITCH - .72); gl.depthFunc(gl.LEQUAL); gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthFunc(gl.LESS);
  }

  // A ray from the eye through a point of the screen: the place on the stone, and the pieces it meets or passes near, the likeliest first.
  function touch(x, y, pieces, outline) {
    const r = canvas.getBoundingClientRect(), nx = (x - r.left) / r.width * 2 - 1, ny = 1 - (y - r.top) / r.height * 2, z = unit(sub(info.eye, info.at)), right = unit(cross([0, 0, 1], z)), top = cross(z, right), t = Math.tan(tall / 2), d = unit([0, 1, 2].map(i => -z[i] + right[i] * nx * t * r.width / r.height + top[i] * ny * t)), e = info.eye, met = [], near = [];
    for (const p of pieces) {
      const {h, r: R} = outline[p.kind], a = d[0] ** 2 + d[1] ** 2, mid = -((e[0] - p.x) * d[0] + (e[1] - p.y) * d[1]) / a; let gap = 9, deep = 0;
      for (let k = -12; k <= 12; k++) { const u = mid + k * .0025, q = [0, 1, 2].map(i => e[i] + d[i] * u), up = q[2] - info.top - (p.z || 0), hold = Math.max(0, Math.min(h, up)), g = Math.max(Math.hypot(q[0] - p.x, q[1] - p.y) - R[Math.round(hold / h * (R.length - 1))], Math.abs(up - hold)); if (g < gap) { gap = g; deep = u; } }
      if (gap < .001) met.push({id: p.id, by: deep}); else if (gap < .012) near.push({id: p.id, by: gap});
    }
    const order = a => a.sort((p, q) => p.by - q.by).map(p => p.id), u = (info.top - e[2]) / d[2]; return {met: order(met), near: order(near), x: e[0] + d[0] * u, y: e[1] + d[1] * u};
  }
  // How far down the screen the far edge of the table is, in CSS pixels: his words stand above it.
  function rim() { const c = over(), z = unit(sub(c.eye, c.at)), x = unit(cross([0, 0, 1], z)), y = cross(z, x), q = sub([0, info.boardY + .39, info.top], c.eye); return (1 + dot(q, y) / (dot(q, z) * Math.tan(FY / 2))) / 2 * canvas.clientHeight; }
  return {info, draw, rim, set plain(on) { plain = on; }, get plain() { return plain; }, touch, orbit, zoom, front, get turned() { return isTurned(); }, get cam() { return cam; }};
}

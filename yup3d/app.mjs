// A light Yup drawn by the browser itself (WebGL 2, no libraries): can a phone carry him, and with how much fur?
import {VERT, FRAG, SHADOW_FRAG, BACK_VERT, BACK_FRAG} from './shaders.mjs';
const byId = id => document.getElementById(id), canvas = byId('view'), note = byId('note'), query = new URLSearchParams(location.search);
const gl = canvas.getContext('webgl2', {antialias: true, alpha: false, powerPreference: 'high-performance'});
let fur = query.has('fur') ? Number(query.get('fur')) : 10;
const fail = text => { note.textContent = text; };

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

async function start() {
  if (!gl) return fail('Этот браузер не умеет рисовать 3D (нужен WebGL 2).');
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
  const h = info.cell * 4; solid('board', new Float32Array([-h, info.boardY - h, info.top, h, info.boardY - h, info.top, h, info.boardY + h, info.top, -h, info.boardY + h, info.top]), new Int8Array([0, 0, 127, 0, 0, 0, 127, 0, 0, 0, 127, 0, 0, 0, 127, 0]), new Uint16Array([0, 1, 2, 0, 2, 3]));
  const empty = gl.createVertexArray();

  const Q = A('boneQ'), P = A('boneT'), FACE = A('face'), PP = A('pieceP'), PR = A('pieceR'), B = info.bones, pose = new Float32Array(B * 8);
  const poseTexture = gl.createTexture(); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, poseTexture); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, B * 2, 1);
  for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
  const SIZE = 1024, shadowMap = gl.createTexture(), frame = gl.createFramebuffer(); gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, shadowMap); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SIZE, SIZE);
  for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
  for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shadowMap, 0); gl.drawBuffers([gl.NONE]); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  pics.forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); });

  const SUN = unit([.55, -.62, 1.05]), middle = [0, info.boardY + .22, info.top + .08], sun = mul(box(.72, .72, .1, 3), look(middle.map((v, i) => v + SUN[i] * 1.5), middle));
  let view, width = 0, height = 0;
  function fit() {
    const ratio = Math.min(devicePixelRatio || 1, 2), w = Math.round(canvas.clientWidth * ratio), hh = Math.round(canvas.clientHeight * ratio);
    if (w === width && hh === height) return; width = canvas.width = w; height = canvas.height = hh;
    const aspect = w / hh, film = 480 / 854, fy0 = 2 * Math.atan(12 / info.lens), fy = aspect < film ? 2 * Math.atan(Math.tan(fy0 / 2) * film / aspect) : fy0;
    view = mul(lens(fy, aspect, .08, 8), look(info.eye, info.at));
  }
  function setPose(at) {
    const a = Math.floor(at) % info.frames, b = (a + 1) % info.frames, u = at - Math.floor(at);
    for (let j = 0; j < B; j++) {
      const i = (a * B + j) * 4, k = (b * B + j) * 4, o = j * 8; let d = 0, l = 0;
      for (let c = 0; c < 4; c++) d += Q[i + c] * Q[k + c];
      const s = d < 0 ? -1 : 1; for (let c = 0; c < 4; c++) { pose[o + c] = Q[i + c] * (1 - u) + s * Q[k + c] * u; l += pose[o + c] ** 2; }
      l = 1 / Math.sqrt(l); for (let c = 0; c < 4; c++) pose[o + c] *= l;
      const it = (a * B + j) * 3, kt = (b * B + j) * 3; for (let c = 0; c < 3; c++) pose[o + 4 + c] = P[it + c] * (1 - u) + P[kt + c] * u;
    }
    gl.activeTexture(gl.TEXTURE4); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, B * 2, 1, gl.RGBA, gl.FLOAT, pose);
    return {a, b, u, face: [0, 1, 2].map(c => (FACE[a * 3 + c] * (1 - u) + FACE[b * 3 + c] * u) / 255)};
  }
  function use(prog, matrix, now) {
    gl.useProgram(prog.p); const u = prog.u; gl.uniformMatrix4fv(u.uView, false, matrix); gl.uniform3fv(u.uFace, now.face); gl.uniform1i(u.uPose, 4);
    if (u.uSun) { gl.uniformMatrix4fv(u.uSunView, false, sun); gl.uniform3fv(u.uSun, SUN); gl.uniform3fv(u.uEye, info.eye); gl.uniform1i(u.uHead, 0); gl.uniform1i(u.uBody, 1); gl.uniform1i(u.uIris, 2); gl.uniform1i(u.uHeadNormal, 3); gl.uniform1i(u.uShadow, 5); }
    if (u.uBoard) gl.uniform3f(u.uBoard, info.boardY, info.top, info.cell);
    return u;
  }
  const move = [0, 0, 0];
  function solids(u, now, table) {
    gl.uniform1i(u.uKind, 1);
    info.kinds.forEach((kind, j) => {
      const i = (now.a * 32 + j) * 3, k = (now.b * 32 + j) * 3, r = (now.a * 32 + j) * 2; for (let c = 0; c < 3; c++) move[c] = PP[i + c] * (1 - now.u) + PP[k + c] * now.u;
      // Rows of the last frame and the first one differ: the board is set up anew at once.
      if (Math.abs(PP[k] - PP[i]) + Math.abs(PP[k + 1] - PP[i + 1]) > .06) for (let c = 0; c < 3; c++) move[c] = PP[i + c];
      gl.uniform3fv(u.uMove, move); gl.uniform2f(u.uTurn, PR[r], PR[r + 1]); if (u.uTone) gl.uniform1f(u.uTone, kind[0] === 'w' ? 1 : 0);
      const t = things[kind[1]]; gl.bindVertexArray(t.v); gl.drawElements(gl.TRIANGLES, t.n, gl.UNSIGNED_SHORT, 0);
    });
    if (!table) return;
    gl.uniform3f(u.uMove, 0, 0, 0); gl.uniform2f(u.uTurn, 1, 0);
    for (const [name, kind] of [['table', 2], ['board', 3]]) { gl.uniform1i(u.uKind, kind); gl.bindVertexArray(things[name].v); gl.drawElements(gl.TRIANGLES, things[name].n, gl.UNSIGNED_SHORT, 0); }
  }
  function draw(at) {
    fit(); const now = setPose(at); gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame); gl.viewport(0, 0, SIZE, SIZE); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(2, 4);
    let u = use(shade, sun, now); solids(u, now, false); gl.uniform1i(u.uKind, 0); gl.bindVertexArray(body); gl.drawElements(gl.TRIANGLES, all.length, INDEX, 0); gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, width, height); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    u = use(main, view, now); gl.uniform1f(u.uLayers, fur); gl.uniform1i(u.uKind, 0); gl.bindVertexArray(body); gl.drawElements(gl.TRIANGLES, all.length, INDEX, 0); solids(u, now, true);
    if (fur) {
      u = use(coat, view, now); gl.uniform1i(u.uKind, 0); gl.uniform1f(u.uLayers, fur); gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.bindVertexArray(body);
      gl.drawElementsInstanced(gl.TRIANGLES, hairy.length, INDEX, all.byteLength, fur); gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    }
    gl.useProgram(back.p); gl.uniform1f(back.u.uAspect, width / height); gl.depthFunc(gl.LEQUAL); gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthFunc(gl.LESS);
  }

  const buttons = [...document.querySelectorAll('[data-fur]')], choose = n => { fur = n; buttons.forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.fur) === n))); count = 0; since = performance.now(); };
  let count = 0, since = performance.now(), began = since; buttons.forEach(b => b.addEventListener('click', () => choose(Number(b.dataset.fur)))); choose(fur);
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); fail('Телефону не хватило сил на 3D. Обнови страницу.'); });
  document.addEventListener('visibilitychange', () => { count = 0; since = performance.now(); });
  note.textContent = '';
  if (query.has('at')) { const at = Number(query.get('at')) * info.fps; draw(at); window.yup = {draw, gl, choose}; document.body.dataset.ready = 'yes'; return; }
  const loop = time => {
    draw(((time - began) / 1000 * info.fps % info.frames + info.frames) % info.frames); count++;
    if (time - since > 1000) { byId('fps').textContent = Math.round(count * 1000 / (time - since)); count = 0; since = time; }
    document.body.dataset.ready = 'yes'; requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
start().catch(error => { console.error(error); fail('Не получилось показать Юпа. Обнови страницу.'); });

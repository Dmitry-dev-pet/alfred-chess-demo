// The gym dance as a film one can turn: Yup drawn live by the browser (WebGL 2, no libraries).
import {VERT, FRAG, SHADOW_FRAG, LINE_FRAG, HALL_VERT, HALL_FRAG, HALL_LINE} from './shaders.mjs';
import {hall} from './hall.mjs';
const byId = id => document.getElementById(id), canvas = byId('view'), note = byId('note'), hint = byId('hint'), query = new URLSearchParams(location.search);
const russian = (query.get('lang') || navigator.language || 'en').startsWith('ru');
const T = russian ? {load: 'Загружаю Юпа, 5 МБ…', none: 'Этот браузер не умеет рисовать 3D (нужен WebGL 2).', bad: 'Не получилось показать Юпа. Обнови страницу.', lost: 'Телефону не хватило сил на 3D. Обнови страницу.', hint: 'Крути пальцем, приближай двумя', fur: 'Мех', skin: 'Кожа', bones: 'Скелет', pause: 'Пауза', play: 'Танцуй', slow: 'Медленно', sound: 'Звук', camera: 'Камера', credits: 'Авторы моделей', title: 'Юп в спортзале', looks: 'Что показать'}
  : {load: 'Loading Yup, 5 MB…', none: 'This browser cannot draw 3D (WebGL 2 is needed).', bad: 'Could not show Yup. Reload the page.', lost: 'The phone ran out of strength for 3D. Reload the page.', hint: 'Drag to turn him, pinch to zoom', fur: 'Fur', skin: 'Skin', bones: 'Skeleton', pause: 'Pause', play: 'Dance', slow: 'Slow', sound: 'Sound', camera: 'Camera', credits: 'Model credits', title: 'Yup in the gym', looks: 'What to show'};
document.documentElement.lang = russian ? 'ru' : 'en'; document.title = T.title; note.textContent = T.load; byId('looks').setAttribute('aria-label', T.looks);
for (const b of document.querySelectorAll('[data-look]')) b.textContent = T[b.dataset.look]; for (const k of ['slow', 'sound', 'camera', 'credits']) byId(k).textContent = T[k]; byId('play').textContent = T.pause;
const gl = canvas.getContext('webgl2', {antialias: true, alpha: false, powerPreference: 'high-performance'}), fail = text => { note.textContent = text; };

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
const sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => a.map(v => v / Math.hypot(...a)), clamp = (x, a, b) => Math.min(b, Math.max(a, x));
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

// Our own beat, made by the browser: the song of the film belongs to its band and is not here.
function drums() {
  const ctx = new (window.AudioContext || window.webkitAudioContext)(), out = ctx.createGain(); out.gain.value = .55; out.connect(ctx.destination);
  const hiss = ctx.createBuffer(1, ctx.sampleRate * .3, ctx.sampleRate), d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const fall = (at, much, long) => { const g = ctx.createGain(); g.gain.setValueAtTime(much, at); g.gain.exponentialRampToValueAtTime(.0008, at + long); g.connect(out); return g; };
  const tone = (at, type, from, to, much, long) => { const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(from, at); o.frequency.exponentialRampToValueAtTime(to, at + long * .5); o.connect(fall(at, much, long)); o.start(at); o.stop(at + long); };
  const noise = (at, high, much, long) => { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(); s.buffer = hiss; f.type = 'highpass'; f.frequency.value = high; s.connect(f); f.connect(fall(at, much, long)); s.start(at); s.stop(at + long); };
  const roots = [55, 55, 65.41, 49], tune = [0, 7, 12, 7, 10, 7, 3, 7];
  return {ctx, play(half, at) {             // half = number of the half beat in the ring
    const beat = half >> 1, off = half & 1, root = roots[(beat >> 2) % 4];
    if (!off) { tone(at, 'sine', 150, 46, .95, .26); if (beat % 2) noise(at, 1500, .34, .15); } else { noise(at, 7000, .20, .07); tone(at, 'triangle', root * 2, root * 2, .42, .20); }
    if (beat >= 8) tone(at, 'square', root * 4 * 2 ** (tune[half % 8] / 12), root * 4 * 2 ** (tune[half % 8] / 12), .055, .16);
  }};
}

async function start() {
  if (!gl) return fail(T.none);
  const [info, bytes, ...pics] = await Promise.all([fetch('scene.json').then(r => r.json()), fetch('scene.bin').then(r => { if (!r.ok) throw new Error('scene.bin'); return r.arrayBuffer(); }), ...['head.jpg', 'body.jpg', 'eye.jpg', 'head-normal.jpg'].map(picture)]);
  const TYPES = {float32: Float32Array, int16: Int16Array, uint16: Uint16Array, int8: Int8Array, uint8: Uint8Array}, A = name => { const a = info.arrays[name]; return new TYPES[a.type](bytes, a.at, a.n); };
  const main = program(VERT, FRAG), coat = program(VERT, FRAG, '#define FUR'), inner = program(VERT, FRAG, '#define BONES'), shade = program(VERT, SHADOW_FRAG, '#define SHADOW'), thread = program(VERT, LINE_FRAG), room = program(HALL_VERT, HALL_FRAG), plan = program(HALL_VERT, HALL_LINE);
  const S = info.stride, mesh = (verts, index) => {
    const v = gl.createVertexArray(); gl.bindVertexArray(v); buffer(verts);
    [[3, gl.SHORT, 0], [1, gl.SHORT, 6, false], [4, gl.BYTE, 8], [2, gl.UNSIGNED_SHORT, 12], [4, gl.UNSIGNED_BYTE, 16, 'int'], [4, gl.UNSIGNED_BYTE, 20], [4, gl.BYTE, 24], [4, gl.BYTE, 28], [4, gl.BYTE, 32], [4, gl.BYTE, 36]].forEach(([n, type, at, norm = true], i) => {
      gl.enableVertexAttribArray(i); if (norm === 'int') gl.vertexAttribIPointer(i, n, type, S, at); else gl.vertexAttribPointer(i, n, type, norm, S, at);
    });
    buffer(index, gl.ELEMENT_ARRAY_BUFFER); return {v, n: index.length};
  };
  const all = A('bodyTris'), hairy = A('furTris'), joined = new Uint16Array(all.length + hairy.length); joined.set(all); joined.set(hairy, all.length);
  const body = mesh(A('body'), joined), bones = mesh(A('bones'), A('boneTris')), wire = mesh(A('wire'), A('wireLines')), H = hall(), roomSet = [H.t, H.l].map(index => {
    const v = gl.createVertexArray(); gl.bindVertexArray(v); buffer(H.v); [[3, 0], [3, 12], [1, 24]].forEach(([n, at], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 28, at); }); buffer(index, gl.ELEMENT_ARRAY_BUFFER); return {v, n: index.length};
  });
  const Q = A('boneQ'), P = A('boneT'), FACE = A('face'), CAM = A('camera'), B = info.bones, pose = new Float32Array(B * 8), W = CAM.length / info.frames;
  const poseTexture = gl.createTexture(); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, poseTexture); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, B * 2, 1);
  for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
  const SIZE = 1024, shadowMap = gl.createTexture(), frame = gl.createFramebuffer(); gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, shadowMap); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SIZE, SIZE);
  for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
  for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shadowMap, 0); gl.drawBuffers([gl.NONE]); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  pics.forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); });

  const SUN = unit([.42, -.72, 1.25]), middle = [0, 0, .5], sun = mul(box(1.15, 1.15, .1, 5), look(middle.map((v, i) => v + SUN[i] * 2.4), middle));
  let width = 0, height = 0, sharp = 2, fur = Number(query.get('fur') || 14), view, eye;
  // ---- the camera: the film's own flight till a finger takes it; then it is held where the finger left it, and turns no more by itself
  const hand = {on: false, mix: 0, round: 0, up: 0, away: 3, aim: .5, wide: 34}; let shown = null;
  function filmCamera(at) {
    const a = Math.floor(at) % info.frames, b = (a + 1) % info.frames, u = at - Math.floor(at), c = k => { const x = CAM[a * W + k]; let y = CAM[b * W + k]; if (k === 5) y += 360 * Math.round((x - y) / 360); return x * (1 - u) + y * u; };
    return {x: c(0), y: c(1), aim: c(2), away: Math.hypot(c(3), c(4) - c(2)), up: Math.atan2(c(4) - c(2), c(3)), round: c(5) * Math.PI / 180, wide: c(6)};
  }
  function place(at, dt) {
    const f = filmCamera(at); let s;
    if (hand.on || hand.mix > 0) { const [h, p] = info.watch.map(joint), near = clamp((3 - hand.away) / 1.7, 0, 1), k = dt ? 1 - Math.exp(-dt / .3) : 1; const to = p.map((v, i) => i < 2 ? (v * (1 - near) + h[i] * near) : (.5 * (1 - near) + h[2] * near)); if (!hand.fresh) { hand.fresh = true; [hand.x, hand.y, hand.aim] = dt ? [shown.x, shown.y, shown.aim] : to; } hand.x += (to[0] - hand.x) * k; hand.y += (to[1] - hand.y) * k; hand.aim += (to[2] - hand.aim) * k; }
    if (hand.on) s = {...hand}; else if (hand.mix > 0) {             // back to the film, by the shorter way round
      hand.mix = Math.max(0, hand.mix - dt / 1.1); const m = hand.mix * hand.mix * (3 - 2 * hand.mix), turn = 2 * Math.PI, to = f.round + turn * Math.round((hand.round - f.round) / turn); s = {}; for (const k of ['x', 'y', 'aim', 'away', 'up', 'wide']) s[k] = f[k] * (1 - m) + hand[k] * m; s.round = to * (1 - m) + hand.round * m;
    } else s = f;
    shown = s; const ratio = Math.min(devicePixelRatio || 1, sharp), w = Math.round(canvas.clientWidth * ratio), h = Math.round(canvas.clientHeight * ratio);
    if (w !== width || h !== height) { width = canvas.width = w; height = canvas.height = h; }
    const aspect = w / h, film = 9 / 16, half = Math.tan(s.wide * Math.PI / 360), fy = 2 * Math.atan(aspect < film ? half * film / aspect : half), flat = s.away * Math.cos(s.up);
    // The buttons cover the bottom of a phone, so the picture's middle sits a little lower than his.
    const at_ = [s.x, s.y, s.aim - .05 * s.away * Math.min(1, 1 / aspect) * .6]; eye = [s.x + flat * Math.cos(s.round), s.y - flat * Math.sin(s.round), Math.max(.05, s.aim + s.away * Math.sin(s.up))]; view = mul(lens(fy, aspect, .08, 30), look(eye, at_));
  }
  const take = () => { if (hand.on) return; Object.assign(hand, {round: shown.round, up: shown.up, away: shown.away, aim: shown.aim, wide: shown.wide, on: true, mix: 1, fresh: false}); hand.away = clamp(hand.away, 1.1, 6.5); byId('camera').setAttribute('aria-pressed', 'false'); hint.classList.add('gone'); };
  const fingers = new Map(); let spread = 0, spin = 0, spun = 0;
  const zoom = k => { hand.away = clamp(hand.away * k, .9, 6.5); };
  canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); fingers.set(e.pointerId, [e.clientX, e.clientY]); spread = 0; spin = 0; });
  canvas.addEventListener('pointermove', e => {
    const was = fingers.get(e.pointerId); if (!was) return; const dx = e.clientX - was[0], dy = e.clientY - was[1]; was[0] = e.clientX; was[1] = e.clientY; if (!shown) return; take();
    const k = 5.2 / Math.min(canvas.clientWidth, canvas.clientHeight), share = 1 / fingers.size; hand.round += dx * k * share; hand.up = clamp(hand.up + dy * k * .6 * share, -.42, 1.25); if (fingers.size === 1) { spin = dx * k; spun = performance.now(); }
    if (fingers.size === 2) { const [a, b] = [...fingers.values()], now = Math.hypot(a[0] - b[0], a[1] - b[1]); if (spread) zoom(spread / Math.max(now, 1)); spread = now; }
  });
  for (const k of ['pointerup', 'pointercancel']) canvas.addEventListener(k, e => { fingers.delete(e.pointerId); spread = 0; if (performance.now() - spun > 60) spin = 0; });
  canvas.addEventListener('wheel', e => { e.preventDefault(); if (!shown) return; take(); zoom(Math.exp(clamp(e.deltaY, -120, 120) * .0012)); }, {passive: false});
  addEventListener('keydown', e => { const m = {ArrowLeft: [-.12, 0], ArrowRight: [.12, 0], ArrowUp: [0, .08], ArrowDown: [0, -.08]}[e.key]; if (!m || !shown) return; take(); hand.round += m[0]; hand.up = clamp(hand.up + m[1], -.42, 1.25); });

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
    return [0, 1, 2].map(c => (FACE[a * 3 + c] * (1 - u) + FACE[b * 3 + c] * u) / 255);
  }
  // ---- what is shown: above the cut there are bones and lines, below it there is he himself
  const HIGH = 1.7, LOW = -.02; let kind = query.get('look') || 'fur', cut = kind === 'bones' ? LOW : HIGH, bare = kind === 'skin' ? 1 : 0, beat = 0;
  function use(prog, matrix, face) {
    gl.useProgram(prog.p); const u = prog.u; gl.uniformMatrix4fv(u.uView, false, matrix); if (u.uPose) { gl.uniform1i(u.uPose, 4); gl.uniform3fv(u.uFace, face); gl.uniform1f(u.uScale, info.scale); } if (u.uCut) gl.uniform1f(u.uCut, cut); if (u.uEye) gl.uniform3fv(u.uEye, eye); if (u.uLayers) gl.uniform1f(u.uLayers, bare ? 0 : fur);
    if (u.uSun) gl.uniform3fv(u.uSun, SUN); if (u.uShadow) { gl.uniformMatrix4fv(u.uSunView, false, sun); gl.uniform1i(u.uShadow, 5); } if (u.uHead) { gl.uniform1i(u.uHead, 0); gl.uniform1i(u.uBody, 1); gl.uniform1i(u.uIris, 2); gl.uniform1i(u.uHeadNormal, 3); }
    return u;
  }
  const show = (m, n = m.n, type = gl.TRIANGLES) => { gl.bindVertexArray(m.v); gl.drawElements(type, n, gl.UNSIGNED_SHORT, 0); };
  function draw(at, dt) {
    const face = setPose(at); place(at, dt); const lines = clamp((HIGH - cut) / (HIGH - LOW), 0, 1), dark = lines > .55; gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame); gl.viewport(0, 0, SIZE, SIZE); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(2, 4); use(shade, sun, face); if (cut > LOW) show(body, all.length); else show(bones); gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, width, height); gl.clearColor(.008, .012, .013, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); let u;
    if (cut > LOW) { use(main, view, face); show(body, all.length); }
    if (cut < HIGH) { use(inner, view, face); show(bones); }
    if (!dark) { u = use(room, view, face); gl.uniform1f(u.uDim, (1 - clamp(lines / .55, 0, 1)) ** 2); gl.uniform1f(u.uBeat, .5 + .5 * Math.cos(2 * Math.PI * (beat - .3))); gl.uniform4fv(u.uFeet, feet()); show(roomSet[0]); }
    if (cut > LOW && fur && !bare) { use(coat, view, face); gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.bindVertexArray(body.v); gl.drawElementsInstanced(gl.TRIANGLES, hairy.length, gl.UNSIGNED_SHORT, all.byteLength, fur); gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); }
    if (cut < HIGH) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); if (dark) { u = use(plan, view, face); gl.uniform1f(u.uLines, clamp((lines - .55) / .4, 0, 1)); show(roomSet[1], roomSet[1].n, gl.LINES); } use(thread, view, face); show(wire, wire.n, gl.LINES); gl.depthMask(true); gl.disable(gl.BLEND); }
  }
  function joint([j, ...r]) { const o = j * 8, q = [pose[o], pose[o + 1], pose[o + 2]], w = pose[o + 3], c = cross(q, r).map((v, k) => v + w * r[k]); return cross(q, c).map((v, k) => r[k] + 2 * v + pose[o + 4 + k]); }
  const spots = new Float32Array(8); function feet() { info.feet.forEach((f, i) => { const z = f[3], p = joint(f); spots.set([p[0], p[1], p[2], clamp(1 - (p[2] - z) / .07, 0, 1)], i * 4); }); return spots; }

  // ---- buttons and time
  const press = (id, on) => byId(id).setAttribute('aria-pressed', String(on)), choose = k => { kind = k; document.querySelectorAll('[data-look]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.look === k))); };
  document.querySelectorAll('[data-look]').forEach(b => b.addEventListener('click', () => choose(b.dataset.look))); choose(kind);
  let going = true, slow = false, noise = null, heard = -1, time = Number(query.get('at') || 0), last = 0, count = 0, since = 0, calm = 0; const perBeat = info.seconds / info.beats;
  byId('play').addEventListener('click', () => { going = !going; byId('play').textContent = going ? T.pause : T.play; heard = -1; });
  byId('slow').addEventListener('click', () => { slow = !slow; press('slow', slow); heard = -1; });
  byId('camera').addEventListener('click', () => { if (hand.on) { hand.on = false; spin = 0; press('camera', true); } else { take(); } });
  let loud = false; byId('sound').addEventListener('click', () => { loud = !loud; press('sound', loud); if (loud) { noise ||= drums(); noise.ctx.resume(); heard = -1; } else noise?.ctx.suspend(); });
  // The dance starts on beat 4.3 of the film, so its whole beats lie .7 of a beat later.
  function sound(rate) {
    if (!loud || !going || noise.ctx.state !== 'running') return; const half = perBeat / 2, now = (time / half) - 1.4, ahead = .14 * rate / half; if (heard < now - 1 || heard > now + 40) heard = Math.ceil(now) - 1;
    while (heard + 1 <= now + ahead) { heard++; const n = info.beats * 2; noise.play(((heard % n) + n + 8) % n, noise.ctx.currentTime + Math.max(0, (heard - now) * half / rate)); }
  }
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); fail(T.lost); });
  document.addEventListener('visibilitychange', () => { last = 0; count = 0; heard = -1; calm = 0; if (document.hidden) noise?.ctx.suspend(); else if (loud) noise.ctx.resume(); });
  note.textContent = '';
  if (query.has('still')) { beat = time / perBeat - .7; if (query.has('round')) { setPose(time / info.seconds * info.frames); place(time / info.seconds * info.frames, 0); take(); hand.round = Number(query.get('round')) * Math.PI / 180; hand.up = Number(query.get('up') || 8) * Math.PI / 180; hand.away = Number(query.get('away') || 3); hand.aim = Number(query.get('aim') || .5); } if (query.has('cut')) cut = Number(query.get('cut')); draw((time / info.seconds * info.frames) % info.frames, 0); document.body.dataset.ready = 'yes'; window.yup = {draw, gl, hand, take, info, set(o) { if ('cut' in o) cut = o.cut; if ('bare' in o) bare = o.bare; if ('beat' in o) beat = o.beat; }}; return; }
  hint.textContent = T.hint; setTimeout(() => hint.classList.add('gone'), 7000);
  const loop = now => {
    const dt = last ? Math.min(.1, (now - last) / 1000) : 0, rate = slow ? .3 : 1; last = now; if (going) time += dt * rate; beat = time / perBeat - .7; sound(rate);
    if (hand.on && !fingers.size && Math.abs(spin) > 1e-4) { hand.round += spin; spin *= Math.exp(-dt * 4); }
    const want = kind === 'bones' ? LOW : HIGH; cut = want > cut ? Math.min(want, cut + dt * 1.5) : Math.max(want, cut - dt * 1.5); if (kind !== 'bones') bare = kind === 'skin' ? 1 : 0;
    draw(((time / info.seconds) % 1) * info.frames, dt); count++;
    if (!since) { since = now; count = 0; } else if (now - since > 1000) {
      const f = count * 1000 / (now - since); if (query.has('fps')) byId('fps').textContent = `${Math.round(f)} fps · ${fur} · ${Math.min(devicePixelRatio, sharp).toFixed(1)}`; since = now; count = 0; calm++;
      // A weak phone gives up some hair first, then some sharpness.
      if (calm > 2 && f < 42 && !document.hidden) { if (fur > 8) fur -= 3; else if (sharp > 1) sharp = Math.max(1, Math.min(devicePixelRatio, sharp) - .35); calm = 0; }
    }
    document.body.dataset.ready = 'yes'; requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
start().catch(error => { console.error(error); fail(T.bad); });

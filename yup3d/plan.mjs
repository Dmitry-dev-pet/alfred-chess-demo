// How Yup moves a piece: the whole way of his hand, body, elbows and eyes for any carry on the board, worked out in the browser.
import {Body, fingers, clamp, soft, sub, add, len, unit, dot, cross, mix, mm, mt, mv, rot, rz, quat, SG} from './body.mjs';
const {max, min, abs, hypot, floor, round, PI, exp, sin, cos, sqrt, atan2, acos} = Math, DEG = 180 / PI;
export const YB = -.521, TOP = .57995, C = .0527;              // the middle of the board, the height of the stone, the side of a square
export const PLATE = C * 4.58, THICK = .0048, BRIM = [C * 4.36, C * 4.58, .0080], RISE = .004, ground = (x, y) => -RISE * soft((max(abs(x), abs(y - YB)) - PLATE) / .012 + .5);      // the board: half its side, a flat piece, the board itself; beside it everything lies lower, on the stone. BRIM: its frame, from where to where and how high
export const FPS = 60, REST_LEAN = .25; const MOST = 1.45, SHARE = .87, LEAST = .955;
export const up = (a, b, t) => soft((t - a) / (b - a));
export const square = (file, rank) => [(file - 3.5) * C, YB + (rank - 3.5) * C];     // file 0 = a at his right, rank 0 = the player's

// plain: the pieces are the flat ones, on magnets; otherwise the carved ones stand on the same board
export class Planner {
  constructor(data, order = [], plain = false) {                                       // {skel, grips: {p: {x, open}, ...}, nodes: {X, Y}, rest: {L, R}, points: {v, b, w}, outline: {p: {h, r}, ...}}
    this.plain = plain; if (plain) data = {...data, outline: Object.fromEntries(Object.keys(data.outline).map(k => [k, {h: THICK, r: new Array(60).fill(C * .40)}]))}; this.d = data; this.B = new Body(data.skel, order); const A = this.B.arm.R, f = unit([0, -.8, -.6]), n = unit(add([0, 0, -1], f, f[2]));
    this.Rb = {}; for (const q of 'LR') { const a = this.B.arm[q], cols = (x, y) => { const z = cross(x, y); return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]]; }; this.Rb[q] = mm(cols(f, n), mt(cols(a.f0, a.n0))); }
    const p = data.points; this.pts = p.v; this.pb = p.b; this.pw = p.w; this.N = p.v.length / 3; this.chainInv = A.chain;
    this.restPose = {R: this.world('R', data.rest.R, 0, [-.262, YB + .345, TOP]), L: this.world('L', data.rest.L, 0, [.262, YB + .345, TOP])}; this.floorRest();
    this.elbowRest = {}; for (const q of 'LR') this.elbowRest[q] = this.elbows(q, [this.still(q)], [], null)[0];
  }
  // ---- the grip of a kind of piece at a place of the board, between the places it was fitted at
  grip(kind, xy, open) { return this.plain ? this.press(xy, open) : this.pinch(kind, xy, open); }
  // On a magnet: the finger tips lie on its upper half and press; open: a little above it.
  press(xy, open) {
    const x = this.pinch('p', xy, false), P = [xy[0], xy[1], TOP + ground(...xy)], p = this.skin(this.world('R', x, 0, P)); let lo = 9, a = 0, b = 0, n = 0; for (let k = 2; k < p.length; k += 3) lo = min(lo, p[k]); for (let k = 0; k < p.length; k += 3) if (p[k + 2] < lo + .007) { a += p[k]; b += p[k + 1]; n++; }
    x[3] += 20 * (P[0] - a / n); x[4] += 20 * (P[1] + .012 - b / n); x[5] += 20 * (P[2] + THICK - .0004 - lo + (open ? .014 : 0)); return x;
  }
  pinch(kind, xy, open) {
    const {X, Y} = this.d.nodes, G = this.d.grips[kind][open ? 'open' : 'x'], find = (a, v) => { const up_ = a[1] > a[0]; let i = 0; while (i < a.length - 2 && (up_ ? v > a[i + 1] : v < a[i + 1])) i++; return [i, clamp((v - a[i]) / (a[i + 1] - a[i]), 0, 1)]; };
    const [i, u] = find(X, xy[0]), [j, w] = find(Y, xy[1] - YB), at = (r, c) => G[r * X.length + c], o = new Array(27);
    for (let k = 0; k < 27; k++) o[k] = (at(j, i)[k] * (1 - u) + at(j, i + 1)[k] * u) * (1 - w) + (at(j + 1, i)[k] * (1 - u) + at(j + 1, i + 1)[k] * u) * w; return o;
  }
  world(q, x, yaw, P) { const M = rz(yaw * DEG), R = mm(mm(M, rot(x)), this.Rb[q]), t = add(mv(M, [x[3] / 20, x[4] / 20, x[5] / 20]), P); return {R, q: quat(R), t, f: x.slice(6)}; }
  // The skin of the right hand at 440 points; W is where the wrist is.
  skin(pose) {
    const B = this.B, A = B.arm.R, rel = fingers(B, 'R', [0, 0, 0, 0, 0, 0, ...pose.f]), ways = [], ats = []; A.chain.forEach((b, i) => { const par = i % 3 ? {w: ways[i - 1], p: ats[i - 1]} : {w: B.R0[B.up[b]], p: B.P0[B.up[b]]}; ways.push(mm(par.w, rel[i])); ats.push(add(par.p, mv(par.w, B.LP[b]))); });
    const M = A.chain.map((b, i) => { const m = mm(ways[i], mt(B.R0[b])); return [m, sub(ats[i], mv(m, B.P0[b]))]; }), o = new Float64Array(this.N * 3), {pts, pb, pw} = this;
    for (let k = 0; k < this.N; k++) { const v = [pts[k * 3], pts[k * 3 + 1], pts[k * 3 + 2]], own = 1 - pw[k * 3] - pw[k * 3 + 1] - pw[k * 3 + 2]; let x = v[0] * own, y = v[1] * own, z = v[2] * own; for (let j = 0; j < 3; j++) { const w = pw[k * 3 + j]; if (!w) continue; const [m, s] = M[pb[k * 3 + j]]; x += w * (m[0] * v[0] + m[1] * v[1] + m[2] * v[2] + s[0]); y += w * (m[3] * v[0] + m[4] * v[1] + m[5] * v[2] + s[1]); z += w * (m[6] * v[0] + m[7] * v[1] + m[8] * v[2] + s[2]); }
      const g = add(mv(pose.R, [x - A.W0[0], y - A.W0[1], z - A.W0[2]]), pose.t); o[k * 3] = g[0]; o[k * 3 + 1] = g[1]; o[k * 3 + 2] = g[2]; }
    return o;
  }
  floorRest() { const p = this.skin(this.restPose.R); let lo = 9; for (let k = 2; k < p.length; k += 3) lo = min(lo, p[k]); this.restPose.R.t[2] += TOP - RISE + .0006 - lo; this.restPose.L.t[2] = this.restPose.R.t[2]; }
  // Distance from a point to a standing piece (a body of turning), minus inside.
  gap(x, y, z, pc) {
    const O = this.d.outline[pc.kind.toLowerCase()], rho = hypot(x - pc.x, y - pc.y), h = z - TOP - (pc.z || 0), u = clamp(h / O.h, 0, 1) * 59, i = min(58, floor(u)), r = O.r[i] + (O.r[i + 1] - O.r[i]) * (u - i); return h > O.h ? hypot(max(0, rho - O.r[59]), h - O.h) : max(rho - r, h - O.h);
  }
  near(list, x, y, r) { return list.filter(p => abs(p.x - x) < r && abs(p.y - y) < r); }
  // How deep a hand is in the pieces: the sum for choosing, and the deepest, metres.
  inside(p, list) { let s = 0, deep = -1; for (const pc of list) { const H = TOP + (pc.z || 0) + this.d.outline[pc.kind.toLowerCase()].h; for (let k = 0; k < p.length; k += 3) { if (p[k + 2] > H + .002 || abs(p[k] - pc.x) > .022 || abs(p[k + 1] - pc.y) > .022) continue; const g = this.gap(p[k], p[k + 1], p[k + 2], pc); if (g < .0015) s += (.0015 - g) ** 2; if (-g > deep) deep = -g; } } return {s, deep}; }
  // At a place: the turn of the hand about the piece at which its fingers pass between the neighbours.
  yaw(kind, xy, others) {
    if (this.plain) return 0;
    const list = this.near(others, xy[0], xy[1], .16), P = [xy[0], xy[1], TOP + ground(...xy)], gx = this.grip(kind, xy, false), go = this.grip(kind, xy, true); if (!list.length) return 0; let best = null;
    const base = [this.skin(this.world('R', gx, 0, P)), this.skin(this.world('R', go, 0, P))], round_ = kind.toLowerCase() !== 'n';
    for (let a = round_ ? -55 : 0; a <= (round_ ? 55 : 0); a += 5) { const c = cos(a / DEG), s = sin(a / DEG); let cost = (a / 40) ** 2 + (a > 30 ? ((a - 30) / 12) ** 2 : 0); for (const [n, b] of base.entries()) { const p = new Float64Array(b.length); for (let k = 0; k < b.length; k += 3) { const x = b[k] - P[0], y = b[k + 1] - P[1]; p[k] = P[0] + c * x - s * y; p[k + 1] = P[1] + s * x + c * y; p[k + 2] = b[k + 2]; } cost += (n ? .6 : 1) * 4e4 * this.inside(p, list).s; } if (!best || cost < best[0]) best = [cost, a]; }
    return best[1] / DEG;
  }
  // ---- the elbow: the turn of the arm about the line shoulder - wrist, chosen over the whole way at once
  still(q) { const s = {lean: REST_LEAN, to: 0, fwd: 0, breath: 0}, P = this.restPose[q]; return {sh: this.B.trunk(s).shoulder(q), W: P.t, R: P.R, eyes: this.B.crown(s, 0, 20).eyes, H: this.B.face.H, dt: .05, pieces: []}; }
  circle(sh, W) { const d = sub(W, sh), L = len(d), u = [d[0] / L, d[1] / L, d[2] / L], e1 = unit(add([0, 0, -1], u, u[2])), e2 = cross(u, e1); return {u, L, e1, e2}; }
  elbows(q, S, out, ends) {
    const B = this.B, A = B.arm[q], sg = SG[q], LA = B.a, LB = B.b, M = 60, n = S.length, cost = S.map(s => {
      const {u, L, e1, e2} = this.circle(s.sh, s.W), Lc = min(L, .995 * (LA + LB)), al = (LA * LA + Lc * Lc - LB * LB) / (2 * Lc), off = sqrt(max(LA * LA - al * al, 1e-8)), fi = mv(s.R, A.f0), pa = mv(s.R, A.n0), row = new Float64Array(M), hc = add(s.eyes, mv(s.H, [0, .075, .02]));
      const list = s.pieces.filter(p => min(abs(p.x - s.W[0]), abs(p.x - s.sh[0])) < .2);
      for (let k = 0; k < M; k++) {
        const c = cos(k * 2 * PI / M), z = sin(k * 2 * PI / M), po = [0, 1, 2].map(i => e1[i] * c + e2[i] * z), E = [0, 1, 2].map(i => s.sh[i] + u[i] * al + po[i] * off), f = unit(sub(s.W, E)), be = acos(clamp(dot(f, fi), -1, 1)) * DEG, a = unit(cross(unit(sub(E, s.sh)), f)), b = unit(add(pa, f, -dot(pa, f))); let tw = atan2(dot(cross(a, b), f), dot(a, b)) * DEG, m = q === 'L' ? tw : ((180 - tw + 540) % 360) - 180, pen = 0;
        for (const v of [.35, .55, .75, .92]) { const r = .046 - .020 * v, p = [0, 1, 2].map(i => E[i] + (s.W[i] - E[i]) * v); if (abs(p[0]) < .36 && abs(p[1] - YB) < .36) pen += max(0, TOP + r - p[2]); let w = 0; for (const pc of list) { const H = this.d.outline[pc.kind.toLowerCase()].h, rh = hypot(p[0] - pc.x, p[1] - pc.y), ab = TOP + H - p[2], g = ab > 0 ? rh - .012 : hypot(max(rh - .010, 0), ab); w = max(w, r + .003 - g); } pen += w; }
        const hs = clamp(dot(sub(hc, E), f), 0, LB), gh = len(sub(add(E, f, hs), hc)), ph = max(0, .135 - gh), high = max(0, E[2] - s.sh[2] + .03), inn = max(0, -.02 - (E[0] - s.sh[0]) * sg);
        row[k] = min(400, (be / 22) ** 2 + (max(0, be - 35) / 8) ** 2 + (max(0, abs(m) - 62) / 14) ** 2 + (pen * 400) ** 2 + (ph * 1000 / 6) ** 2 + (high * 1000 / 30) ** 2 + (inn * 1000 / 30) ** 2);
      }
      return row;
    });
    if (!ends) return [cost[0].indexOf(min(...cost[0])) * 2 * PI / M];
    const s0 = round(ends / (2 * PI) * M) % M; let c = new Float64Array(M).fill(1e9); c[s0] = 0; const back = []; for (let k = 1; k < n; k++) { const o = new Float64Array(M), b = new Int16Array(M); for (let j = 0; j < M; j++) { let v = 1e18, w = 0; for (let i = 0; i < M; i++) { const d = abs(i - j), g = min(d, M - d) * 360 / M, e = c[i] + g * g / S[k].dt / 1500; if (e < v) { v = e; w = i; } } o[j] = v + cost[k][j] * S[k].dt / .05; b[j] = w; } back.push(b); c = o; }
    const path = [s0]; for (let k = n - 1; k > 0; k--) path.push(back[k - 1][path.at(-1)]); path.reverse(); const a = path.map(i => i * 2 * PI / M); for (let k = 1; k < n; k++) a[k] += 2 * PI * round((a[k - 1] - a[k]) / (2 * PI)); return a;
  }
  // ---- the whole turn. pieces: [{id, kind, x, y}] (kind: letter, N for the player's knight); carries: [{id, to: [x, y], beside}] ; feint: only reach over the piece and go back.
  plan(pieces, carries, {feint = null} = {}) {
    const st = new Map((pieces = pieces.map(p => ({...p, z: ground(p.x, p.y)}))).map(p => [p.id, {...p}])), keys = [], R0 = this.restPose.R, key = (t, pose, name, lift = 0) => { let q = pose.q; const l = keys.at(-1); if (l && l.q.reduce((s, v, i) => s + v * q[i], 0) < 0) q = q.map(v => -v); keys.push({t, q, p: pose.t, f: pose.f, name, lift}); }, moved = (p, d) => ({...p, t: add(p.t, d)}), jobs = []; let t = .05; key(0, R0, 'rest');
    const work = feint ? [{id: feint, to: null}] : carries; key(t, R0, 'leave'); let from = R0.t, fresh = true;
    for (const c of work) {
      const me = st.get(c.id), A = [me.x, me.y], others = [...st.values()].filter(p => p.id !== c.id), P = [A[0], A[1], TOP + ground(...A)], ya = this.yaw(me.kind, A, others), open = this.world('R', this.grip(me.kind, A, true), ya, P), over = moved(open, [0, .012, .055]);
      const way = hypot(...sub(over.t, from)); t += fresh ? .20 + .55 * way : .16 + .75 * way; key(t, over, 'above', fresh ? .055 : .02);
      if (feint) { t += .16; key(t, moved(open, [0, .004, .022]), 'open'); t += .22; key(t, moved(open, [0, .004, .022]), 'holds'); t += .95; key(t, moved(open, [0, .004, .024]), 'stands'); t += .2; key(t, over, 'up'); jobs.push({id: c.id, A, B: A, go: 1e9, come: 1e9, touch: t - 1.4, off: t - .2, feint: true, others}); from = over.t; break; }
      t += .165; key(t, open, 'open'); t += this.plain ? .11 : .065; const touch = t, xa = this.grip(me.kind, A, false); key(t, this.world('R', xa, ya, P), 'touch'); t += .09; const go = t, B = c.to, D = hypot(B[0] - A[0], B[1] - A[1]), yb = this.yaw(me.kind, B, others), xb = this.grip(me.kind, B, false), way2 = this.hop(me, A, B, xa, xb, ya, yb, others); const T = clamp(.40 + 1.25 * D + 1.3 * way2, .50, 1.05); key(go, this.world('R', xa, ya, P), 'holds'); t += T; const PB = [B[0], B[1], TOP + ground(...B)]; key(t, this.world('R', xb, yb, PB), 'slides'); const come = t; t += .10; key(t, this.world('R', xb, yb, PB), 'stands'); const off = t, op = this.world('R', this.grip(me.kind, B, true), yb, PB); t += .085; key(t, op, 'opens'); t += .15; const high = moved(op, [0, .010, .060]); key(t, high, 'up');
      jobs.push({id: c.id, kind: me.kind, A, B, touch, go, come, off, xa, xb, ya, yb, hop: way2, others}); me.x = B[0]; me.y = B[1]; me.z = ground(...B); from = high.t; fresh = false;
    }
    t += .30 + .45 * hypot(...sub(R0.t, from)); key(t, R0, 'home', .045); const end = t, n = Math.ceil((end + .35) * FPS) + 1, T = Float64Array.from({length: n}, (_, i) => i / FPS); key(end + 1, R0, 'rest');
    // the hand through the keys: it does not stop at those on the way
    const still = keys.map(k => !['above', 'open', 'up'].includes(k.name) || !!feint && k.name === 'open'), K = keys.length, flow = (get, D) => { const v = keys.map(() => new Array(D).fill(0)); for (let j = 1; j < K - 1; j++) if (!still[j]) for (let c = 0; c < D; c++) { const a = (get(keys[j])[c] - get(keys[j - 1])[c]) / (keys[j].t - keys[j - 1].t), b = (get(keys[j + 1])[c] - get(keys[j])[c]) / (keys[j + 1].t - keys[j].t); v[j][c] = a * b > 0 ? 2 * a * b / (a + b) : 0; }
      return Array.from(T, (x, k) => { const i = seg[k], e = keys[i + 1].t - keys[i].t, u = clamp((x - keys[i].t) / e, 0, 1), a = get(keys[i]), b = get(keys[i + 1]); return a.map((q, c) => q * (1 + 2 * u) * (1 - u) ** 2 + e * v[i][c] * u * (1 - u) ** 2 + b[c] * u * u * (3 - 2 * u) + e * v[i + 1][c] * u * u * (u - 1)); }); };
    const seg = Array.from(T, x => { let i = 0; while (i < K - 2 && x >= keys[i + 1].t) i++; return i; }); const Q = flow(k => k.q, 4), Pw = flow(k => k.p, 3), F = flow(k => k.f, 21);
    T.forEach((x, k) => { const i = seg[k], b = keys[i + 1]; if (!b.lift) return; let u = clamp((x - keys[i].t) / (b.t - keys[i].t), 0, 1); u = b.name === 'home' ? 1 - (1 - u) ** .68 : u ** .68; Pw[k][2] += 1.5 * b.lift * 16 * u * u * (1 - u) ** 2; });
    // while he carries, the hand rides on the piece exactly
    const tracks = jobs.filter(j => !j.feint).map(j => { const p = new Float32Array(n * 4); for (let k = 0; k < n; k++) { const u = clamp((T[k] - j.go) / (j.come - j.go), 0, 1), {xy, z, s} = this.path(j, u), yaw = (j.yb - j.ya) * s; p.set([xy[0], xy[1], z, yaw], k * 4); if (T[k] >= j.go && T[k] <= j.come) { const w = this.world('R', mix(j.xa, j.xb, s), j.ya + yaw, [xy[0], xy[1], TOP + z]); if (w.q.reduce((a, v, i) => a + v * Q[k][i], 0) < 0) w.q = w.q.map(v => -v); Q[k] = w.q; Pw[k] = w.t; F[k] = w.f; } } return {id: j.id, go: j.go, come: j.come, p}; });
    for (const q of Q) { const l = hypot(...q); for (let c = 0; c < 4; c++) q[c] /= l; } const RT = Q.map(unquat), pose = k => ({R: RT[k], t: Pw[k], f: F[k]}), board = x => { const m = new Map(pieces.map(p => [p.id, p])); for (const j of jobs) if (!j.feint && x >= j.go) { if (x <= j.come + .02) m.delete(j.id); else m.set(j.id, {id: j.id, kind: j.kind, x: j.B[0], y: j.B[1], z: ground(...j.B)}); } return [...m.values()]; };
    // between two places the grip is a mixture of two, and the thumb may lose the piece: press it on again
    for (const j of jobs) {
      if (j.feint || this.plain || j.kind.toLowerCase() === 'n') continue; const track = tracks.find(t => t.go === j.go), a = max(0, Math.ceil(j.touch * FPS)), b = min(n - 1, floor(j.off * FPS)), ks = [], fix = []; let d = [0, 0, 0, 0, 0];
      const gap = (k, d) => { const f = [...F[k]]; for (let i = 0; i < 5; i++) f[16 + i] += d[i]; const p = this.skin({...pose(k), f}), o = {kind: j.kind, x: track.p[k * 4], y: track.p[k * 4 + 1], z: track.p[k * 4 + 2]}; let g = 9; for (let i = 0; i < 180; i += 3) g = min(g, this.gap(p[i], p[i + 1], p[i + 2], o)); return g; };
      for (let k = a; k <= b; k += 4) { for (let r = 0; r < 4; r++) { const g = gap(k, d) + .0006; if (abs(g) < .0006) break; const s = d.map((_, i) => (gap(k, d.map((v, c) => c === i ? v + .03 : v)) + .0006 - g) / .03), l = s.reduce((t, v) => t + v * v, 0); if (l < 1e-9) break; d = d.map((v, i) => clamp(v - clamp(s[i] * g / l, -.25, .25), -.9, .9)); } ks.push(k); fix.push(d); }
      if (!ks.length) continue; const D = [0, 1, 2, 3, 4].map(c => { const v = new Float64Array(n); for (let k = 0; k < n; k++) { const x = (k - a) / 4, i = clamp(floor(x), 0, ks.length - 1), u = clamp(x - i, 0, 1), m = fix[i][c] * (1 - u) + fix[min(ks.length - 1, i + 1)][c] * u; v[k] = m * soft((k - a + 12) / 12) * soft((b + 12 - k) / 12); } return gauss(v, 1.6); }); for (let k = max(0, a - 14); k < min(n, b + 15); k++) { F[k] = [...F[k]]; for (let c = 0; c < 5; c++) F[k][16 + c] += D[c][k]; }
    }
    // in the air the hand goes over what stands in its way
    const free = Float64Array.from(T, x => { let w = 1; for (let i = 0; i < K; i++) if (keys[i].name === 'open') { const e = keys.findIndex((k, j) => j > i && ['opens', 'stands'].includes(k.name) && (feint || k.name === 'opens')); w = min(w, max(soft((keys[i].t - x) / .15), soft((x - keys[e].t) / .15))); } return w; }), need = new Float64Array(n), low = new Float64Array(n);
    for (let k = 0; k < n; k += 3) { const p = this.skin(pose(k)); let lo = 9, up_ = 0; for (let c = 0; c < p.length; c += 3) { lo = min(lo, p[c + 2]); low[k] = max(low[k], TOP + ground(p[c], p[c + 1]) + .0005 - p[c + 2]); } if (free[k] > .98) for (const pc of board(T[k])) { const H = TOP + this.d.outline[pc.kind.toLowerCase()].h; if (lo > H + .004) continue; for (let c = 0; c < p.length; c += 3) if (p[c + 2] < H + .004 && abs(p[c] - pc.x) < .024 && abs(p[c + 1] - pc.y) < .024 && this.gap(p[c], p[c + 1], p[c + 2], pc) < .004) up_ = max(up_, H + .005 - p[c + 2]); } need[k] = up_; low[k + 1] = low[k + 2] = low[k]; }
    { const S = [0, 1, 2].map(c => gauss(Pw.map(p => p[c]), 2.5)); for (let k = 0; k < n; k++) for (let c = 0; c < 3; c++) Pw[k][c] += (S[c][k] - Pw[k][c]) * free[k]; }
    const env = (v, r, s) => { const m = v.map((_, i) => { let q = 0; for (let j = max(0, i - r); j <= min(n - 1, i + r); j++) q = max(q, v[j]); return q; }); return gauss(m, s); }, lift = env(need, 9, 4), floor_ = env(low, 5, 2.2); for (let k = 0; k < n; k++) Pw[k][2] += lift[k] * free[k] + floor_[k];
    // ---- the body goes with the hand; for a flat piece the hand comes down lower and sooner, so does the body
    const busy = new Float64Array(n), to = new Float64Array(n), fw = new Float64Array(n), first = jobs[0], last = jobs.at(-1), soon = this.plain ? .10 : 0, wA = max(.05, first.touch - .50 - soon), act = x => up(wA, first.touch - .12 - soon, x) * (1 - up(last.off + .02, end + .02, x)); let px = first.A[0];
    const at = k => { const x = T[k]; let p = jobs[0].A, y0 = min(jobs[0].A[1], jobs[0].B[1]); for (const j of jobs) { if (x < j.go && j !== jobs[0]) { const b = jobs[jobs.indexOf(j) - 1]; if (x >= b.come) { const u = up(b.off, j.touch, x); p = mix(b.B, j.A, u); } } else if (x >= j.go) p = this.path(j, clamp((x - j.go) / (j.come - j.go), 0, 1)).xy; } return p; };
    for (let k = 0; k < n; k++) { const a = act(T[k]), p = at(k); to[k] = clamp(p[0], -.25, .25) * a; fw[k] = a * (1 + .55 * clamp((-.56 - p[1]) / .08, 0, 1)); busy[k] = up(.05, first.touch - .12, T[k]) * (1 - up(last.off + .08, end + .05, T[k])); }
    const TO = gauss(to, 4.8), BU = gauss(busy, 6), FW = gauss(fw, 4.8), lean = new Float64Array(n), least = new Float64Array(n), B = this.B, reach = (k, l) => len(sub(Pw[k], B.trunk({lean: l, to: TO[k], fwd: FW[k] * clamp(l, .25, 1.1), breath: 0}).shoulder('R'))) / (B.a + B.b), find = (k, lim) => { let a = REST_LEAN - .15, b = MOST; if (reach(k, a) <= lim) return a; if (reach(k, b) > lim) { let m = b, r = 9; for (let l = .8; l <= MOST; l += .13) { const v = reach(k, l); if (v < r) { r = v; m = l; } } return m; } for (let i = 0; i < 7; i++) { const m = (a + b) / 2; reach(k, m) <= lim ? b = m : a = m; } return b; };
    for (let k = 0; k < n; k += 3) { const a = act(T[k]), l = find(k, SHARE), g = find(k, LEAST); for (let j = k; j < min(n, k + 3); j++) { lean[j] = REST_LEAN * (1 - a) + max(l, .3) * a; least[j] = g; } }
    const LE = gauss(lean, 7), LS = env(least, 4, 3); for (let k = 0; k < n; k++) LE[k] = min(MOST, max(LE[k], LS[k] * (act(T[k]) > .02 ? 1 : 0))); const LN = gauss(LE, 2.5), FD = FW.map((v, k) => v * clamp(LN[k], .25, 1.1));
    // the hand he leans on goes forward with him
    const LP = Array.from(T, (_, k) => { const s = clamp((LN[k] - .45) / .8, 0, 1), p = this.restPose.L.t; return [p[0] + .052 * s, p[1] - .070 * s, p[2]]; });
    // ---- the elbows
    const step = 3, elbow = {}; for (const q of 'LR') { const S = [], ks = []; for (let k = 0; k < n; k += step) { ks.push(k); const s = {lean: LN[k], to: TO[k], fwd: FD[k], busy: BU[k], breath: 0}; const sh = B.trunk(s).shoulder(q), fc = B.crown(s, 0, 30 * act(T[k]) + 10), pose_ = q === 'R' ? pose(k) : {R: this.restPose.L.R, t: LP[k]}; S.push({sh, W: pose_.t, R: pose_.R, eyes: fc.eyes, H: fc.H, dt: step / FPS, pieces: board(T[k])}); } const a = this.elbows(q, S, null, this.elbowRest[q] || 1e-9); const f = Float64Array.from(T, (_, k) => { const i = min(ks.length - 2, floor(k / step)), u = clamp(k / step - i, 0, 1); return a[i] * (1 - u) + a[i + 1] * u; }); elbow[q] = gauss(f, 4); }
    // ---- where he looks: 0 the board, then the piece, its new place, the player
    const looks = [{t: 0, p: [first.A[0], first.A[1], TOP + .045]}]; jobs.forEach((j, i) => { if (i) looks.push({t: j.touch - .30, p: [j.A[0], j.A[1], TOP + .045]}); }); if (!feint) looks.push({t: last.off + .28, p: 'you'}); else looks.push({t: last.off - .35, p: 'you'});
    const ride = Float32Array.from({length: n * 4}, () => 0); for (let k = 0; k < n; k++) for (const j of jobs) if (!j.feint) { const w = up(j.go - .03, j.go + .05, T[k]) * (1 - up(j.off, j.off + .06, T[k])); if (w > 0) { const {xy, z} = this.path(j, clamp((T[k] + .075 - j.go) / (j.come - j.go), 0, 1)); ride.set([xy[0], xy[1], TOP + .035 + .8 * z, w], k * 4); } }
    const flat = (a, d) => { const o = new Float32Array(a.length * d); a.forEach((v, i) => o.set(v, i * d)); return o; };
    return {n, end, q: flat(Q, 4), p: flat(Pw, 3), f: flat(F, 21), lp: flat(LP, 3), lean: Float32Array.from(LN), to: Float32Array.from(TO), fwd: Float32Array.from(FD), busy: Float32Array.from(BU), eL: Float32Array.from(elbow.L), eR: Float32Array.from(elbow.R), ride, looks, tracks, jobs: jobs.map(j => ({id: j.id, A: j.A, B: j.B, touch: j.touch, go: j.go, come: j.come, off: j.off, hop: j.hop, ya: j.ya, yb: j.yb, feint: !!j.feint}))};
  }
  // The way of a carried piece: up, over, down.
  path(j, u) { const w = clamp((j.hop - .045) / .06, 0, 1), a = .14 + .08 * w, e = .42 - .10 * w, s = soft((u - a) / (1 - 2 * a)), xy = [j.A[0] + (j.B[0] - j.A[0]) * s, j.A[1] + (j.B[1] - j.A[1]) * s], z = j.hop * soft(u / e) * soft((1 - u) / e) + ground(...xy); return {xy, z, s}; }
  // How high it has to go for the hand and the piece to pass over the others.
  hop(me, A, B, xa, xb, ya, yb, others) {
    if (this.plain) { if (ground(...A) + ground(...B) < 0) return .026; const d = [B[0] - A[0], B[1] - A[1]], l = max(1e-9, d[0] ** 2 + d[1] ** 2); return others.some(p => { const u = clamp(((p.x - A[0]) * d[0] + (p.y - A[1]) * d[1]) / l, 0, 1); return hypot(p.x - A[0] - u * d[0], p.y - A[1] - u * d[1]) < C * .74; }) ? .013 : 0; }       // he leads it over the board, and lifts it over the others
    const O = this.d.outline[me.kind.toLowerCase()], j = {A, B}, line = others.filter(p => { const d = [B[0] - A[0], B[1] - A[1]], u = clamp(((p.x - A[0]) * d[0] + (p.y - A[1]) * d[1]) / max(1e-9, d[0] ** 2 + d[1] ** 2), 0, 1); return hypot(p.x - A[0] - u * d[0], p.y - A[1] - u * d[1]) < .15; }), us = [.14, .22, .30, .38, .46, .54, .62, .70, .78, .86], poses = us.map(u => { j.hop = .09; const {s} = this.path(j, u); return [s, this.skin(this.world('R', mix(xa, xb, s), ya + (yb - ya) * s, [A[0] + (B[0] - A[0]) * s, A[1] + (B[1] - A[1]) * s, TOP]))]; }); const ends = max(this.inside(poses[0][1], line).deep, this.inside(poses.at(-1)[1], line).deep, .0005);
    for (let h = .024; h <= .130; h += .012) { j.hop = h; let bad = 0; us.forEach((u, i) => { const {xy, z} = this.path(j, u), p = Float64Array.from(poses[i][1]); for (let k = 2; k < p.length; k += 3) p[k] += z; bad = max(bad, this.inside(p, line).deep - ends); }); for (let u = 0; u <= 1; u += .02) { const {xy, z} = this.path(j, u), far = max(abs(xy[0]), abs(xy[1] - YB)); if (far > BRIM[0] - O.r[0] && far < BRIM[1] + O.r[0] && z < BRIM[2] + .0015) bad = 1; for (const pc of line) if (z < this.d.outline[pc.kind.toLowerCase()].h + .003) bad = max(bad, .0315 - hypot(xy[0] - pc.x, xy[1] - pc.y)); } if (bad < .0012) return h; }
    return .13;
  }
}
export function unquat(q) { const [x, y, z, w] = q; return [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]; }
function gauss(v, s) { const n = v.length, r = Math.ceil(3 * s), g = []; let t = 0; for (let i = -r; i <= r; i++) { g.push(exp(-.5 * (i / s) ** 2)); t += g.at(-1); } return Float64Array.from({length: n}, (_, i) => { let o = 0; for (let j = -r; j <= r; j++) o += v[clamp(i + j, 0, n - 1)] * g[j + r]; return o / t; }); }

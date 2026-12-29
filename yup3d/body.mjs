// Yup's skeleton worked out live: how he bends, where his arms and head go. Metres, z up; he faces -y, his left is +x.
// 3x3 matrices are plain arrays by rows.
const RAD = Math.PI / 180, {sin, cos, sqrt, max, min, atan2, acos, abs, hypot, PI} = Math;
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v, ease = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }, soft = x => { x = clamp(x, 0, 1); return x * x * x * (10 - 15 * x + 6 * x * x); };
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b, k = 1) => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = a => hypot(a[0], a[1], a[2]), unit = a => { const l = max(len(a), 1e-9); return [a[0] / l, a[1] / l, a[2] / l]; }, mix = (a, b, u) => a.map((v, i) => v + (b[i] - v) * u);
export const mm = (a, b) => { const o = new Array(9); for (let r = 0; r < 9; r += 3) for (let c = 0; c < 3; c++) o[r + c] = a[r] * b[c] + a[r + 1] * b[3 + c] + a[r + 2] * b[6 + c]; return o; };
export const mt = a => [a[0], a[3], a[6], a[1], a[4], a[7], a[2], a[5], a[8]], mv = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
export const rx = d => { const c = cos(d * RAD), s = sin(d * RAD); return [1, 0, 0, 0, c, -s, 0, s, c]; }, ry = d => { const c = cos(d * RAD), s = sin(d * RAD); return [c, 0, s, 0, 1, 0, -s, 0, c]; }, rz = d => { const c = cos(d * RAD), s = sin(d * RAD); return [c, -s, 0, s, c, 0, 0, 0, 1]; };
export const turn = (yaw, pitch, roll) => mm(mm(rz(yaw), rx(pitch)), ry(roll));
export function spun(k, a) { const s = sin(a), c = 1 - cos(a), [x, y, z] = k; return [1 - c * (y * y + z * z), c * x * y - s * z, c * x * z + s * y, c * x * y + s * z, 1 - c * (x * x + z * z), c * y * z - s * x, c * x * z - s * y, c * y * z + s * x, 1 - c * (x * x + y * y)]; }
export const rot = v => { const a = len(v); return a < 1e-9 ? [1, 0, 0, 0, 1, 0, 0, 0, 1] : spun([v[0] / a, v[1] / a, v[2] / a], a); };
function frame(dir, pole) { const d = unit(dir), k = dot(pole, d), p = unit([pole[0] - d[0] * k, pole[1] - d[1] * k, pole[2] - d[2] * k]), q = cross(d, p); return [d[0], p[0], q[0], d[1], p[1], q[1], d[2], p[2], q[2]]; }
export function quat(m, o = [0, 0, 0, 0], at = 0) {          // x y z w
  const t = m[0] + m[4] + m[8]; let x, y, z, w, s;
  if (t > 0) { s = sqrt(t + 1) * 2; w = s / 4; x = (m[7] - m[5]) / s; y = (m[2] - m[6]) / s; z = (m[3] - m[1]) / s; }
  else if (m[0] > m[4] && m[0] > m[8]) { s = sqrt(1 + m[0] - m[4] - m[8]) * 2; w = (m[7] - m[5]) / s; x = s / 4; y = (m[1] + m[3]) / s; z = (m[2] + m[6]) / s; }
  else if (m[4] > m[8]) { s = sqrt(1 + m[4] - m[0] - m[8]) * 2; w = (m[2] - m[6]) / s; x = (m[1] + m[3]) / s; y = s / 4; z = (m[5] + m[7]) / s; }
  else { s = sqrt(1 + m[8] - m[0] - m[4]) * 2; w = (m[3] - m[1]) / s; x = (m[2] + m[6]) / s; y = (m[5] + m[7]) / s; z = s / 4; }
  o[at] = x; o[at + 1] = y; o[at + 2] = z; o[at + 3] = w; return o;
}
export const SIDES = ['L', 'R'], SG = {L: 1, R: -1};
const TORSO = ['DEF-spine.01', 'DEF-spine.02', 'DEF-spine.03', 'DEF-spine.04'], NECK = ['DEF-neck.01', 'DEF-neck.02', 'DEF-head'], FINGERS = ['index', 'middle', 'ring', 'pinky'];

export class Body {
  // skel: {names, parent, rest: 12 numbers by rows}, order: the bones the skin is bound to
  constructor(skel, order) {
    this.n = skel.names.length; this.id = new Map(skel.names.map((n, i) => [n, i])); this.up = skel.parent.map(p => p === null ? -1 : this.id.get(p));
    this.R0 = skel.rest.map(m => [m[0], m[1], m[2], m[4], m[5], m[6], m[8], m[9], m[10]]); this.P0 = skel.rest.map(m => [m[3], m[7], m[11]]);
    this.LR = this.up.map((u, i) => u < 0 ? this.R0[i] : mm(mt(this.R0[u]), this.R0[i])); this.LP = this.up.map((u, i) => u < 0 ? this.P0[i] : mv(mt(this.R0[u]), sub(this.P0[i], this.P0[u])));
    this.used = order.map(n => this.id.get(n)); const need = new Set(); for (let i of this.used) for (; i >= 0; i = this.up[i]) need.add(i);
    this.list = [...need].sort((a, b) => this.depth(a) - this.depth(b)); const at = n => this.P0[this.id.get(n)], I = n => this.id.get(n);
    this.a = len(sub(at('DEF-forearm.L'), at('DEF-upper_arm.L'))); this.b = len(sub(at('DEF-hand.L'), at('DEF-forearm.L')));
    this.arm = {}; for (const s of SIDES) {
      const f0 = unit(sub(at(`DEF-f_middle.01.${s}`), at(`DEF-mc_middle.${s}`))), n0 = unit(cross(f0, sub(at(`DEF-mc_index.${s}`), at(`DEF-mc_pinky.${s}`)))).map(v => v * SG[s]), ax = cross(f0, n0), W0 = at(`DEF-hand.${s}`);
      const chain = [['thumb', 1], ['thumb', 2], ['thumb', 3], ...FINGERS.flatMap(f => [[f, 1], [f, 2], [f, 3]])].map(([f, j]) => I(f === 'thumb' ? `DEF-thumb.0${j}.${s}` : `DEF-f_${f}.0${j}.${s}`));
      this.arm[s] = {upper: I('DEF-upper_arm.' + s), fore: I('DEF-forearm.' + s), hand: I('DEF-hand.' + s), twist: I('DEF-forearm.twist.' + s), clav: I('DEF-clavicle.' + s), scap: I('DEF-scapula.' + s), eye: I('DEF-eye.' + s), thigh: I('DEF-thigh.' + s), shin: I('DEF-shin.' + s), foot: I('DEF-foot.' + s), f0, n0, ax, W0, chain, sg: SG[s], roll: 0, OV: chain.map(i => this.R0[this.up[i]])};
    }
    this.torso = TORSO.map(I); this.neck = NECK.map(I); this.pelvis = I('DEF-pelvis'); this.eyeMid = mix(at('DEF-eye.L'), at('DEF-eye.R'), .5); this.head0 = this.R0[this.neck[2]]; this.headLP = sub(this.eyeMid, this.P0[this.neck[2]]);
    this.way = new Array(this.n); this.at = new Array(this.n); this.turned = new Array(this.n); this.inside = new Array(this.n); this.spot = new Array(this.n);
  }
  depth(i) { let d = 0; while ((i = this.up[i]) >= 0) d++; return d; }
  set(i, m) { this.turned[i] = m; }
  facing(i) { if (this.way[i]) return this.way[i]; const u = this.up[i]; return this.way[i] = this.turned[i] ? mm(this.turned[i], this.R0[i]) : u < 0 ? this.LR[i] : mm(this.facing(u), this.inside[i] || this.LR[i]); }
  place(i) { if (this.at[i]) return this.at[i]; const u = this.up[i]; return this.at[i] = this.spot[i] || (u < 0 ? this.LP[i] : add(this.place(u), mv(this.facing(u), this.LP[i]))); }
  limb(upper, lower, end, target, pole) {
    const st = this.place(upper), a = len(this.LP[lower]), b = len(this.LP[end]), to = sub(target, st), far = len(to), L = clamp(far, abs(a - b) + .01, (a + b) * .995), F = frame(to, pole), al = (a * a + L * L - b * b) / (2 * L), off = sqrt(max(0, a * a - al * al));
    const d = [F[0], F[3], F[6]], p = [F[1], F[4], F[7]], joint = add([d[0] * al, d[1] * al, d[2] * al], p, off), tip = [d[0] * L, d[1] * L, d[2] * L], p0 = this.P0[upper], p1 = this.P0[lower], p2 = this.P0[end], line = unit(sub(p2, p0)), q = sub(p1, p0), bend = add(q, line, -dot(q, line));
    this.set(upper, mm(frame(joint, p), mt(frame(q, bend)))); this.set(lower, mm(frame(sub(tip, joint), p), mt(frame(sub(p2, p1), bend)))); return far - (a + b) * .995;
  }
  // The trunk alone: enough to know where the shoulders are.
  trunk(s) {
    for (const k of ['way', 'at', 'turned', 'inside', 'spot']) this[k].fill(undefined);
    const {lean, to = 0, fwd = 0, breath = 0} = s, U = clamp(lean - .8, 0, 1), hip = [0, 2 + 9 * lean + 8 * U, 0], chest = [15 * fwd + 25 * to + (s.sway || 0), 2 + 35 * lean + .9 * breath, 16 * to];
    this.spot[this.pelvis] = add(this.P0[this.pelvis], [.22 * to, .038 - .030 * lean - .10 * U, .072 + .03 * U]); this.set(this.pelvis, turn(...hip)); this.torso.forEach((b, i) => this.set(b, turn(...mix(hip, chest, (i + 1) / 4)))); this.chestTurn = chest; const C = this.chest = this.turned[this.torso[3]];
    for (const q of SIDES) { const A = this.arm[q], shrug = .8 * breath + 6 * (lean - .25); this.set(A.clav, mm(C, ry(-A.sg * shrug))); this.set(A.scap, mm(C, ry(-A.sg * 1.3 * shrug))); }
    return this;
  }
  shoulder(q) { return this.place(this.arm[q].upper); }
  // The neck and head for a wished turn (degrees); returns where the eyes are and which way the face looks.
  crown(s, yaw, pitch) {
    const head = [yaw, pitch, 10 * (s.to || 0) + (s.tilt || 0)], lift = mm(rz(11 * (s.fwd || 0)), rx(-(6 + 26 * (s.busy || 0))));
    this.neck.forEach((b, i) => { this.at[b] = this.way[b] = undefined; const m = turn(...mix(this.chestTurn, head, [.35, .7, 1][i])); this.set(b, i < 2 ? mm(lift, m) : m); });
    const H = this.turned[this.neck[2]]; return this.face = {H, eyes: add(this.place(this.neck[2]), mv(H, this.headLP))};
  }
  lookAt(s, target, head) {                                // head: {yaw, pitch}: moved towards the target in a few steps
    const yw = d => atan2(d[0], -d[1]) / RAD, pt = d => Math.asin(clamp(d[2], -1, 1)) / RAD;
    for (let i = 0; i < 4; i++) { const f = this.crown(s, head.yaw, head.pitch), d = unit(sub(target, f.eyes)), d0 = mv(f.H, [0, -1, 0]); head.yaw = clamp(head.yaw + clamp(.85 * yw(d) - yw(d0), -25, 25), -45, 45); head.pitch = clamp(head.pitch - (max(pt(d) + 13, -42) - pt(d0)) * .9, -30, 60); }
    return head;
  }
  hand(q, H) {                                              // H: {R, t, x (27 numbers of the grip) or rel, pole}
    const A = this.arm[q]; this.short = this.limb(A.upper, A.fore, A.hand, H.t, H.pole); const F = this.turned[A.fore], line = unit(mv(F, sub(this.P0[A.hand], this.P0[A.fore]))), flat = v => unit(add(v, line, -dot(v, line))), a = flat(mv(F, A.n0)), d = flat(mv(H.R, A.n0)); let r = atan2(dot(cross(a, d), line), dot(a, d)); r += 2 * PI * Math.round((A.roll - r) / (2 * PI)); if (abs(r) > 1.35 * PI) r -= 2 * PI * Math.sign(r); A.roll = r;
    this.set(A.hand, H.R); this.set(A.twist, mm(spun(line, .55 * r), F)); const rel = H.rel || fingers(this, q, H.x); A.chain.forEach((b, i) => { this.inside[b] = rel[i]; }); A.bend = acos(clamp(dot(line, mv(H.R, A.f0)), -1, 1)) / RAD;
  }
  eyes(yaw, pitch) { const m = mm(rz(yaw), rx(-pitch)); for (const q of SIDES) { const e = this.arm[q].eye, r = this.R0[e]; this.inside[e] = mm(mm(mm(this.LR[e], mt(r)), m), r); } }
  legs() { for (const q of SIDES) { const A = this.arm[q], h = rz(14 * A.sg), f = this.P0[A.foot]; this.limb(A.thigh, A.shin, A.foot, add([.105 * A.sg, -.140, .205], mv(h, [0, f[1], f[2]])), mv(h, [.30 * A.sg, -1, 0])); } }
  // All bones -> turns (xyzw) and shifts of the skin.
  write(Q, T) { this.used.forEach((i, j) => { const m = mm(this.facing(i), mt(this.R0[i])), p = sub(this.place(i), mv(m, this.P0[i])); quat(m, Q, j * 4); T[j * 3] = p[0]; T[j * 3 + 1] = p[1]; T[j * 3 + 2] = p[2]; }); }
}
// The grip: x[6..17] bends of four fingers (20 degrees), x[18..21] spreads (10 degrees), x[22..26] the thumb (half radians). Turns of 15 bones against their parents.
export function fingers(B, q, x) {
  const A = B.arm[q], out = new Array(15), th = x.slice(22, 27).map(v => v * .5), v = [[th[0], th[1], th[2]], [th[3], 0, 0], [th[4], 0, 0]];
  for (let j = 0; j < 3; j++) out[j] = mm(B.LR[A.chain[j]], rot(v[j]));
  for (let f = 0; f < 4; f++) for (let j = 0; j < 3; j++) { const i = 3 + f * 3 + j; let m = spun(A.ax, x[6 + f * 3 + j] * 20 * RAD); if (!j) m = mm(m, spun(A.n0, x[18 + f] * 10 * RAD)); out[i] = mm(mm(mm(mt(A.OV[i]), m), A.OV[i]), B.LR[A.chain[i]]); }
  return out;
}

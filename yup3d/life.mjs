// Yup alive: breath, eyes, blinks, and the movement that the planner has worked out.
import {clamp, soft, add, sub, unit, mv, mt, dot} from './body.mjs';
import {FPS, REST_LEAN, YB, TOP, unquat} from './plan.mjs';
const {sin, PI, exp, min, max, floor, atan2, asin, random, hypot} = Math, DEG = 180 / PI, near = (v, to, tau, dt) => v + (to - v) * (1 - exp(-dt / tau));
// between two turns of the hand (3 x 3, row by row), kept square
function square(A, B, u) { const c = j => [0, 1, 2].map(i => A[i * 3 + j] * (1 - u) + B[i * 3 + j] * u), x = unit(c(0)), y0 = c(1), y = unit(add(y0, x, -dot(x, y0))), z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]]; return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]]; }
export class Life {
  constructor(planner, eye) { this.P = planner; this.B = planner.B; this.eye = eye; this.plan = null; this.head = {yaw: 0, pitch: 25}; this.goal = {yaw: 0, pitch: 25}; this.aim = [0, YB, TOP + .03]; this.slow = [...this.aim]; this.gaze = [0, 0]; this.blinkAt = 2; this.idleAt = 3; this.idle = [0, YB, TOP + .03]; this.mood = {smile: .12, brows: 0}; this.face = [0, .1, 0]; this.last = [0, 0]; }
  // Another board is on the table: other places for the hands. They are there at once.
  settle(planner) { this.P = planner; this.B = planner.B; this.plan = this.fade = this.now = null; }
  start(plan, time) { this.plan = plan; this.since = time; this.looked = -1; }
  get moving() { return !!this.plan; }
  // The game was started anew in the middle of a move: the hand goes home from where it is.
  drop(time, take = .7) { if (this.plan && this.now) this.fade = {...this.now, since: time, take}; this.plan = null; }
  watch(point, seconds, time) { this.idle = point; this.idleAt = time + seconds; }
  // where: puts the bones into Q and T; returns the face (blink, smile, brows)
  tick(time, dt, Q, T) {
    const {P, B} = this, wave = (f, a, ph) => a * (.6 * sin(2 * PI * f * time + ph) + .4 * sin(2 * PI * f * 1.73 * time + 2.1 * ph)); let s = {lean: REST_LEAN, to: 0, fwd: 0, busy: 0}, R = P.restPose.R, L = P.restPose.L, eR = P.elbowRest.R, eL = P.elbowRest.L, aim = null, quiet = 1; const p = this.plan;
    if (p) {
      const x = max(0, time - this.since) * FPS; /* a frame may be stamped a little before the start */ if (x >= p.n - 1) { this.plan = null; this.watch(random() < .6 ? this.eye : [0, YB, TOP + .03], 2.5, time); }
      else {
        const k = max(0, floor(x)), u = clamp(x - k, 0, 1), one = a => a[k] * (1 - u) + a[k + 1] * u, many = (a, d) => Array.from({length: d}, (_, c) => a[k * d + c] * (1 - u) + a[(k + 1) * d + c] * u); s = {lean: one(p.lean), to: one(p.to), fwd: one(p.fwd), busy: one(p.busy)}; eR = one(p.eR); eL = one(p.eL); const q = many(p.q, 4), l = hypot(...q);
        R = {R: unquat(q.map(v => v / l)), t: many(p.p, 3), f: many(p.f, 21)}; L = {...L, t: many(p.lp, 3)}; quiet = 1 - s.busy; const t = x / FPS, look = p.looks.filter(o => o.t <= t).at(-1) ?? p.looks[0]; aim = look.p === 'you' ? this.eye : look.p; if (look.t !== this.looked) { this.looked = look.t; if (random() < .4) this.blinkAt = min(this.blinkAt, time + .05); } const w = one(p.ride.subarray ? {[k]: p.ride[k * 4 + 3], [k + 1]: p.ride[k * 4 + 7]} : [0, 0]); if (w > .01) { const r = many(p.ride, 4); aim = aim.map((v, i) => v * (1 - w) + (r[i] / max(r[3], 1e-3)) * w); }
      }
    }
    this.now = {s: {...s}, R, L, eR, eL}; const o = this.fade;
    if (o) {
      const u = soft((time - o.since) / o.take), mix = (a, b) => a + (b - a) * u, many = (a, b) => b.map((v, i) => mix(a[i], v)); if (u >= 1) this.fade = null;
      for (const k of ['lean', 'to', 'fwd', 'busy']) s[k] = mix(o.s[k], s[k]); eR = mix(o.eR, eR); eL = mix(o.eL, eL); R = {R: square(o.R.R, R.R, u), t: many(o.R.t, R.t), f: many(o.R.f, R.f)}; L = {...L, t: many(o.L.t, L.t)};
    }
    if (!aim) { if (time > this.idleAt) { const c = random(); this.watch(c < .35 ? this.eye : [(random() - .5) * .34, YB + (random() - .5) * .34, TOP + .03], 1.6 + 3 * random(), time); } aim = this.idle; }
    s.breath = sin(2 * PI * time / 4.8); s.sway = wave(.07, .6, 1); s.tilt = wave(.09, 2.2, 3); B.trunk(s);
    const alive = (H, ph, a) => ({R: H.R, t: add(H.t, [wave(.11, .0012 * a, ph), wave(.09, .0012 * a, ph + 1), .0006 * a]), x: [0, 0, 0, 0, 0, 0, ...H.f.map((v, j) => j < 12 ? v + wave(.13 + .02 * j, (j % 3 ? .05 : .025) * a, ph + j) : v)]});
    for (const [q, H, e, a] of [['R', alive(R, 0, quiet), eR, quiet], ['L', alive(L, 5, 1), eL, 1]]) { const c = P.circle(B.shoulder(q), H.t); H.pole = add(c.e1.map(v => v * Math.cos(e)), c.e2, sin(e)); B.hand(q, H); }
    // the eyes go first, the head follows
    this.aim = this.aim.map((v, i) => near(v, aim[i], .035, dt)); this.slow = this.slow.map((v, i) => near(v, aim[i], .15, dt)); B.lookAt(s, this.slow, this.goal); this.head.yaw = near(this.head.yaw, this.goal.yaw, .10, dt); this.head.pitch = near(this.head.pitch, this.goal.pitch, .10, dt); const f = B.crown(s, this.head.yaw, this.head.pitch), d = unit(mv(mt(f.H), sub(this.aim, f.eyes))), yaw = clamp(atan2(d[0], -d[1]) * DEG, -27, 27), pitch = clamp(asin(clamp(d[2], -1, 1)) * DEG, -26, 18); B.eyes(yaw, pitch); B.legs(); B.write(Q, T);
    if (time > this.blinkAt + .16) this.blinkAt = time + 1.8 + 4 * random(); const b = clamp(1 - Math.abs(time - this.blinkAt - .07) / .08, 0, 1); this.face[0] = max(b * b * (3 - 2 * b), .42 * clamp(-(pitch + 2) / 16, 0, 1)); this.face[1] = near(this.face[1], this.mood.smile, .25, dt); this.face[2] = near(this.face[2], this.mood.brows, .2, dt); return this.face;
  }
}

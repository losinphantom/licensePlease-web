// 把海上的事摆成一帧画面：镜头、船、桥、字、小船。
import { damp, mix, mix3, mul, norm, smooth, sub } from "./mat.mjs";
import { placed, invert } from "./render.mjs";
import { moodAt, seaAt, MOODS } from "./look.mjs";
import { freeRig, rig, sailShape } from "./boat.mjs";
import { SCALE, wrap } from "./voyage.mjs";

const ORANGE = [0.851, 0.384, 0.169];
export const BLUE = [0.255, 0.42, 0.75];

/** 跟在船后面的镜头。 */
export class Chase {
  constructor() { this.h = Math.PI / 2; this.y = 0; this.fov = 0.9; this.turn = 0; this.near = 1; this.roll = 0; this.v = 0; }
  step(v, dt, tall) {
    const b = v.boat;
    this.h += wrap(b.h - this.h) * (1 - Math.exp(-1.9 * dt));
    this.y = damp(this.y, b.y, b.air > 0.05 ? 1.2 : 3.2, dt);
    this.turn = damp(this.turn, b.w, 1.6, dt);
    this.v = damp(this.v, b.v, 1.1, dt);
    this.roll = damp(this.roll, -b.w * 0.045 * smooth(4, 16, b.v), 2.4, dt);
    this.look = damp(this.look ?? 0, v.grip < 0.2 ? 0.16 * Math.sin(v.t * 0.21) : 0, 0.6, dt);
    const k = smooth(8, 26, this.v), back = mix(10.8, 12.8, k) * mix(1, 1.42, tall), up = mix(6.3, 5.7, k) * mix(1, 1.45, tall), a = this.h + this.look, f = [Math.sin(a), 0, -Math.cos(a)], r = [Math.cos(a), 0, Math.sin(a)];
    const eye = [b.x - f[0] * back - r[0] * this.turn * 1.5, this.y + up, b.z - f[2] * back - r[2] * this.turn * 1.5];
    eye[1] = Math.max(eye[1], v.H(eye[0], eye[2]) + 1.6);
    const deep = v.water.curl / 0.0034;
    const at = [b.x + f[0] * 11 + r[0] * this.turn * 2.4, this.y * 0.6 + mix(1.6, 0.6, tall) + 2.6 * deep, b.z + f[2] * 11 + r[2] * this.turn * 2.4];
    return { eye, at, fov: mix(0.88, 1.06, k) * mix(1, 1.12, tall) + 0.10 * deep, roll: this.roll };
  }
}
export const blendCam = (a, b, t) => ({ eye: mix3(a.eye, b.eye, t), at: mix3(a.at, b.at, t), fov: mix(a.fov, b.fov, t), roll: mix(a.roll ?? 0, b.roll ?? 0, t), up: a.up || b.up ? norm(mix3(a.up ?? upOf(a), b.up ?? upOf(b), t)) : undefined });
/** 平视镜头的“上”，换成俯视那一套说法。 */
export const upOf = (c) => { const f = norm(sub(c.at, c.eye)), r = norm([-f[2], 0, f[0]]); return norm([r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]]); };

/** 屏幕上一点落在海面哪里。x y 是 0..1。 */
export function ground(vp, eye, x, y, reach = 95) {
  const m = invert(vp), at = (z) => { const v = [x * 2 - 1, 1 - y * 2, z, 1], o = [0, 1, 2, 3].map((i) => m[i] * v[0] + m[4 + i] * v[1] + m[8 + i] * v[2] + m[12 + i] * v[3]); return [o[0] / o[3], o[1] / o[3], o[2] / o[3]]; };
  const d = norm(sub(at(0.9), eye));
  let k = d[1] < -0.002 ? -eye[1] / d[1] : 1e9;
  const flat = Math.hypot(d[0], d[2]) || 1;
  k = Math.min(k, reach / flat);
  return [eye[0] + d[0] * k, eye[2] + d[2] * k];
}
export function project(vp, p) {
  const o = [0, 1, 2, 3].map((i) => vp[i] * p[0] + vp[4 + i] * p[1] + vp[8 + i] * p[2] + vp[12 + i]);
  return { x: (o[0] / o[3] + 1) / 2, y: (1 - o[1] / o[3]) / 2, front: o[3] > 0 };
}

const NIL = [0, 0, 0, 0];
export function blank(t, dpr) {
  return { t, dpr, mood: MOODS.desk, swell: 0, math: 0, warp: 0, curl: 0, writing: 0, calm: 0, mo: [0, 0], md: [1, 0], map: 0, dawn: 0, bend: [0, 0, 1, 0], center: [0, 0], page: 0, flood: NIL, sheet: [0, 0, 1, 1], sheetA: 0, land: new Float32Array(42), lamp: [0, 0, 10, 0], isles: [], lanes: [], murk: [], ghost: null, foam: [], lines2: [], blots: [], ropes: [], sheets: [], arrows: [], bits: [], sparks: [], skiffs: [], forms: [], bridges: [], boat: NIL };
}

/** 船这一刻的摆放。 */
export const hull = (b, s = SCALE) => placed([b.x, b.y + 0.24 * (s / SCALE), b.z], b.h, b.roll, b.pitch, s);

export class Scene {
  constructor(W) { this.W = W; this.live = W.strip(260); this.tone = null; }
  /** v 航行，cam 镜头。o 里是剧情叠上来的东西。 */
  sea(v, cam, dpr, o = {}) {
    const { W } = this, b = v.boat, V = blank(v.t, dpr), night = moodAt(v.d);
    Object.assign(V, seaAt(v.d), { mood: o.mood ?? night, cam, mo: v.mo, md: v.md, center: [b.x, b.z], bridges: [], boat: [b.x, b.z, b.lift, 0] });
    V.swell *= o.swell ?? 1;
    const f = norm([cam.at[0] - cam.eye[0], 0, cam.at[2] - cam.eye[2]]);
    V.bend = [b.x, b.z, f[0], f[2]];
    const near = (x, z, r) => Math.hypot(x - b.x, z - b.z) < r;
    V.isles = v.isles.filter((s) => s.far || near(s.x, s.z, 460));
    V.bridges = v.bridges.filter((s) => near(s.pts[0][0], s.pts[0][1], 330) || near(s.pts.at(-1)[0], s.pts.at(-1)[1], 330)).slice(-34);
    W.forget(new Set(V.bridges));
    for (const g of V.bridges) g.half = 0.95;
    V.lanes = v.lanes.filter((l) => l.show > 0.01);
    V.forms = v.forms.filter((s) => near(s.x, s.z, 330));
    V.foam = v.foam;
    V.bits = v.bits;
    const N = V.mood.night;
    for (const m of v.murk) {
      if (!m.uv) Object.assign(m, W.murk.put(m.text, m.kind));
      // 顺着镜头摆正，字才读得出来
      const a = m.a, h = m.size, rise = smooth(0, 0.7, m.age), fall = 1 - smooth(m.tone ? 3.2 : 4.4, m.tone ? 4.6 : 6.4, m.age);
      const col = m.tone ? mix3([0.68, 0.2, 0.12], [1, 0.55, 0.35], N) : mix3(V.mood.ink, V.mood.foam, smooth(0.05, 0.6, N));
      V.murk.push({ x: m.x, z: m.z, w: h * m.long, h, dir: [Math.cos(a), Math.sin(a)], uv: m.uv, col: [...col, m.tone ? 0.92 : 0.8], show: rise * fall, from: m.kind === "mono" ? m.age * 1.7 : 2 });
    }
    for (const s of v.skiffs) if (!s.hidden) V.skiffs.push({ x: s.x, z: s.z, y: v.H(s.x, s.z) - s.sink * 1.5, h: s.h, tilt: s.tilt, sink: s.sink, size: s.size, lit: s.lit });
    for (const s of v.skiffs) if (s.lit && !s.hidden) V.sparks.push({ at: [s.x, v.H(s.x, s.z) + 1.3, s.z, 1.7], px: 4 * dpr, col: [...mul(V.mood.glow, 0.9), 0.6] });
    if (o.mark) V.blots.push({ at: [o.mark[0], o.mark[1], 1.0, 1.0], y: v.H(o.mark[0], o.mark[1]) + 0.35, col: [...V.mood.foam, 0.5], soft: 0.9, round: true });
    if (v.stroke && v.stroke.pts.length > 1) {
      let L = 0;
      const p = v.stroke.pts;
      W.lay(this.live, p.map((q, i) => ((L += i ? Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0), [q[0], 0, q[1], L])));
      V.lines2.push({ strip: this.live, wide: 0.75, px: 3, dpr, y: 0.14, sea: true, col: [...V.mood.foam, 0.95] });
    }
    this.ship(V, v, o);
    return V;
  }
  ship(V, v, o = {}) {
    const b = v.boat, m = hull(b), t = v.t + (o.wait ?? 0);
    V.blots.push({ at: [b.x, b.z, 1.25, 2.0], dir: [Math.cos(b.h), Math.sin(b.h)], y: b.y + 0.05 - Math.min(0.5, b.air), col: [...V.mood.shade, 0.42], soft: 0.7, round: true });
    V.arrows.push({ m, tint: ORANGE, lit: 1 });
    const fn = sailShape(b.full * (1 - (o.down ?? 0)), b.trim, t, o.down ?? 0), up = o.hoist ?? 1;
    const hoist = up >= 1 ? fn : (u, w) => { const q = fn(u, w); return [q[0] * (0.3 + 0.7 * up), 0.4 + (q[1] - 0.4) * up, q[2]]; };
    V.sheets.push({ soft: "sail", tex: "sail", m, lit: 1, thru: 1, fn: hoist });
    freeRig(this.W);
    if (up > 0.35) V.ropes.push(...rig(this.W, m, hoist, V.dpr, V.mood));
  }
}

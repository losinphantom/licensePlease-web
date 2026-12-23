// 海上发生的一切：船怎么走，纸怎么从水里立起来，小船怎么探路。不碰网页，也不碰画面。
import { clamp, damp, mix, rng, smooth } from "./mat.mjs";
import { SPAN, ZEROS, height } from "./sea.mjs";
import { seaAt } from "./look.mjs";

const TAU = Math.PI * 2;
export const wrap = (a) => a - TAU * Math.round(a / TAU);
const fwd = (h) => [Math.sin(h), -Math.cos(h)];
const EAST = Math.PI / 2;
/** 一路的刻度：离岸多远发生什么。 */
export const D = { ink: 700, math: 1360, line: 2060, calm: 2300, far: 2800, stop: 235 };
export const SCALE = 1.5;
const BEND = 1.2; // 去向最多偏离正东多少。再偏，松手就会慢慢转回来
const HOME = 58; // 右边那座岛的半径

// 帆上写的都是通用的步子，不是真的证明
const LINES = ["两边各取一项", "常数与行数无关", "第四行改成求和", "左端逐项有界", "误差并入上一行", "换元，次序不变", "偶数项单独放", "两段共用一个界", "对每个 N 都一样", "余项趋于零", "收回到第三行", "从另一头再推", "两边同时放缩", "剩下的只有一条", "逐条对过，相合", "全在一条线上"];
const TRY = ["read  A/§3  l.14", "search  «左端 有界»", "python check.py -n 10^6", "lean  3 goals left", "n → 2n，再试", "try  按奇偶分开", "∑ aₙ ≤ 2·∑ bₙ ？", "read  B/§1  l.7", "lean  1 goal left", "换一个常数", "从对岸往回推", "try  先放宽一行", "log N 压得住吗", "∫ 换成 ∑", "对称？左右各算一遍", "diff  A/§3  B/§1"];
const FAIL = ["✗ 上界太松", "✗ 漏了一项", "✗ N 小的时候不对", "✗ 又绕回原处", "✗ type mismatch", "✗ 常数跟着 N 走了", "✗ 反例  n = 17", "✗ timeout 600s"];
const AGAIN = ["retry  换个常数", "retry  从第四行起", "retry  拆成两段", "retry  反过来试"];

export class Voyage {
  constructor(seed = 20261114) {
    this.rand = rng(seed);
    this.t = 0;
    this.d = 0; // 离岸多远。只增不减
    this.cap = Infinity; // 剧情按住进度时用
    this.boat = { x: 1.2, z: 0, h: EAST, v: 0, w: 0, vx: 0, vz: 0, y: 0, vy: 0, roll: 0, pitch: 0, slip: 0, air: 0, full: 0.4, trim: 0, lift: 0 };
    this.go = EAST; // 去向
    this.wind = EAST - 0.5;
    this.along = 0;
    this.side = 0;
    this.mo = [0, 0];
    this.md = [1, 0];
    this.grip = 0; // 玩家握着几成舵
    this.pace = 1; // 整片海的快慢。额度耗尽时落到 0
    this.auto = { want: EAST, lane: null };
    this.track = [[-1, 0, 0, 0, 0]]; // x z 时刻，沿去向走了多远、偏了多少
    this.u = 0;
    this.s = 0;
    this.isles = [];
    this.bridges = [];
    this.lanes = [];
    this.forms = [];
    this.skiffs = [];
    this.murk = [];
    this.bits = [];
    this.foam = [];
    this.stroke = null;
    this.rows = [];
    this.proved = 0;
    this.events = [];
    this.nextIsle = 90;
    this.nextLane = 46;
    this.nextForm = D.math + 40;
    this.nextScout = 24;
    this.wave = 0;
    this.lost = 0;
    this.goal = null;
    this.busy = true; // 要不要派小船
    this.landing = false;
    this.pages = 0;
    this.water = seaAt(0);
    this.sea_ = this.sea();
    this.stats = { manual: 0, auto: 0, dist: 0, top: 0, under: 0, hop: 0, sunk: 0, home: 0, run: 0, longest: 0 };
  }

  say(k, o = {}) { this.events.push({ k, ...o }); }
  sea() { return { ...this.water, t: this.t, mo: this.mo, md: this.md }; }
  H(x, z) { return height(this.sea_, x, z); }

  /**
   * dt 秒。input：{ aim:[x,z]|null 想去的地方, on 握着没有, sweep:[x,z]|null 正划过哪里 }
   */
  step(dt, input) {
    const b = this.boat;
    const real = dt;
    dt *= this.pace;
    this.t += dt;
    this.water = seaAt(this.d);
    this.sea_ = this.sea();
    this.steer(dt, real, input);
    this.sail(dt);
    this.advance(dt);
    this.sweep(input, real);
    this.scouts(dt);
    this.scenery(dt);
    this.fade(dt);
    const s = this.stats;
    if (dt > 0) {
      s.dist += Math.hypot(b.vx, b.vz) * dt;
      s.top = Math.max(s.top, b.v);
      this.grip > 0.5 ? (s.manual += dt) : (s.auto += dt);
      s.run = b.v > 3 ? s.run + dt : 0;
      s.longest = Math.max(s.longest, s.run);
    }
  }

  /* -------------------------------------------------- 舵 */
  steer(dt, real, { aim, on }) {
    const b = this.boat;
    if (this.landing) on = false;
    this.grip = damp(this.grip, on && aim ? 1 : 0, on ? 9 : 1.4, real);
    // 小克自己走：认准去向，见风就借，见岛就绕
    const A = this.auto;
    let want = this.go + 0.34 * Math.sin(this.t * 0.31) + 0.16 * Math.sin(this.t * 0.83 + 1.3);
    if (this.goal) want = mix(want, this.bearing(this.goal.x, this.goal.z, want), this.landing ? 1 : 0.8);
    else {
      let best = 1e9;
      for (const l of this.lanes) {
        const i = this.nearest(l, b.x + Math.sin(b.h) * 13, b.z - Math.cos(b.h) * 13);
        if (i < 0 || i > l.pts.length - 6) continue;
        const p = l.pts[Math.min(l.pts.length - 1, i + 9)],
          a = this.bearing(p[0], p[1], b.h),
          far = Math.hypot(p[0] - b.x, p[1] - b.z);
        if (Math.abs(wrap(a - b.h)) < 0.9 && far < 85 && far < best) { best = far; want = a; }
      }
    }
    if (!this.landing)
      for (const s of this.isles) {
        const dx = s.x - b.x, dz = s.z - b.z, far = Math.hypot(dx, dz), a = wrap(this.bearing(s.x, s.z, b.h) - want), wide = Math.asin(clamp((s.r + 5) / Math.max(far, s.r + 5.1)));
        if (far < s.r + 48 && Math.abs(a) < wide) want -= Math.sign(a || 1) * (wide - Math.abs(a)) * smooth(s.r + 48, s.r + 18, far);
      }
    A.want += wrap(want - A.want) * (1 - Math.exp(-2.2 * dt));
    let to = A.want, W = 0.95;
    if (aim && this.grip > 0.02) {
      const m = this.bearing(aim[0], aim[1], b.h);
      to = A.want + wrap(m - A.want) * smooth(0, 0.7, this.grip);
      W = mix(W, 1.95, this.grip);
    }
    const e = wrap(to - b.h);
    b.w = damp(b.w, clamp(e * 2.7, -W, W) * smooth(0, 5, b.v), 5.2, dt);
    b.h += b.w * dt;
  }
  bearing(x, z, other) {
    const b = this.boat, dx = x - b.x, dz = z - b.z;
    return Math.hypot(dx, dz) < 0.5 ? other : Math.atan2(dx, -dz);
  }

  /* -------------------------------------------------- 帆、浪、惯性 */
  sail(dt) {
    if (dt <= 0) return;
    const b = this.boat, [fx, fz] = fwd(b.h), rx = -fz, rz = fx;
    // 风大体跟着人走，慢半拍；顶风慢，侧后风最快
    this.wind += wrap(this.go + 0.55 * Math.sin(this.t * 0.07) - this.wind) * (1 - Math.exp(-0.25 * dt));
    const a = Math.cos(wrap(b.h - this.wind)), eff = mix(0.56, 1, smooth(-0.9, 0.35, a));
    let gust = 0, line = null;
    for (const l of this.lanes) {
      const i = this.nearest(l, b.x, b.z);
      if (i < 0) continue;
      const p = l.pts[i], q = l.pts[Math.min(l.pts.length - 1, i + 1)], far = Math.hypot(p[0] - b.x, p[1] - b.z);
      if (far > l.half * 1.25 || p[2] > l.grow) continue;
      const along = Math.cos(wrap(Math.atan2(q[0] - p[0], -(q[1] - p[1])) - b.h));
      const k = smooth(l.half * 1.25, l.half * 0.55, far) * smooth(0.3, 0.8, along) * l.show;
      if (k > gust) { gust = k; line = l; }
    }
    if (gust > 0.5 && line !== this.in) { this.in = line; this.say("gust"); }
    if (gust < 0.1) this.in = null;
    b.gust = damp(b.gust ?? 0, gust, 3, dt);
    const slope = (this.H(b.x + fx * 1.6, b.z + fz * 1.6) - this.H(b.x - fx * 1.6, b.z - fz * 1.6)) / 3.2;
    const cross = (this.H(b.x + rx, b.z + rz) - this.H(b.x - rx, b.z - rz)) / 2;
    let vf = b.vx * fx + b.vz * fz, vl = b.vx * rx + b.vz * rz;
    const T = (14.4 * eff + 9.5 * b.gust + (this.landing ? 8 : 0)) * (this.landing ? clamp((this.left ?? 99) / 46, 0.1, 1) : 1) * (this.slow ?? 1);
    vf += (T - vf) * (1 - Math.exp(-(vf < T ? 0.85 : this.landing && this.left < 40 ? 2.6 : 0.42) * dt));
    if (this.landing && this.left < 2.4) vf *= Math.exp(-7 * dt);
    if (b.air <= 0) vf -= clamp(slope, -0.5, 0.5) * 11 * dt;
    { const keep = Math.exp(-2.1 * dt); vf += Math.abs(vl) * (1 - keep) * 0.55; vl *= keep; }
    const cut = (b.slip = Math.abs(vl));
    vf = clamp(vf, 0, 31);
    b.vx = fx * vf + rx * vl;
    b.vz = fz * vf + rz * vl;
    b.v = vf;
    b.x += b.vx * dt;
    b.z += b.vz * dt;
    // 岛不是墙。擦着走，船头自己偏开
    if (!this.landing)
      for (const s of this.isles) {
        const dx = b.x - s.x, dz = b.z - s.z, far = Math.hypot(dx, dz) || 1, R = s.r * 1.02 + 2.2;
        if (far > R + 7 || this.t - s.born < 0) continue;
        const k = smooth(R + 7, R - 1, far), nx = dx / far, nz = dz / far, into = -(b.vx * nx + b.vz * nz);
        b.x += nx * k * 9 * dt;
        b.z += nz * k * 9 * dt;
        if (far < R) { b.x = s.x + nx * R; b.z = s.z + nz * R; }
        if (into > 0) {
          const tan = Math.sign(fx * -nz + fz * nx) || 1;
          b.h += wrap(Math.atan2(-nz * tan, -nx * tan) - b.h) * (1 - Math.exp(-3.2 * k * dt));
          b.vx += nx * into * k * 5 * dt;
          b.vz += nz * into * k * 5 * dt;
          if (k > 0.7 && !s.hit) { s.hit = true; this.say("brush", { v: into }); this.splash(b.x - nx, b.z - nz, 10, 3); }
        } else if (k < 0.05) s.hit = false;
      }
    // 上下
    const g = this.H(b.x, b.z);
    if (b.y > g + 0.06 && b.vy > -30) {
      b.vy -= 15 * dt;
      b.y += b.vy * dt;
      b.air += dt;
      if (b.y <= g) {
        if (b.air > 0.24) { this.stats.hop++; this.say("hop", { v: b.air }); this.splash(b.x, b.z, 16 + b.air * 30, 4.2); }
        b.y = g; b.vy = 0; b.air = 0;
      }
    } else {
      const was = b.y;
      b.y = damp(b.y, g, 16, dt);
      b.vy = clamp((b.y - was) / dt, -6, 5.5);
      b.air = 0;
    }
    b.pitch = damp(b.pitch, b.air > 0.05 ? clamp(b.vy * 0.05, -0.3, 0.3) : Math.atan(slope) * 0.85, 7, dt);
    b.roll = damp(b.roll, clamp(b.w * 0.24 * smooth(4, 16, b.v) + vl * 0.035, -0.55, 0.55) - Math.atan(cross) * 0.5, 5, dt);
    b.full = damp(b.full, clamp(0.30 + 0.55 * eff * smooth(2, 13, b.v) + 0.2 * b.gust), 2.6, dt);
    b.trim = damp(b.trim, clamp(wrap(this.wind - b.h) * 0.5, -0.75, 0.75) - b.w * 0.12, 2.4, dt);
    // 白浪
    const l = this.foam.at(-1);
    if (!l || Math.hypot(l.x - b.x, l.z - b.z) > 0.7) {
      this.foam.push({ x: b.x - fx * 0.7, z: b.z - fz * 0.7, t: this.t, v: b.air > 0.1 ? 2 : b.v, w: b.w });
      if (this.foam.length > 360) this.foam.shift();
    }
    if (cut > 3.6 && this.rand() < 0.45) this.splash(b.x + rx * Math.sign(vl) * 1.2, b.z + rz * Math.sign(vl) * 1.2, 1, 2 + cut * 0.3, [b.vx * 0.5, b.vz * 0.5]);
    else if (b.v > 14 && this.rand() < 0.22) { const s = this.rand() < 0.5 ? -1 : 1; this.splash(b.x + fx * 1.3 + rx * s * 0.7, b.z + fz * 1.3 + rz * s * 0.7, 1, 1.5, [b.vx * 0.7 + rx * s * 3, b.vz * 0.7 + rz * s * 3]); }
    // 从桥底下过
    b.lift = 0;
    for (const br of this.bridges) {
      const i = nearestPt(br.pts, b.x, b.z, br.box, 14);
      if (i < 0) { br.near = false; continue; }
      const p = br.pts[i], far = Math.hypot(p[0] - b.x, p[1] - b.z);
      b.lift = Math.max(b.lift, (6.3 - p[2] * 0.55) * smooth(15, 7, far));
      if (far < 2.4 && !br.near) { br.near = true; br.glow = 1; br.used = true; this.stats.under++; b.vx += fx * 2.4; b.vz += fz * 2.4; this.say("under", { n: Math.round(p[3] / 3) }); }
    }
  }

  /* -------------------------------------------------- 去向与进度 */
  advance(dt) {
    const b = this.boat;
    if (this.goal) {
      // 还远的时候，人偏要往别处开，岛就在天边慢慢跟过来
      const off = wrap(b.h - this.go);
      if (this.grip > 0.5 && !this.landing && this.left > 170 && Math.abs(off) > 0.7) {
        const a = Math.sign(off) * 0.09 * dt, dx = this.goal.x - b.x, dz = this.goal.z - b.z, c = Math.cos(a), s = Math.sin(a), isle = this.isles.find((i) => i.far);
        isle.x = this.goal.x = b.x + dx * c - dz * s;
        isle.z = this.goal.z = b.z + dx * s + dz * c;
      }
      this.left = Math.hypot(this.goal.x - b.x, this.goal.z - b.z) - coast(this.goal.r, 0.62, Math.atan2(b.z - this.goal.z, b.x - this.goal.x));
      this.go = Math.atan2(this.goal.x - b.x, -(this.goal.z - b.z));
      const was = this.d;
      this.d = Math.min(this.cap, Math.max(this.d, D.far - this.left));
      this.along += this.d - was;
    } else {
      // 人往哪儿走，去向就慢慢跟到哪儿
      const off = clamp(wrap(b.h - EAST), -BEND, BEND), back = Math.abs(wrap(b.h - EAST)) > 2.2;
      this.go += wrap(EAST + (back ? 0 : off) - this.go) * (1 - Math.exp(-(this.grip > 0.4 ? 0.22 : 0.03) * dt));
      const [gx, gz] = fwd(this.go), step = Math.max(0, b.vx * gx + b.vz * gz) * dt;
      const was = this.d;
      this.d = Math.min(this.cap, this.d + step);
      this.along += this.d - was;
      if (this.d >= D.calm) this.land();
    }
    // 深处的地形认的是去向：人偏开，它跟过来
    if (this.d >= D.math - 40 && this.d < D.calm + 200) {
      const [gx, gz] = fwd(this.go);
      if (!this.field) { this.field = true; this.along = this.d - D.math; this.side = 0; }
      const a = Math.atan2(this.md[1], this.md[0]), to = Math.atan2(gz, gx), n = this.goal ? a : a + wrap(to - a) * (1 - Math.exp(-0.5 * dt));
      this.md = [Math.cos(n), Math.sin(n)];
      const lat = (-b.vx * this.md[1] + b.vz * this.md[0]) * dt;
      this.side += lat;
      if (!this.goal && Math.abs(this.side) > 34) this.side = damp(this.side, Math.sign(this.side) * 34, 0.6, dt);
      if (!this.goal && this.d > D.line - 60) this.side = damp(this.side, 0, 0.5, dt);
      // 越过一盏灯
      const on = ZEROS.filter((z) => z < SPAN.from + this.along / SPAN.t).length;
      if (on > (this.lights ?? 0)) { this.lights = on; if (!this.goal) this.say("zero", { n: on, near: Math.abs(this.side) < 26 }); }
      if (!this.goal) this.mo = [b.x - this.md[0] * this.along + this.md[1] * this.side, b.z - this.md[1] * this.along - this.md[0] * this.side];
    }
    { const [gx, gz] = fwd(this.go); this.u += (b.vx * gx + b.vz * gz) * dt; this.s += (-b.vx * gz + b.vz * gx) * dt; }
    // 走过的路
    const l = this.track.at(-1);
    if (Math.hypot(l[0] - b.x, l[1] - b.z) > 3) {
      this.track.push([b.x, b.z, this.t, this.u, this.s]);
      if (!this.landing) this.circle();
    }
  }
  /** 右边那座岛，这时才定下来在哪儿。 */
  land() {
    const b = this.boat, [gx, gz] = fwd(this.go), far = D.far - this.d;
    this.goal = { x: b.x + gx * (far + HOME), z: b.z + gz * (far + HOME), r: HOME };
    this.isles = this.isles.filter((s) => Math.hypot(s.x - this.goal.x, s.z - this.goal.z) > HOME + 60);
    this.isles.push({ x: this.goal.x, z: this.goal.z, r: HOME, h: 30, seed: 0.62, born: this.t - 9, kind: 2, far: true, lit: 0 });
    this.say("land");
  }
  /** 船自己兜一圈，圈里长出一座岛。 */
  circle() {
    const T = this.track, n = T.length;
    if (n < 16) return;
    const a = T[n - 2], b = T[n - 1];
    for (let i = n - 10; i > Math.max(0, n - 130); i--) {
      if (!crossing(a, b, T[i - 1], T[i])) continue;
      const loop = T.slice(i, n - 1), { x, z, area } = middle(loop);
      if (area > 260 && !this.isles.some((s) => Math.hypot(s.x - x, s.z - z) < s.r + 14)) {
        const r = clamp(Math.sqrt(area / Math.PI) * 0.5, 4, 20);
        if (Math.hypot(x - this.boat.x, z - this.boat.z) > r + 4) this.raise(x, z, r);
      }
      return;
    }
  }
  raise(x, z, r) {
    if (this.d > D.math + 120 && this.d < D.calm) this.forms.push({ x, z, r: clamp(r * 0.5, 2.4, 7), born: this.t, kind: this.pages % 3, phase: 0, seed: this.rand(), turn: this.rand() * TAU, mine: true });
    else this.isles.push({ x, z, r, h: r * (0.42 + 0.3 * this.rand()) + 1, seed: this.rand(), born: this.t, kind: 0, mine: true, i: this.track.length - 1, go: this.go });
    this.pages++;
    this.say("isle", { r });
    for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU; this.splash(x + Math.cos(a) * r, z + Math.sin(a) * r, 1, 3); }
  }

  /* -------------------------------------------------- 挥一下，水里起一座桥 */
  sweep({ sweep }, dt) {
    if (this.pace < 0.5 || this.landing) sweep = null;
    let s = this.stroke;
    if (sweep) {
      if (!s) s = this.stroke = { pts: [[...sweep]], len: 0, rest: 0 };
      const l = s.pts.at(-1), far = Math.hypot(sweep[0] - l[0], sweep[1] - l[1]);
      s.rest = 0;
      if (far > 1.1) {
        if (far > 46) return this.lift();
        const n = Math.ceil(far / 2.4);
        for (let i = 1; i <= n; i++) s.pts.push([mix(l[0], sweep[0], i / n), mix(l[1], sweep[1], i / n)]);
        s.len += far;
        this.say("ink", { v: Math.min(1, far / 9) });
        // 首尾碰上了：圈成一座岛
        if (s.pts.length > 14) {
          const e = s.pts.at(-1);
          for (let i = 0; i < s.pts.length - 12; i++)
            if (Math.hypot(e[0] - s.pts[i][0], e[1] - s.pts[i][1]) < 3.2) {
              const { x, z, area } = middle(s.pts.slice(i));
              if (area > 34) { this.stroke = null; if (Math.hypot(x - this.boat.x, z - this.boat.z) > 9) this.raise(x, z, clamp(Math.sqrt(area / Math.PI) * 0.86, 2.6, 18)); return; }
            }
        }
        if (s.len > 150) this.lift();
      }
    } else if (s && (s.rest += dt) > 0.09) this.lift();
  }
  lift() {
    const s = this.stroke;
    this.stroke = null;
    if (!s || s.len < 7) return;
    this.span(s.pts, true);
    // 深处的海是对称的：这边划一笔，中线对面长出一样的一笔
    if (this.field && this.d > D.math + 60 && !this.goal) this.span(s.pts.map((p) => this.mirror(p)), true, 40);
  }
  mirror([x, z]) { const [gx, gz] = this.md, k = 2 * (-(x - this.mo[0]) * gz + (z - this.mo[1]) * gx); return [x + gz * k, z - gx * k]; }
  /** 折线抹顺，等距取点，中间拱起来。 */
  span(raw, mine, quick = 62) {
    let p = raw;
    for (let k = 0; k < 3; k++) p = p.map((q, i) => (i && i < p.length - 1 ? [(p[i - 1][0] + 2 * q[0] + p[i + 1][0]) / 4, (p[i - 1][1] + 2 * q[1] + p[i + 1][1]) / 4] : q));
    const pts = [], step = 1.15;
    let L = 0, acc = 0;
    for (let i = 1; i < p.length; i++) {
      const [ax, az] = p[i - 1], [bx, bz] = p[i], l = Math.hypot(bx - ax, bz - az);
      while (acc <= l && l > 0) { pts.push([ax + ((bx - ax) * acc) / l, az + ((bz - az) * acc) / l, 0, L + acc, 0]); acc += step; }
      acc -= l; L += l;
    }
    if (pts.length < 6) return;
    const top = clamp(L * 0.13, 1.7, 6.4), box = [1e9, 1e9, -1e9, -1e9];
    pts.forEach((q) => {
      const u = q[3] / L;
      q[2] = 0.35 + top * Math.pow(Math.sin(clamp(u, 0.0, 1) * Math.PI), 0.72);
      q[4] = this.t + q[3] / quick;
      box[0] = Math.min(box[0], q[0]); box[1] = Math.min(box[1], q[1]); box[2] = Math.max(box[2], q[0]); box[3] = Math.max(box[3], q[1]);
    });
    const br = { pts, len: L, top, box, born: this.t, mine, glow: 0, rung: 0, i: this.track.length - 1, go: this.go };
    this.bridges.push(br);
    this.say("bridge", { len: L, top });
    return br;
  }

  /* -------------------------------------------------- 小船 */
  scouts(dt) {
    const b = this.boat;
    this.nextScout -= dt * clamp(b.v / 8);
    if (this.busy && !this.landing && this.nextScout <= 0 && this.d > 20 && this.d < D.calm) {
      const deep = smooth(D.ink, D.line - 200, this.d), n = Math.round(mix(2, 8.4, deep) + this.rand());
      this.wave++;
      for (let i = 0; i < n; i++) this.send((i - (n - 1) / 2) * mix(0.5, 0.27, deep) + (this.rand() - 0.5) * 0.25, i * mix(0.22, 0.12, deep));
      this.nextScout = mix(7.5, 4.6, deep) + this.rand() * 2;
    }
    const f = fwd(b.h);
    for (const s of this.skiffs) {
      s.age += dt;
      if (s.wait > 0) { s.wait -= dt; s.x = b.x + f[0] * 2.4; s.z = b.z + f[1] * 2.4; s.hidden = true; if (s.wait <= 0) this.say("send", { pan: s.off }); continue; }
      s.hidden = false;
      if (s.phase === "out") {
        const a = Math.atan2(s.tx - s.x, -(s.tz - s.z)) + 0.5 * Math.sin(s.age * 1.7 + s.seed * 9), far = Math.hypot(s.tx - s.x, s.tz - s.z);
        s.h += wrap(a - s.h) * (1 - Math.exp(-3 * dt));
        s.v = damp(s.v, 25, 1.4, dt);
        // 小船碰上桥，就从桥这儿过去了
        if (!s.over) for (const br of this.bridges) { const i = nearestPt(br.pts, s.x, s.z, br.box, 3); if (i >= 0) { s.over = br; br.glow = 1; br.ok = true; s.fate = 1; this.say("over", { n: Math.round(br.pts[i][3] / 3) }); break; } }
        for (const k of this.isles) if (Math.hypot(k.x - s.x, k.z - s.z) < k.r + 1.5 && k.r < 60) s.h += 2.4 * dt;
        if (far < 5 || s.age > 7) this.result(s);
      } else if (s.phase === "sink") {
        s.sink = Math.min(1.05, s.sink + dt * 0.62);
        s.v = damp(s.v, 0, 2, dt);
      } else if (s.phase === "back") {
        const px = b.x + f[0] * 1.5, pz = b.z + f[1] * 1.5, a = Math.atan2(px - s.x, -(pz - s.z)), far = Math.hypot(px - s.x, pz - s.z);
        s.h += wrap(a - s.h) * (1 - Math.exp(-(4 + 20 / (far + 1)) * dt));
        s.v = damp(s.v, 24 + b.v * 0.6, 2, dt);
        if (far < 3.2 || s.age > 30) { s.gone = true; this.proved++; this.stats.home++; this.write(); this.say("home", { n: this.proved }); }
      }
      s.x += Math.sin(s.h) * s.v * dt;
      s.z -= Math.cos(s.h) * s.v * dt;
      s.tilt = 0.16 * Math.sin(s.age * 3.1 + s.seed * 20) + s.sink * 0.9 * (s.seed > 0.5 ? 1 : -1);
    }
    this.skiffs = this.skiffs.filter((s) => !s.gone && s.sink < 1.04 && !(s.phase === "out" && this.landing) && (s.phase === "back" || Math.hypot(s.x - b.x, s.z - b.z) < 260));
    for (const r of this.rows) r.k = Math.min(1, r.k + dt * 0.9);
  }
  send(off, wait, from) {
    const b = this.boat, a = from ? from.a : b.h + off, far = 58 + this.rand() * 44, x = from ? from.x : b.x, z = from ? from.z : b.z, deep = smooth(D.ink, D.line, this.d);
    const luck = this.d < 260 ? 0.7 : mix(0.42, 0.24, deep) + 0.45 * smooth(D.line - 60, D.line + 120, this.d);
    this.skiffs.push({ x, z, h: a, v: 12, tx: x + Math.sin(a) * far, tz: z - Math.cos(a) * far, age: 0, wait, off, seed: this.rand(), sink: 0, tilt: 0, phase: "out", lit: 0, fate: this.rand() < luck ? 1 : 0, tries: from ? from.tries : 0, size: 0.95 });
    if (!wait || this.rand() < 0.75) this.word(from ? pick(AGAIN, this.wave + from.tries) : pick(TRY, this.wave * 3 + Math.round(off * 9) + 40), b.x + Math.sin(a) * 26 + 3, b.z - Math.cos(a) * 26, "mono", 0);
  }
  /** 停风前最后派出去的那一艘，停在船头前面。 */
  lastOne() {
    const b = this.boat, [fx, fz] = fwd(b.h);
    this.skiffs = [];
    this.skiffs.push({ x: b.x + fx * 6, z: b.z + fz * 6, h: b.h + 0.25, v: 16, tx: b.x + fx * 400 - fz * 40, tz: b.z + fz * 400 + fx * 40, age: 0, wait: 0, off: 0, seed: 0.3, sink: 0, tilt: 0, phase: "out", lit: 0, fate: 1, tries: 0, size: 1.05, final: true });
    this.say("send", { pan: 0 });
  }
  result(s) {
    if (s.fate || s.tries >= 2) {
      s.phase = "back"; s.age = 0; s.lit = 1;
      this.say("found");
      const [gx, gz] = fwd(this.go), b = this.boat, x = s.x, z = s.z;
      if (this.lanes.filter((l) => l.show > 0.4).length < 3 && !this.goal) this.blow([mix(b.x, x, 0.45), mix(b.z, z, 0.45)], [x, z], [x + gx * 48 + (this.rand() - 0.5) * 34, z + gz * 48 + (this.rand() - 0.5) * 34], [x + gx * 104, z + gz * 104]);
      if (s.over) s.over.ok = true;
    } else {
      s.phase = "sink"; this.lost++; this.stats.sunk++;
      this.say("sunk");
      this.splash(s.x, s.z, 8, 2.2);
      this.word(pick(FAIL, this.lost), s.x, s.z, "hand", 1);
      if (this.rand() < 0.6 && this.skiffs.length < 40) this.send(0, 0.9, { x: s.x, z: s.z, a: s.h + (this.rand() < 0.5 ? 1 : -1) * (0.5 + this.rand() * 0.5), tries: s.tries + 1 });
    }
  }
  write() {
    const text = LINES[Math.min(LINES.length - 1, this.rows.length % LINES.length)];
    this.rows.push({ text, k: 0, ok: true });
  }
  word(text, x, z, kind, tone) {
    if (this.murk.length > 13) this.murk.shift();
    this.murk.push({ text, x, z, kind, tone, born: this.t, a: this.boat.h, size: kind === "hand" ? 2.1 : 1.5 });
  }

  /* -------------------------------------------------- 风带、岛、深处的形体 */
  nearest(l, x, z) { return nearestPt(l.pts, x, z, l.box, 90); }
  blow(...k) {
    const pts = [], N = 54;
    let L = 0;
    const [a, b, c, d] = k;
    for (let i = 0; i <= N; i++) {
      const u = i / N, v = 1 - u, q = [0, 1].map((j) => v * v * v * a[j] + 3 * v * v * u * b[j] + 3 * v * u * u * c[j] + u * u * u * d[j]);
      if (i) L += Math.hypot(q[0] - pts[i - 1][0], q[1] - pts[i - 1][1]);
      pts.push([q[0], q[1], L]);
    }
    const box = [1e9, 1e9, -1e9, -1e9];
    for (const q of pts) { box[0] = Math.min(box[0], q[0]); box[1] = Math.min(box[1], q[1]); box[2] = Math.max(box[2], q[0]); box[3] = Math.max(box[3], q[1]); }
    this.lanes.push({ pts, box, len: L, half: 4.6, show: 0, grow: 0, born: this.t });
  }
  scenery() {
    const b = this.boat, [gx, gz] = fwd(this.go), at = (far, side) => [b.x + gx * far - gz * side, b.z + gz * far + gx * side];
    if (this.goal) return;
    if (this.d > this.nextLane) {
      this.nextLane += 150 + this.rand() * 70;
      const s = (this.rand() - 0.5) * 26, q = (this.rand() - 0.5) * 60;
      this.blow(at(30, s * 0.4), at(66, s + q), at(104, s - q), at(150, s * 0.6));
    }
    if (this.d > this.nextIsle && this.d < D.math - 160) {
      this.nextIsle += 84 + this.rand() * 84;
      const sd = this.rand() < 0.5 ? -1 : 1, r = 4 + this.rand() * 13, [x, z] = at(170 + this.rand() * 70, sd * (r + 16 + this.rand() * 52));
      this.isles.push({ x, z, r, h: r * (0.5 + this.rand() * 0.4) + 1.5, seed: this.rand(), born: this.t, kind: 0 });
    }
    if (this.d > this.nextForm && this.d < D.line + 40) {
      this.nextForm += 62 + this.rand() * 40;
      const sd = this.rand() < 0.5 ? -1 : 1, r = 4.5 + this.rand() * 5.5, [x, z] = at(130 + this.rand() * 60, sd * (r * 2 + 18 + this.rand() * 44));
      this.forms.push({ x, z, r, born: this.t, kind: Math.floor(this.rand() * 3), phase: this.rand() * 3, seed: this.rand(), turn: this.rand() * TAU });
    }
  }
  splash(x, z, n, up, v = [0, 0]) {
    for (let i = 0; i < n && this.bits.length < 380; i++) {
      const a = this.rand() * TAU, s = this.rand() * up * 0.6;
      this.bits.push({ x, z, y: this.H(x, z) + 0.1, vx: v[0] + Math.cos(a) * s, vz: v[1] + Math.sin(a) * s, vy: up * (0.5 + this.rand() * 0.8), s: 0.04 + this.rand() * 0.09, a: a, o: 1, spin: (this.rand() - 0.5) * 9 });
    }
  }
  fade(dt) {
    const b = this.boat;
    for (const l of this.lanes) {
      const age = this.t - l.born, e = l.pts.at(-1), [fx, fz] = fwd(this.go);
      l.grow = Math.min(l.len + 1, age * 62);
      const past = (e[0] - b.x) * fx + (e[1] - b.z) * fz < -10;
      l.show = damp(l.show, past || age > 46 || this.d > D.calm ? 0 : 0.8, past ? 1.2 : 1.6, dt);
      l.dead = (past || age > 46 || this.d > D.calm) && l.show < 0.02;
    }
    this.lanes = this.lanes.filter((l) => !l.dead);
    for (const m of this.murk) m.age = this.t - m.born;
    this.murk = this.murk.filter((m) => m.age < 9);
    for (const f of this.forms) { f.phase += dt * 0.35; f.turn += dt * 0.12; }
    for (const p of this.bits) { p.vy -= 13 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.a += p.spin * dt; if (p.vy < 0 && p.y < this.H(p.x, p.z)) p.o = 0; }
    this.bits = this.bits.filter((p) => p.o > 0);
    for (const br of this.bridges) { br.glow = Math.max(0, br.glow - dt * 0.5); br.gold = br.glow; while (br.rung < br.len / 7 && this.t > br.born + (br.rung * 7) / 62) this.say("rise", { n: br.rung++, top: br.top }); }
  }
}
/** 岛的岸线，跟着色器里的那一条同形。 */
export const coast = (r, seed, a) => { const s = seed * TAU; return r * (1 + 0.16 * Math.sin(a * 2 + s) + 0.11 * Math.sin(a * 3 - s * 1.7) + 0.06 * Math.sin(a * 5 + s * 3.1) + 0.03 * Math.sin(a * 11 + s * 5) + 0.016 * Math.sin(a * 23 + s * 9)); };
const pick = (a, i) => a[((i % a.length) + a.length) % a.length];
export function nearestPt(pts, x, z, box, reach) {
  if (box && (x < box[0] - reach || z < box[1] - reach || x > box[2] + reach || z > box[3] + reach)) return -1;
  let best = -1, b = reach * reach;
  for (let i = 0; i < pts.length; i++) { const d = (pts[i][0] - x) ** 2 + (pts[i][1] - z) ** 2; if (d < b) { b = d; best = i; } }
  return best;
}
export function crossing(a, b, c, d) {
  const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
}
export function middle(p) {
  let a = 0, x = 0, z = 0;
  p.forEach(([px, pz], i) => { const [qx, qz] = p[(i + 1) % p.length], k = px * qz - qx * pz; a += k; x += (px + qx) * k; z += (pz + qz) * k; });
  if (Math.abs(a) < 1e-6) return { x: p[0][0], z: p[0][1], area: 0 };
  return { x: x / (3 * a), z: z / (3 * a), area: Math.abs(a) / 2 };
}
/** 去掉绕的圈，留下一条从这头到那头的路。 */
export function straighten(track) {
  const out = [];
  for (const p of track) {
    out.push(p);
    const n = out.length;
    if (n < 4) continue;
    for (let i = 1; i < n - 2; i++) if (crossing(out[n - 2], out[n - 1], out[i - 1], out[i])) { out.splice(i, n - 1 - i); break; }
  }
  return out;
}

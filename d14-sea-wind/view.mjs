// 按剧情摆镜头：桌上、下水、海上、海图、再回到桌上。
import { clamp, ease, mix, mix3, mul, norm, smooth } from "./mat.mjs";
import { placed, forward } from "./render.mjs";
import { Scene, Chase, blank, blendCam, hull, ground, BLUE } from "./scene.mjs";
import { MOODS, blend } from "./look.mjs";
import { SCALE, wrap, D } from "./voyage.mjs";
import { GAP, ORIGIN, TILT, onA } from "./desk.mjs";
import { PAGE, READ, columns, rowY, slipPaper } from "./ink.mjs";
import { LAMPS, LAUNCH, MAP, QUOTA_AT, SLIP } from "./story.mjs";

const ORANGE = [0.851, 0.384, 0.169];
const GOLD = [1.0, 0.72, 0.36];
const TIP = 0.883; // 尖端离中心多远
const CURSOR = 0.42;
const move = (s, x, y, z) => new Float32Array([s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, x, y, z, 1]);

export class View {
  constructor(W) {
    this.W = W;
    this.scene = new Scene(W);
    this.chase = new Chase();
    this.link = W.strip(40);
    this.maps = {};
    this.focus = null;
    this.lift = [0, 0];
    this.slip = null;
  }
  /** 桌面镜头。窄屏凑近正在读的那几行。 */
  deskCam(w, h, dpr, st) {
    const a = w / h, fov = 0.6, tall = a < 0.9, low = h / dpr < 520;
    let W = 28.6, H = 16, cx = 2.5, cz = -1.25;
    if (low) { W = 24; H = 11.4; cx = 1.4; cz = -0.9; if (st.phase === "check" || (st.phase === "end" && st.route === "focus")) { cx = 2.6; cz = mix(-0.9, 1.5, smooth(0, 1, st.slip ?? 0)); } }
    if (tall) {
      W = 12.4; H = 12;
      const d = st.desk;
      cx = clamp(d.ke.x * 0.35 - 3.4, -5.6, -3.2);
      cz = -0.6;
      if (st.phase === "check" || st.phase === "end") {
        const k = st.phase === "end" && st.route === "normal" ? 0 : 1;
        cx = k ? mix(1.4, 6.6, smooth(0.6, 1, st.slip ?? 0)) : cx;
        cz = k ? 0.9 : cz;
        W = 15;
      }
      if (st.phase === "home" || (st.phase === "end" && st.route === "normal")) cx = -4.6;
    }
    const y = Math.max(W / a, H) / (2 * Math.tan(fov / 2));
    this.focus = this.focus ?? [cx, cz, y];
    this.focus = this.focus.map((q, i) => mix(q, [cx, cz, y][i], 1 - Math.exp(-2.6 * this.dt)));
    const [x, z, e] = this.focus;
    return { eye: [x, e, z], at: [x, 0, z], up: [0, 0, -1], fov, roll: 0 };
  }
  /** 屏幕点落在桌上哪里。 */
  onDesk(x, y) { return ground(this.W.vp, this.eye, x, y, 400); }

  frame(st, w, h, dpr, dt, opt = {}) {
    this.dt = dt;
    const tall = clamp((1.15 - w / h) / 0.6);
    const V = this["_" + st.phase]?.(st, w, h, dpr, dt, tall, opt);
    if (!V) return null;
    this.eye = V.cam.eye;
    this.W.sail.draw(st.v.rows, `${this.left(st)}%`);
    this.W.upload();
    this.W.render(V, w, h);
    return V;
  }
  left(st) {
    if (this.quotaFull) return "";
    const q = st.cards ? QUOTA_AT(st.v.d) : 100;
    return q < 1 ? q.toFixed(1) : q.toFixed(0);
  }

  /* ------------------------------------------------ 桌上的东西 */
  papers(V, st, { K = 1, far = 0, alpha = 1, from = null, k = 1, lie = 0 } = {}) {
    const d = st.desk, w = V.dpr;
    const rows = new Float32Array(12), wet = [2, 2, 2], blue = [0, 0, 0];
    if (d) d.rows.forEach((r, i) => {
      if (i > 2) return;
      rows.set([rowY(r) / PAGE.h, 0.52 / PAGE.h, (PAGE.left - 0.06) / PAGE.w, 1], i * 4);
      wet[i] = d.done || i < d.i || st.fresh === false ? 2 : d.wet[i] / PAGE.w;
      blue[i] = d.under[i] / PAGE.w;
    });
    if (d?.lost) { const i = 2; if (d.i < 2) { rows.set([rowY(d.lost.row) / PAGE.h, 0.52 / PAGE.h, d.lost.from / PAGE.w, 1], i * 4); blue[i] = d.lost.to / PAGE.w; wet[i] = 0; } }
    const curl = (u, v) => 0.05 * u * u * v + 0.5 * Math.max(0, u - 0.8) * Math.max(0, v - 0.75) * 3 * (1 - lie);
    const put = (tex, soft, x, card, extra) => {
      let s = K, px = x * K, pz = -ORIGIN * K, y = 0.02 * K;
      if (card && k < 1) {
        const e = ease(k);
        s = mix(card.s, s, e); px = mix(card.x, px, e); pz = mix(card.z, pz, e); y += Math.sin(e * Math.PI) * 1.6;
      }
      V.blots.push({ at: [px + (PAGE.w / 2) * s + 0.10 * K + y * 0.2, pz + (PAGE.h / 2) * s + 0.14 * K + y * 0.3, (PAGE.w / 2) * s + 0.28 * K, (PAGE.h / 2) * s + 0.28 * K], y: 0.008 * K, col: [0.16, 0.13, 0.1, 0.34 * alpha * smooth(0, 0.3, k) * (1 - far)], soft: 0.6 * K });
      V.sheets.push({ soft, tex, m: move(s, px, y, pz), fn: (u, v) => [u * PAGE.w, curl(u, v), v * PAGE.h], alpha, ...extra });
    };
    if (far < 1) put("b", "b", GAP + far * 900, from?.b, {});
    put("a", "a", -PAGE.w, from?.a, { rows, wet, blue });
  }
  cursor(V, p, tint, K = 1, extra = 0) {
    const s = CURSOR * K * (1 - 0.13 * p.tap), f = forward(TILT);
    const c = [p.x * K - f[0] * TIP * s, (0.06 + 0.10 * (1 - p.tap)) * K + extra, p.z * K - f[2] * TIP * s];
    V.blots.push({ at: [c[0] + 0.10 * K, c[2] + 0.13 * K, 0.42 * K, 0.66 * K], dir: [Math.cos(TILT), Math.sin(TILT)], y: 0.05 * K, col: [0.12, 0.1, 0.1, 0.30], soft: 0.8, round: true });
    V.arrows.push({ m: placed(c, TILT, 0, 0, s), tint, lit: 0, rim: 0.105 });
  }
  ground(V, cam) {
    V.cam = cam;
    V.center = [cam.eye[0], cam.eye[2]];
    V.flood = [0, 0, -60, 1];
    V.lamp = [cam.eye[0] - 3, cam.eye[2] - 5, 24, 0];
    V.sky = false;
  }

  /* 附件从对话框里飞出来，落在桌上 */
  _read(st, w, h, dpr, dt, tall, { cards }) {
    const V = blank(st.t, dpr), cam = this.deskCam(w, h, dpr, st);
    this.ground(V, cam);
    const k = clamp(st.t / 1.25);
    V.veil = smooth(0.05, 0.85, st.t);
    let from = null;
    if (cards && k < 1) {
      // 卡片在屏幕上的位置换成桌上的位置
      const { m } = { m: null }, T = Math.tan(cam.fov / 2), H = 2 * cam.eye[1] * T, unit = h / H;
      const spot = (r) => ({ s: r.w * dpr / unit / PAGE.w, x: cam.eye[0] + (r.x * dpr - w / 2) / unit, z: cam.eye[2] + (r.y * dpr - h / 2) / unit });
      from = { a: spot(cards.a), b: spot(cards.b) };
    }
    this.papers(V, st, { from, k });
    if (k >= 0.9) this.pair(V, st);
    return V;
  }
  pair(V, st) { this.cursor(V, st.desk.prof, BLUE); this.cursor(V, st.desk.ke, ORANGE, 1, 0.03); }

  /* 墨从断笔那儿漫出来，镜头贴着指针落到水面 */
  _launch(st, w, h, dpr, dt, tall) {
    const v = st.v, t = st.t, K = mix(1, 5, ease(clamp(t / 2.6))), dive = ease(clamp((t - 0.25) / (LAUNCH - 0.55)));
    if (t < 0.02) this.chase.h = Math.PI / 2;
    const chase = this.chase.step(v, dt, tall), top = this.deskCam(w, h, dpr, st);
    const over = { ...top, eye: mul(top.eye, K), at: mul(top.at, K) };
    const cam = blendCam({ ...over }, chase, dive);
    cam.eye[1] = Math.max(cam.eye[1], v.H(cam.eye[0], cam.eye[2]) + 1.4);
    const V = this.scene.sea(v, cam, dpr, { hoist: smooth(1.5, 3.0, t), swell: smooth(0.6, 3.4, t), mood: blend(MOODS.desk, MOODS.paper, dive) });
    V.flood = [0, 0, -1 + 560 * Math.pow(clamp(t / 3.2), 2.6) + 30 * clamp(t / 1.6), t < 3.3 ? 1 : 0];
    V.lamp = [over.eye[0] - 3 * K, over.eye[2] - 5 * K, 24 * K, 0];
    V.sky = dive > 0.02;
    // 橙色指针从桌上滑下来，转正，成了船板
    const e = ease(clamp((t - 0.1) / 1.7)), b = v.boat, ke = st.desk.ke;
    const s = mix(CURSOR * K, SCALE, e), a = TILT + wrap(b.h - TILT) * e, f = forward(a);
    const tip = [ke.x * K, 0.1 * K, ke.z * K], c0 = [tip[0] - f[0] * TIP * s, tip[1], tip[2] - f[2] * TIP * s];
    const m = e >= 1 ? hull(b) : placed(mix3(c0, [b.x, b.y + 0.24, b.z], e), a, b.roll * e, b.pitch * e, s);
    V.arrows = [{ m, tint: ORANGE, lit: e }];
    V.sheets = V.sheets.map((q) => ({ ...q, m }));
    if (t < 1.5) V.sheets = [];
    if (e < 1) V.ropes = [];
    this.papers(V, st, { K, far: Math.pow(clamp((t - 0.7) / 2.6), 2), lie: dive });
    this.cursor(V, st.desk.prof, BLUE, K);
    for (const q of V.sheets) if (q.tex !== "sail") { q.lit = dive; }
    return V;
  }
  /* 身后那张稿纸就是岸 */
  shore(V, st) {
    const b = st.v.boat;
    if (Math.hypot(b.x, b.z) > 620) return;
    const v = st.v, K = 5;
    V.sheets.push({ soft: "a", tex: "a", m: move(1, 0, 0, 0), lit: 1, fn: (u, w) => { const x = (u - 1) * PAGE.w * K, z = (w * PAGE.h - ORIGIN) * K; return [x, 0.55 + 0.55 * Math.max(0, v.H(x, z)) * smooth(0.55, 1, u), z]; } });
    this.cursor(V, st.desk.prof, BLUE, K, 0.8);
  }

  _sail(st, w, h, dpr, dt, tall) {
    const v = st.v, cam = this.chase.step(v, dt, tall), p = st.prof.k;
    if (p > 0.003) {
      // 教授一喊，镜头被往上拎，海缩成桌上一张纸
      const f = [Math.sin(this.chase.h), 0, -Math.cos(this.chase.h)], b = v.boat, e = 0.62 * p;
      const up = { eye: [b.x - f[0] * 15, 31, b.z - f[2] * 15], at: [b.x + f[0] * 5, 0, b.z + f[2] * 5], fov: 0.95, roll: 0 };
      Object.assign(cam, blendCam(cam, up, e));
    }
    const V = this.scene.sea(v, cam, dpr, { mark: this.mark });
    V.page = Math.max(p * 0.85, 0.5 * smooth(0, 0.35, st.page ?? 0));
    if (p > 0.003) {
      const b = v.boat;
      V.sheetA = p * 0.72;
      V.sheet = [b.x + 4, b.z, mix(150, 21, ease(p)), mix(120, 17, ease(p))];
      V.curl *= 1 - p;
      V.forms = V.forms.map((q) => ({ ...q, r: q.r * (1 - p) })).filter((q) => q.r > 0.1);
    }
    this.shore(V, st);
    this.ghost(V, st);
    return V;
  }
  ghost(V, st) {
    const u = st.user;
    if (u.state === "off" || u.state === "gone") return;
    if (u.n !== this.gn) { this.gn = u.n; this.W.ghost.dirty = true; this.W.ghost.draw(this.userText, u.n); }
    const b = st.v.boat, a = this.chase.h, f = [Math.sin(a), -Math.cos(a)], r = [-f[1], f[0]], tall = V.cam.fov > 1.06;
    const at = [b.x + f[0] * (tall ? 0.5 : 13) - r[0] * (tall ? 0 : 11.5), b.z + f[1] * (tall ? 0.5 : 13) - r[1] * (tall ? 0 : 11.5)];
    this.gat = this.gat ? this.gat.map((q, i) => mix(q, at[i], 1 - Math.exp(-3.4 * this.dt))) : at;
    V.ghost = { at: [...this.gat, tall ? 8.1 : 13.5, tall ? 4.8 : 7.9], dir: [Math.cos(a), Math.sin(a)], show: u.k, smear: u.push, push: [0.4, 0.1] };
  }
  _stop(st, w, h, dpr, dt, tall) {
    const cam = this.chase.step(st.v, dt, tall), V = this.scene.sea(st.v, cam, dpr, { down: st.down, wait: st.t });
    for (const m of V.murk) m.show *= 1 - st.down;
    return V;
  }
  _last(st, w, h, dpr, dt, tall) { return this.scene.sea(st.v, this.chase.step(st.v, dt, tall), dpr, { down: st.down }); }
  _land(st, w, h, dpr, dt, tall) { this.hold = this.chase.step(st.v, dt, tall); return this.scene.sea(st.v, this.hold, dpr, {}); }

  /* ------------------------------------------------ 海图 */
  mapCam(st, w, h) {
    const c = st.chart, a = w / h, tall = a < 1, fov = 0.62, tilt = tall ? clamp(1.12 - a * 0.35, 0.5, 1.1) : 0;
    const ux = [c.ex[1], -c.ex[0]], U = [Math.cos(tilt) * ux[0] - Math.sin(tilt) * -c.ex[0] * 1, Math.cos(tilt) * ux[1] - Math.sin(tilt) * -c.ex[1] * 1];
    const span = c.far + 2 * (tall ? 780 : 860), W = tall ? span * Math.cos(tilt) + 760 : span, H = tall ? span * Math.sin(tilt) + 500 : 1500;
    const y = Math.max(W / a, H) / (2 * Math.tan(fov / 2));
    return { y, psi: Math.atan2(U[0], -U[1]), fov, mid: c.mid };
  }
  crane(st, w, h, p) {
    const m = this.mapCam(st, w, h), b = st.v.boat, H0 = this.hold.eye[1];
    const y = H0 * Math.pow(m.y / H0, p), k = (y - H0) / (m.y - H0), th = mix(0.40, Math.PI / 2, smooth(0.04, 0.72, p)), psi = this.chase.h + wrap(m.psi - this.chase.h) * smooth(0.22, 0.86, p);
    const g = st.v.goal, s = 0.86 * smooth(0.05, 0.42, p), c = [mix(mix(b.x, g.x, s), m.mid[0], k), mix(mix(b.z, g.z, s), m.mid[1], k)], f = [Math.sin(psi), -Math.cos(psi)], back = y / Math.tan(th);
    const cam = { eye: [c[0] - f[0] * back, y, c[1] - f[1] * back], at: [c[0], 0, c[1]], up: norm([f[0] * Math.sin(th), Math.cos(th), f[1] * Math.sin(th)]), fov: mix(this.hold.fov, m.fov, smooth(0, 0.6, p)), roll: 0 };
    return p < 0.12 ? { ...blendCam(this.hold, cam, smooth(0, 0.12, p)) } : cam;
  }
  sea(st, cam, dpr) {
    const v = st.v, c = st.chart, V = this.scene.sea(v, cam, dpr, {}), y = cam.eye[1], t = st.phase === "rise" ? st.t : 99;
    V.map = smooth(90, 520, y);
    V.swell *= 1 - V.map;
    V.center = [mix(v.boat.x, c.mid[0], V.map), mix(v.boat.z, c.mid[1], V.map)];
    V.dawn = smooth(MAP.meet - 0.4, MAP.dry + 2.2, t);
    if (!this.landed) { this.landed = true; c.left.born = v.t; }
    const goal = V.isles.find((s) => s.far), lit = smooth(MAP.meet, MAP.meet + 0.7, t);
    if (goal) { goal.lit = lit; goal.r = mix(58, 92, V.map); }
    c.left.lit = 1;
    const near = V.isles.filter((s) => !s.far && V.map < 0.5), mine = V.map >= 0.5 ? c.isles : [];
    V.isles = [...near, goal, ...mine, c.left].filter(Boolean);
    V.axis = [...c.ex, c.mid[0] * c.ex[0] + c.mid[1] * c.ex[1], 0];
    V.light = [...c.end, 3200 * ease(clamp((t - MAP.meet - 0.3) / 3.2)), 1];
    c.land.forEach((s, i) => V.land.set([s.x, s.z, s.r], i * 3));
    if (V.map > 0.5) { V.arrows = []; V.sheets = []; V.ropes = []; V.skiffs = []; V.sparks = []; V.bits = []; V.blots = []; V.bridges = []; V.foam = []; V.murk = []; }
    this.routes(V, st, t, dpr, smooth(260, 900, y));
    return V;
  }
  strip(k, pts, y = 74) {
    if (!this.maps[k]) { this.maps[k] = this.W.strip(pts.length + 2); this.W.lay(this.maps[k], pts.map((p) => [p[0], y, p[2], p[3]])); this.maps[k].end = pts.at(-1)[3]; }
    return this.maps[k];
  }
  routes(V, st, t, dpr, a) {
    if (a <= 0.01) return;
    const c = st.chart, S = V.sparks, dawn = V.dawn, foam = mix3(V.mood.foam, [0.36, 0.42, 0.55], dawn);
    const put = (k, pts, o) => { const s = this.strip(k, pts); V.ropes.push({ strip: s, wide: 0, y: 0, dpr, ...o, col: [...o.col.slice(0, 3), o.col[3] * a] }); return s.end; };
    const at = (pts, s) => { let i = 1; while (i < pts.length - 1 && pts[i][3] < s) i++; const p = pts[i - 1], q = pts[i], k = clamp((s - p[3]) / Math.max(1e-6, q[3] - p[3])); return [mix(p[0], q[0], k), 80, mix(p[2], q[2], k)]; };
    const warm = mix3(GOLD, [0.80, 0.36, 0.14], dawn);
    const W = c.west.at(-1)[3], E = c.east.at(-1)[3], P = c.path.at(-1)[3];
    // 左边这一截，早就亮着
    put("west", c.west, { px: 2.6, col: [...warm, 0.95] });
    const met = t >= MAP.meet;
    put("east", c.east, { px: 2.0, col: [...foam, 0.42] });
    // 缺口：光走到左岛的岸边，过不去
    if (t > MAP.gap - 3 && t < MAP.run) {
      const u = ((t - MAP.gap + 3) % 1.7) / 1.7, p = at(c.west, W * Math.min(1, u * 1.35)), die = smooth(1, 0.74, u);
      S.push({ at: [...p, 0], px: (5 + 4 * smooth(0.7, 0.9, u)) * dpr, col: [...GOLD, a * die] });
    }
    // 玩家走过的全部
    const old = smooth(MAP.old - 0.6, MAP.run, t);
    if (old > 0) {
      put("all", c.all, { px: 1.5, col: [...foam, 0.38], cut: [-1, c.all.at(-1)[3] * old] });
      this.spans ??= c.bridges.filter((b) => b.ok && b.pts.length > 2).slice(-90);
      const n = this.spans.length;
      this.spans.forEach((b, i) => {
        const on = smooth(0, 0.35, t - MAP.old - 0.3 - (i / Math.max(1, n)) * 2.2);
        if (on <= 0) return;
        let q = 0;
        put("b" + i, b.pts.map((p, j) => ((q += j ? Math.hypot(p[0] - b.pts[j - 1][0], p[1] - b.pts[j - 1][1]) : 0), [p[0], 0, p[1], q])), { px: 2.2 + 1.6 * (1 - smooth(0, 1.2, t - MAP.old - 0.3 - (i / n) * 2.2)), col: [...mix3(foam, warm, 0.35), 0.75 * on] });
      });
    }
    // 光从左岛出发，沿着用得上的那条，一直追到右岛
    const run = Math.pow(clamp((t - MAP.run) / (MAP.meet - MAP.run)), 0.85);
    if (run > 0) {
      put("glow", c.path, { px: 7, col: [...warm, 0.22], cut: [-1, P * run] });
      put("path", c.path, { px: 3, col: [...warm, 1], cut: [-1, P * run] });
      if (run < 1) S.push({ at: [...at(c.path, P * run), 0], px: 11 * dpr, col: [...GOLD, a] });
    }
    const over = clamp((t - MAP.meet) / 1.5);
    if (met) {
      put("east2", c.east, { px: 2.8, col: [...warm, 1], cut: [-1, E * over] });
      if (over < 1) S.push({ at: [...at(c.east, E * over), 0], px: 11 * dpr, col: [...GOLD, a] });
    }
    // 通了以后，光一直这么走着
    if (t > MAP.dry + 0.6) for (let i = 0; i < 3; i++) {
      const s = ((t * 0.085 + i / 3) % 1) * (W + P + E), p = s < W ? at(c.west, s) : s < W + P ? at(c.path, s - W) : at(c.east, s - W - P);
      S.push({ at: [...p, 0], px: 5 * dpr, col: [...mix3(GOLD, [1, 0.62, 0.3], dawn), 0.85 * a] });
    }
  }
  _rise(st, w, h, dpr) { return this.sea(st, this.crane(st, w, h, clamp(st.t / MAP.up)), dpr); }

  /* 地图接着往后退：整片海不过是两份稿子之间那条空 */
  _back(st, w, h, dpr) {
    const c = st.chart, t = st.t, a = this.crane(st, w, h, 1);
    if (t < 0.02) this.focus = null;
    const desk = this.deskCam(w, h, dpr, { ...st, phase: "check", slip: 0 });
    const s0 = [c.west.at(-1)[0], c.west.at(-1)[2]], e0 = [c.east[0][0], c.east[0][2]], K = Math.hypot(e0[0] - s0[0], e0[1] - s0[1]) / GAP;
    const ex = [(e0[0] - s0[0]) / K / GAP, (e0[1] - s0[1]) / K / GAP], ey = [-ex[1], ex[0]];
    if (t > 3.3) {
      const V = this.table(st, w, h, dpr);
      return V;
    }
    const to = ([x, y, z]) => [s0[0] + (ex[0] * x + ey[0] * z) * K, y * K, s0[1] + (ex[1] * x + ey[1] * z) * K];
    const big = { eye: to(desk.eye), at: to(desk.at), up: [-ey[0], 0, -ey[1]], fov: desk.fov, roll: 0 }, k = ease(clamp(t / 3.2));
    const cam = blendCam(a, big, k), y = a.eye[1] * Math.pow(big.eye[1] / a.eye[1], k), q = (y - a.eye[1]) / (big.eye[1] - a.eye[1] || 1);
    const at = mix3(a.at, big.at, q);
    Object.assign(cam, { eye: [at[0], y, at[2]], at });
    const V = this.sea(st, cam, dpr), al = smooth(0.7, 2.6, t);
    const M = new Float32Array([ex[0] * K, 0, ex[1] * K, 0, 0, K, 0, 0, ey[0] * K, 0, ey[1] * K, 0, s0[0], 100, s0[1], 1]);
    const lay = (x) => { const m = M.slice(); m[12] += ex[0] * K * x - ey[0] * K * ORIGIN; m[14] += ex[1] * K * x - ey[1] * K * ORIGIN; return m; };
    V.sheets = [{ soft: "a", tex: "a", m: lay(-PAGE.w), alpha: al, fn: (u, v) => [u * PAGE.w, 0, v * PAGE.h] }, { soft: "b", tex: "b", m: lay(GAP), alpha: al, fn: (u, v) => [u * PAGE.w, 0, v * PAGE.h] }];
    return V;
  }
  /** 回到桌上：两份稿子已经连着。 */
  table(st, w, h, dpr, dt) {
    const V = blank(st.t, dpr), cam = this.deskCam(w, h, dpr, st);
    this.ground(V, cam);
    st.fresh = false;
    this.papers(V, st, {});
    const pts = [];
    for (let i = 0; i <= 36; i++) { const x = mix(-2.6, GAP + 3.0, i / 36); pts.push([x, 0.1, 0.05 * Math.sin(x * 1.7) * smooth(-0.5, 1, x) * smooth(GAP + 0.5, GAP - 1, x), x]); }
    this.W.lay(this.link, pts);
    V.ropes.push({ strip: this.link, wide: 0.075, px: 1.5, dpr, y: 0, col: [0.114, 0.141, 0.251, 1] });
    // 一盏盏校验灯
    V.dots = [];
    LAMPS.forEach((x, i) => {
      const on = (st.lamp ?? -1) >= i || st.phase === "end", z = pts[Math.round(((x + 2.6) / (GAP + 5.6)) * 36)]?.[2] ?? 0;
      V.dots.push({ at: [x, z, 0.17, 0.17], y: 0.12, col: on ? [0.23, 0.56, 0.36, 1] : [0.114, 0.141, 0.251, 1], soft: 0.12, round: true });
      V.dots.push({ at: [x, z, 0.105, 0.105], y: 0.13, col: on ? [0.66, 0.9, 0.62, 1] : [0.95, 0.91, 0.82, 1], soft: 0.15, round: true });
    });
    if (st.route === "focus") {
      this.slip ??= this.W.tex.slip = this.W.texture(slipPaper(this.W.canvas));
      const k = ease(st.slip ?? 0), x = SLIP.x + k * SLIP.move, z = SLIP.z;
      V.sheets.push({ shade: { at: [x + 0.08, z + 0.1, SLIP.w / 2 + 0.2, SLIP.h / 2 + 0.2], y: 0.14, col: [0.16, 0.13, 0.1, 0.36], soft: 0.4 }, soft: "sail", tex: "slip", m: move(1, x - SLIP.w / 2, 0.16, z - SLIP.h / 2), fn: (u, v) => [u * SLIP.w, 0, v * SLIP.h] });
    }
    return V;
  }
  _check(st, w, h, dpr, dt) { const V = this.table(st, w, h, dpr, dt); if (V) this.pairUp(V, st); return V; }
  pairUp(V, st) { this.cursor(V, st.desk.prof, BLUE, 1, 0.14); this.cursor(V, st.desk.ke, ORANGE, 1, 0.17); }
  _end(st, w, h, dpr, dt) { return st.route === "normal" ? this._home(st, w, h, dpr, dt) : this._check(st, w, h, dpr, dt); }

  /* ------------------------------------------------ 普通路线：海合回纸里 */
  _fold(st, w, h, dpr, dt, tall) {
    const v = st.v, t = st.t, k = ease(clamp((t - 0.9) / 3.6)), cam = this.chase.step(v, dt, tall), f = [Math.sin(this.chase.h), 0, -Math.cos(this.chase.h)], b = v.boat;
    const top = { eye: [b.x + 2, 44, b.z], at: [b.x + 2, 0, b.z], up: f, fov: 0.6 };
    const V = this.scene.sea(v, blendCam(cam, top, k), dpr, { swell: 1 - k, hoist: 1 - smooth(1.6, 3.4, t), down: smooth(0.6, 1.8, t) });
    V.page = smooth(0.4, 2.6, t) * 1.6;
    V.sheetA = smooth(1.4, 3.4, t);
    V.sheet = [b.x, b.z, mix(150, 11, k), mix(120, 14, k)];
    // 帆落下，船板放平，又只是一枚指针
    const flat = smooth(1.6, 3.2, t);
    V.arrows = [{ m: placed([b.x, b.y + 0.24 + 1.1 * flat, b.z], b.h, b.roll * (1 - flat), b.pitch * (1 - flat), SCALE), tint: ORANGE, lit: 1 - flat, rim: 0.105 * flat }];
    if (t > 3.0) { V.sheets = V.sheets.filter((s) => s.tex !== "sail"); V.ropes = []; V.foam = []; }
    return V;
  }
  _home(st, w, h, dpr) {
    const V = blank(st.t, dpr), cam = this.deskCam(w, h, dpr, st);
    this.ground(V, cam);
    this.papers(V, st, {});
    this.pair(V, st);
    return V;
  }
}

// 给它一份场面，画出一帧。只管画，不管发生了什么。
import { add, clamp, cross, lookAt, mix, mul, mul4, norm, perspective, sub } from "./mat.mjs";
import { PROGRAMS } from "./shaders.mjs";
import { ZEROS } from "./sea.mjs";
import { PAGE, Murk, Sail, chatGhost, grain, sheetA, sheetB, writing } from "./ink.mjs";

const TAU = Math.PI * 2;

function compile(gl, name) {
  const { vs, fs } = PROGRAMS[name];
  const make = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return s;
  };
  const p = gl.createProgram(),
    v = make(gl.VERTEX_SHADER, vs),
    f = make(gl.FRAGMENT_SHADER, fs);
  gl.attachShader(p, v);
  gl.attachShader(p, f);
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost())
    throw new Error(`${name}: ${gl.getShaderInfoLog(v)} ${gl.getShaderInfoLog(f)} ${gl.getProgramInfoLog(p)}`);
  const u = {},
    a = {};
  for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
    const { name: n, type, size } = gl.getActiveUniform(p, i);
    u[n.replace("[0]", "")] = { at: gl.getUniformLocation(p, n), type, size };
  }
  for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES); i++) {
    const { name: n } = gl.getActiveAttrib(p, i);
    a[n] = gl.getAttribLocation(p, n);
  }
  return { p, u, a };
}

export const forward = (h) => [Math.sin(h), 0, -Math.cos(h)];
/** 船和指针的摆放：朝向 h，侧倾 roll，俯仰 pitch。局部 -z 是尖端。 */
export function placed([x, y, z], h, roll = 0, pitch = 0, s = 1) {
  const f = forward(h),
    r = [Math.cos(h), 0, Math.sin(h)],
    up = [0, 1, 0];
  const f2 = norm(add(mul(f, Math.cos(pitch)), mul(up, Math.sin(pitch))));
  const u1 = cross(r, f2);
  const r2 = add(mul(r, Math.cos(roll)), mul(u1, -Math.sin(roll))),
    u2 = cross(r2, f2);
  return new Float32Array([...mul(r2, s), 0, ...mul(u2, s), 0, ...mul(f2, -s), 0, x, y, z, 1]);
}
const IDENT = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

export class World {
  constructor(gl, canvas) {
    this.gl = gl;
    this.canvas = canvas;
    this.progs = {};
    this.unit = {};
    for (const n of Object.keys(PROGRAMS)) this.progs[n] = compile(gl, n);
    this.meshes();
    const tex = (src, o = {}) => this.texture(src, o);
    this.tex = {
      grain: tex(grain(256), { wrap: gl.REPEAT }),
      a: tex(sheetA(canvas)),
      b: tex(sheetB(canvas)),
      writing: tex(writing(canvas), { wrap: gl.REPEAT }),
    };
    this.murk = new Murk(canvas);
    this.tex.murk = tex(this.murk.g.canvas);
    this.sail = new Sail(canvas);
    this.tex.sail = tex(this.sail.g.canvas);
    this.ghost = chatGhost(canvas);
    this.tex.ghost = tex(this.ghost.canvas, { premul: false });
    this.cache = new Map();
  }

  /* ---------------------------------------------------------------- 贴图与网格 */
  texture(src, { wrap, old, premul = true } = {}) {
    const { gl } = this,
      t = old ?? gl.createTexture();
    gl.activeTexture(gl.TEXTURE7);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    if (src.data) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, src.size, src.size, 0, gl.RGBA, gl.UNSIGNED_BYTE, src.data);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap ?? gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap ?? gl.CLAMP_TO_EDGE);
    const ext = (this.aniso ??= gl.getExtension("EXT_texture_filter_anisotropic"));
    if (ext) gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    return t;
  }
  /** attrs：{ 名字: [每点几个数, 数组, 是否逐实例] } */
  mesh(attrs, index, mode) {
    const { gl } = this,
      m = { buf: {}, size: {}, inst: {}, mode: mode ?? gl.TRIANGLES, vao: {} };
    for (const [k, [n, data, inst]] of Object.entries(attrs)) {
      m.buf[k] = gl.createBuffer();
      m.size[k] = n;
      m.inst[k] = !!inst;
      gl.bindBuffer(gl.ARRAY_BUFFER, m.buf[k]);
      gl.bufferData(gl.ARRAY_BUFFER, typeof data === "number" ? data * 4 : new Float32Array(data), typeof data === "number" ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
      if (!inst) m.count = typeof data === "number" ? 0 : data.length / n;
    }
    if (index) {
      m.ibo = gl.createBuffer();
      gl.bindVertexArray(null);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ibo);
      const big = index.length > 0 && m.count > 65535;
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, big ? new Uint32Array(index) : new Uint16Array(index), gl.STATIC_DRAW);
      m.itype = big ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;
      m.count = index.length;
    }
    return m;
  }
  fill(m, k, data, at = 0) {
    const { gl } = this;
    gl.bindBuffer(gl.ARRAY_BUFFER, m.buf[k]);
    gl.bufferSubData(gl.ARRAY_BUFFER, at * 4, data);
  }
  free(m) {
    for (const b of Object.values(m.buf)) this.gl.deleteBuffer(b);
    for (const v of Object.values(m.vao)) this.gl.deleteVertexArray(v);
    if (m.ibo) this.gl.deleteBuffer(m.ibo);
  }

  meshes() {
    const { gl } = this;
    this.quad = this.mesh({ aP: [2, [-1, -1, 1, -1, -1, 1, 1, 1]] }, null, gl.TRIANGLE_STRIP);
    // 海：离船越远圈越疏，一直铺到天边
    const A = 300,
      R = 210,
      p = [0, 0],
      ix = [];
    for (let j = 1; j <= R; j++) {
      const r = j < 70 ? j * 0.42 : 29 * Math.pow(12000 / 29, (j - 69) / (R - 69));
      for (let i = 0; i < A; i++) p.push(Math.cos(((i + (j % 2) * 0.5) / A) * TAU) * r, Math.sin(((i + (j % 2) * 0.5) / A) * TAU) * r);
    }
    const at = (j, i) => (j ? 1 + (j - 1) * A + (i % A) : 0);
    for (let i = 0; i < A; i++) ix.push(0, at(1, i), at(1, i + 1));
    for (let j = 1; j < R; j++)
      for (let i = 0; i < A; i++) {
        const s = j % 2;
        if (s) ix.push(at(j, i), at(j + 1, i), at(j + 1, i + 1), at(j, i), at(j + 1, i + 1), at(j, i + 1));
        else ix.push(at(j, i), at(j + 1, i), at(j, i + 1), at(j + 1, i), at(j + 1, i + 1), at(j, i + 1));
      }
    this.sea = this.mesh({ aP: [2, p] }, ix);

    // 指针。轮廓就是桌上那枚光标，沿自己的轴摆正
    const raw = [[0, 0], [6.5, 15.7], [1.42, 13.55], [1.42, 20.2], [-1.42, 20.2], [-1.42, 13.55], [-6.5, 15.7]].map(([x, y]) => [x * 0.092, (y - 9.6) * 0.092]);
    const inner = [[0, 0.44], [0.36, 1.28], [0.08, 1.02 + 0.13], [0.03, 1.7], [-0.03, 1.7], [-0.08, 1.15], [-0.36, 1.28]].map(([x, y]) => [x, y - 0.883]);
    const P = [],
      N = [],
      E = [],
      push = (q, n, e) => (P.push(...q), N.push(...n), E.push(e));
    const H = 0.17,
      n = raw.length;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n,
        a = raw[i],
        b = raw[j],
        c = inner[i],
        d = inner[j];
      const top = (q) => [q[0], H, q[1]];
      for (const [q, e] of [[a, 0], [b, 0], [d, 0.3], [a, 0], [d, 0.3], [c, 0.3]]) push(top(q), [0, 1, 0], e);
      const nn = norm([b[1] - a[1], 0, -(b[0] - a[0])]);
      const lo = (q) => [q[0] * 0.86, -0.05, q[1] * 0.9];
      for (const q of [top(a), lo(a), lo(b), top(a), lo(b), top(b)]) push(q, nn, 0);
    }
    for (const t of [[0, 1, 6], [1, 2, 6], [2, 5, 6], [2, 3, 5], [3, 4, 5]]) for (const i of t) push([inner[i][0], H, inner[i][1]], [0, 1, 0], 0.3);
    this.arrow = this.mesh({ aP: [3, P], aN: [3, N], aE: [1, E] });

    // 岛
    const S = 144,
      L = 17,
      q = [];
    for (let i = 0; i < L; i++)
      for (let s = 0; s < S; s++) {
        const a = (s / S) * TAU - Math.PI,
          b = ((s + 1) / S) * TAU - Math.PI;
        q.push(a, i, 0, b, i, 0, b, i, 1, a, i, 0, b, i, 1, a, i, 1, a, i, 1, b, i, 1, (a + b) / 2, i, 2);
      }
    const inst = () => ({ iA: [4, 4 * 160, true], iB: [4, 4 * 160, true] });
    this.isle = this.mesh({ aP: [3, q], ...inst() });
    const ring = [],
      ri = [];
    for (let j = 0; j <= 14; j++) for (let s = 0; s <= 72; s++) ring.push(Math.cos((s / 72) * TAU) * mix(0.42, 1, j / 14), Math.sin((s / 72) * TAU) * mix(0.42, 1, j / 14));
    for (let j = 0; j < 14; j++) for (let s = 0; s < 72; s++) ri.push(j * 73 + s, j * 73 + s + 1, j * 73 + s + 74, j * 73 + s, j * 73 + s + 74, j * 73 + s + 73);
    this.shoal = this.mesh({ aP: [2, ring], iA: [4, 4 * 160, true], iB: [4, 4 * 160, true] }, ri);

    // 小纸船
    const T = [],
      TN = [],
      tri = (a, b, c) => { T.push(...a, ...b, ...c); TN.push(0, 1, 0, 0, 1, 0, 0, 1, 0); };
    const bow = [0, 0.62, -1.05], ster = [0, 0.62, 1.05], kb = [0, 0, -0.5], ks = [0, 0, 0.5], pk = [0, 0.98, 0];
    for (const s of [-1, 1]) {
      const m = [0.46 * s, 0.4, 0], bb = [0.2 * s, 0.06, 0];
      tri(bow, m, bb); tri(bow, bb, kb); tri(ster, m, bb); tri(ster, bb, ks); tri(kb, bb, ks);
      tri([0.05 * s, 0.32, -0.62], pk, [0.05 * s, 0.32, 0.62]); tri(bow, m, [0, 0.36, -0.5]); tri(ster, m, [0, 0.36, 0.5]); tri(m, [0, 0.36, -0.5], [0, 0.36, 0.5]);
    }
    this.skiff = this.mesh({ aP: [3, T], aN: [3, TN], iA: [4, 4 * 64, true], iB: [4, 4 * 64, true] });
    this.bits = this.mesh({ aP: [2, [-1, -1, 1, -1, -1, 1, 1, 1]], iA: [4, 4 * 420, true], iB: [4, 4 * 420, true] }, null, gl.TRIANGLE_STRIP);

    const grid = (nu, nv) => {
      const g = [], gi = [];
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) g.push(i / nu, j / nv);
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = j * (nu + 1) + i; gi.push(k, k + 1, k + nu + 2, k, k + nu + 2, k + nu + 1); }
      return [g, gi];
    };
    this.form = this.mesh({ aP: [2, grid(168, 28)[0]] }, grid(168, 28)[1]);
    const [dg, di] = grid(40, 10);
    this.decal = this.mesh({ aP: [2, dg.map((x) => x * 2 - 1)] }, di);
    const soft = (nu, nv) => {
      const [g, gi] = grid(nu, nv);
      return { nu, nv, mesh: this.mesh({ aP: [3, 3 * (nu + 1) * (nv + 1)], aN: [3, 3 * (nu + 1) * (nv + 1)], aUV: [2, g] }, gi), P: new Float32Array(3 * (nu + 1) * (nv + 1)), N: new Float32Array(3 * (nu + 1) * (nv + 1)) };
    };
    this.soft = { a: soft(44, 44), b: soft(24, 24), sail: soft(22, 26) };
    this.trail = this.strip(5200);
    this.route = this.strip(5200);
    this.ropes = this.strip(400);
    this.foam = this.mesh({ aP: [2, 2 * 720], aN: [2, 2 * 720], aS: [4, 4 * 720] }, null, gl.TRIANGLE_STRIP);
    this.lane = this.mesh({ aP: [2, 2 * 320], aN: [2, 2 * 320], aS: [2, 2 * 320] }, null, gl.TRIANGLE_STRIP);
  }
  strip(n) {
    return Object.assign(this.mesh({ aP: [3, 6 * n], aT: [3, 6 * n], aS: [2, 4 * n] }, null, this.gl.TRIANGLE_STRIP), { cap: n, n: 0 });
  }
  /** 折线写进带子。points：[x, y, z, 沿长] */
  lay(s, points, from = 0) {
    const n = Math.min(points.length, s.cap),
      k = n - from;
    s.count = n * 2;
    if (k <= 0) return;
    const P = new Float32Array(k * 6),
      T = new Float32Array(k * 6),
      S = new Float32Array(k * 4);
    for (let i = from; i < n; i++) {
      const a = points[Math.max(0, i - 1)],
        b = points[Math.min(n - 1, i + 1)],
        p = points[i],
        t = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]),
        o = i - from;
      P.set([p[0], p[1], p[2], p[0], p[1], p[2]], o * 6);
      T.set([...t, ...t], o * 6);
      S.set([-1, p[3], 1, p[3]], o * 4);
    }
    this.fill(s, "aP", P, from * 6);
    this.fill(s, "aT", T, from * 6);
    this.fill(s, "aS", S, from * 4);
  }
  /** 软纸：fn(u, v) 给出每一点的位置。 */
  shape(s, fn) {
    const { nu, nv, P, N } = s,
      w = nu + 1;
    for (let j = 0, k = 0; j <= nv; j++) for (let i = 0; i <= nu; i++, k += 3) P.set(fn(i / nu, j / nv), k);
    const at = (i, j) => { const k = 3 * (clamp(j, 0, nv) * w + clamp(i, 0, nu)); return [P[k], P[k + 1], P[k + 2]]; };
    for (let j = 0, k = 0; j <= nv; j++) for (let i = 0; i <= nu; i++, k += 3) N.set(norm(cross(sub(at(i, j + 1), at(i, j - 1)), sub(at(i + 1, j), at(i - 1, j)))), k);
    this.fill(s.mesh, "aP", P);
    this.fill(s.mesh, "aN", N);
  }
  /** 一座纸桥：桥面、两面墙、拱腹。pts：[x, z, 桥面高, 沿长, 出生时刻] */
  bridge(b) {
    let m = this.cache.get(b);
    if (m) return m;
    const P = [], S = [], ix = [], SPAN = b.span ?? 7, hw = b.half ?? 0.95, pts = b.pts, n = pts.length;
    const nor = pts.map((_, i) => { const a = pts[Math.max(0, i - 1)], c = pts[Math.min(n - 1, i + 1)], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1; return [-(c[1] - a[1]) / l, (c[0] - a[0]) / l]; });
    const belly = (s, y) => { const f = Math.abs(((s / SPAN) % 1) - 0.5) / 0.41; return f >= 1 ? -1.6 : Math.max(-1.6, (y - 0.62) * Math.sqrt(1 - f * f)); };
    const row = (side, h, type) => {
      const o = P.length / 4;
      pts.forEach(([x, z, y, s, t], i) => { const [nx, nz] = nor[i], v = h(y, s); P.push(x + nx * hw * side, v[0], z + nz * hw * side, t); S.push(s, side, v[1], type); });
      return o;
    };
    const join = (a, c) => { for (let i = 0; i < n - 1; i++) ix.push(a + i, c + i, c + i + 1, a + i, c + i + 1, a + i + 1); };
    join(row(-1, (y) => [y, 1], 0), row(1, (y) => [y, 1], 0));
    for (const s of [-1, 1]) join(row(s, (y) => [y + 0.42, 1], 1), row(s, (y, q) => [belly(q, y), 0], 1));
    join(row(-1, (y, q) => [belly(q, y), 0], 2), row(1, (y, q) => [belly(q, y), 0], 2));
    m = this.mesh({ aP: [4, P], aS: [4, S] }, ix);
    this.cache.set(b, m);
    return m;
  }
  forget(keep) {
    for (const [k, m] of this.cache) if (!keep.has(k)) { this.free(m); this.cache.delete(k); }
  }

  /* ---------------------------------------------------------------- 画 */
  use(name, extra = {}) {
    const { gl } = this,
      pr = this.progs[name];
    if (this.cur !== pr) { gl.useProgram(pr.p); this.cur = pr; pr.fresh = false; }
    if (!pr.fresh || pr.stamp !== this.stamp) { this.set(pr, this.common); pr.stamp = this.stamp; pr.fresh = true; }
    this.set(pr, extra);
    return pr;
  }
  set(pr, o) {
    const { gl } = this;
    for (const k in o) {
      const u = pr.u[k];
      if (!u) continue;
      const v = o[k];
      switch (u.type) {
        case gl.FLOAT: u.size > 1 ? gl.uniform1fv(u.at, v) : gl.uniform1f(u.at, v); break;
        case gl.FLOAT_VEC2: gl.uniform2fv(u.at, v); break;
        case gl.FLOAT_VEC3: gl.uniform3fv(u.at, v); break;
        case gl.FLOAT_VEC4: gl.uniform4fv(u.at, v); break;
        case gl.FLOAT_MAT4: gl.uniformMatrix4fv(u.at, false, v); break;
        case gl.SAMPLER_2D: {
          const slot = { uGrain: 0, uText: 1, uTex: 2 }[k];
          gl.activeTexture(gl.TEXTURE0 + slot);
          gl.bindTexture(gl.TEXTURE_2D, v);
          gl.uniform1i(u.at, slot);
        }
      }
    }
  }
  draw(m, n) {
    const { gl } = this,
      pr = this.cur;
    let v = m.vao[pr.p.id ??= Math.random()];
    if (!v) {
      v = m.vao[pr.p.id] = gl.createVertexArray();
      gl.bindVertexArray(v);
      for (const [k, at] of Object.entries(pr.a)) {
        if (!m.buf[k]) continue;
        gl.bindBuffer(gl.ARRAY_BUFFER, m.buf[k]);
        gl.enableVertexAttribArray(at);
        gl.vertexAttribPointer(at, m.size[k], gl.FLOAT, false, 0, 0);
        if (m.inst[k]) gl.vertexAttribDivisor(at, 1);
      }
      if (m.ibo) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ibo);
    }
    gl.bindVertexArray(v);
    if (n !== undefined) m.ibo ? gl.drawElementsInstanced(m.mode, m.count, m.itype, 0, n) : gl.drawArraysInstanced(m.mode, 0, m.count, n);
    else m.ibo ? gl.drawElements(m.mode, m.count, m.itype, 0) : gl.drawArrays(m.mode, 0, m.count);
    gl.bindVertexArray(null);
  }

  /** v 是这一帧的场面，w h 是画布像素。 */
  render(v, w, h) {
    const { gl } = this,
      M = v.mood,
      cam = v.cam;
    this.stamp = (this.stamp ?? 0) + 1;
    const L = lookAt(cam.eye, cam.at, cam.roll ?? 0);
    if (cam.up) {
      // 俯视时上方向由场面指定
      const f = L.f, r = norm(cross(f, cam.up)), u = cross(r, f), e = cam.eye;
      L.m = new Float32Array([r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, -(r[0] * e[0] + r[1] * e[1] + r[2] * e[2]), -(u[0] * e[0] + u[1] * e[1] + u[2] * e[2]), f[0] * e[0] + f[1] * e[1] + f[2] * e[2], 1]);
      L.r = r; L.u = u;
    }
    const near = clamp(cam.eye[1] * 0.04, 0.15, 60),
      P = perspective(cam.fov, w / h, near, 26000 + cam.eye[1] * 1.5);
    if (cam.shift) { P[8] = cam.shift[0]; P[9] = cam.shift[1]; }
    const VP = mul4(P, L.m);
    this.vp = VP;
    this.camera = L;
    this.common = {
      uVP: VP, uEye: cam.eye, uSun: M.sun, uSkyTop: M.skyTop, uSkyLow: M.skyLow, uGlow: M.glow, uSeaA: M.seaA, uSeaB: M.seaB, uShade: M.shade, uFoam: M.foam, uInk: M.ink,
      uFog: M.fog, uNight: M.night, uCalm: v.calm, uMap: v.map, uDawn: v.dawn, uBend: v.bend, uCurl: v.curl, uGrain: this.tex.grain, uText: this.tex.writing,
      uBoat: v.boat ?? [0, 0, 0, 0], uTime: v.t, uSwell: v.swell, uMath: v.math, uWarp: v.warp, uMO: [...v.mo, ...v.md], uNow: v.t, uView: [w, h], uZ: ZS,
    };
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.depthFunc(gl.LEQUAL);

    /* 天和海。刚从附件里拿出来时，桌面还没显出来 */
    const veil = v.veil ?? 1;
    if (veil < 1) { gl.enable(gl.BLEND); gl.blendColor(0, 0, 0, veil); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ZERO); } else gl.disable(gl.BLEND);
    if (veil > 0.002) {
      if (v.sky !== false) {
        gl.depthMask(false);
        this.use("sky", { uInv: invert(VP) });
        this.draw(this.quad);
        gl.depthMask(true);
      }
      this.use("sea", { uCenter: v.center, uLevel: 0, uWriting: v.writing, uPage: v.page, uLines: v.lines ?? 1, uFlood: v.flood, uSheet: v.sheet, uSheetA: v.sheetA, uLand: v.land, uAxis: v.axis ?? [1, 0, 0, 0], uLit: v.light ?? [0, 0, 0, 0], uCell: (v.cell ?? 4.4) * v.dpr, uLamp: v.lamp });
      this.draw(this.sea);
    }

    /* 贴着水面的东西 */
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    const isles = v.isles.slice(0, 160),
      I = isles.length;
    if (I) {
      const A = new Float32Array(I * 4), B = new Float32Array(I * 4);
      isles.forEach((s, i) => { A.set([s.x, s.z, s.r, s.h], i * 4); B.set([s.seed, s.born, s.kind ?? 0, s.lit ?? 0], i * 4); });
      for (const m of [this.isle, this.shoal]) { this.fill(m, "iA", A); this.fill(m, "iB", B); }
    }
    if (I && v.map < 0.98) { this.use("shoal"); this.draw(this.shoal, I); }
    for (const l of v.lanes) this.drawLane(l);
    for (const m of v.murk) {
      this.use("murk", { uTex: this.tex.murk, uAt: [m.x, m.z, m.w, m.h], uDir: m.dir, uRowUV: m.uv, uCol: m.col, uShow: m.show, uFrom: m.from ?? 2 });
      this.draw(this.decal);
    }
    if (v.ghost) { gl.disable(gl.DEPTH_TEST); this.use("ghost", { uTex: this.tex.ghost, uAt: v.ghost.at, uDir: v.ghost.dir, uShow: v.ghost.show, uSmear: v.ghost.smear, uPush: v.ghost.push }); this.draw(this.decal); gl.enable(gl.DEPTH_TEST); }
    if (v.map < 0.6) for (const b of v.bridges) { this.use("bridge", { uFlat: 1, uFlip: 0 }); this.draw(this.bridge(b)); }
    if (v.foam.length > 2) this.drawFoam(v.foam);
    for (const l of v.lines2) this.drawLine(l);
    const blot = (b) => { this.use("blot", { uAt: b.at, uDir: b.dir ?? [1, 0], uY: b.y, uCol: b.col, uSoft: b.soft, uRound: b.round ? 1 : 0 }); this.draw(b.big ? this.decal : this.quad); };
    v.blots.forEach(blot);

    /* 静海里的倒影 */
    if (v.calm > 0.02 && v.map < 0.5) {
      gl.disable(gl.DEPTH_TEST);
      if (I) { this.use("isle", { uFlip: 1, uLight: [0, 0, 0, 0] }); this.draw(this.isle, I); }
      gl.enable(gl.DEPTH_TEST);
    }
    gl.depthMask(true);
    gl.disable(gl.BLEND);

    /* 立着的东西 */
    if (I) { this.use("isle", { uFlip: 0, uLight: v.light ?? [0, 0, 0, 0] }); this.draw(this.isle, I); }
    for (const b of v.bridges) { this.use("bridge", { uFlat: 0, uFlip: 0, uGold: b.gold ?? 0 }); this.draw(this.bridge(b)); }
    for (const f of v.forms) { this.use("form", { uAt: [f.x, f.z, f.r, f.born], uKind: [f.kind, f.phase, f.seed, f.turn], uFlip: 0 }); this.draw(this.form); }
    gl.enable(gl.BLEND);
    if (v.skiffs.length) {
      const n = Math.min(64, v.skiffs.length), A = new Float32Array(n * 4), B = new Float32Array(n * 4);
      v.skiffs.slice(0, n).forEach((s, i) => { A.set([s.x, s.z, s.y, s.h], i * 4); B.set([s.tilt, s.sink, s.size, s.lit], i * 4); });
      this.fill(this.skiff, "iA", A); this.fill(this.skiff, "iB", B);
      this.use("skiff"); this.draw(this.skiff, n);
    }
    for (const s of v.sheets) {
      if (s.shade) { gl.depthMask(false); blot(s.shade); gl.depthMask(true); }
      if (s.fn) this.shape(this.soft[s.soft], s.fn);
      this.use("sheet", { uM: s.m ?? IDENT, uTex: this.tex[s.tex], uWet: s.wet ?? [2, 2, 2], uBlue: s.blue ?? [0, 0, 0], uRow: s.rows ?? ZERO12, uLit: s.lit ?? 0, uThru: s.thru ?? 0, uAlpha: s.alpha ?? 1, uTorn: s.torn ?? 0, uCrop: s.crop ?? [0, 0, 1, 1] });
      this.draw(this.soft[s.soft].mesh);
    }
    for (const l of v.ropes) this.drawLine(l);
    v.dots?.forEach(blot);
    for (const a of v.arrows) { this.use("arrow", { uM: a.m, uTint: a.tint, uLit: a.lit, uRim: a.rim ?? 0.085 }); this.draw(this.arrow); }

    /* 光与水花 */
    gl.depthMask(false);
    if (v.bits.length) {
      const n = Math.min(420, v.bits.length), A = new Float32Array(n * 4), B = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) { const b = v.bits[i]; A.set([b.x, b.y, b.z, b.s], i * 4); B.set([b.a, b.o, b.w ?? 0, b.add ?? 0], i * 4); }
      this.fill(this.bits, "iA", A); this.fill(this.bits, "iB", B);
      this.use("bits", { uRight: L.r, uUp: L.u }); this.draw(this.bits, n);
    }
    for (const s of v.sparks) { this.use("spark", { uAt: s.at, uPx: s.px ?? 2, uCol: s.col }); this.draw(this.quad); }
    gl.depthMask(true);
  }
  drawLine(l) {
    this.use("line", { uWide: l.wide, uMinPx: (l.px ?? 1) * (l.dpr ?? 1), uYoff: l.y ?? 0.07, uOnSea: l.sea ? 1 : 0, uCol: l.col, uCut: l.cut ?? [-1e6, 1e6], uDry: l.dry ?? 0, uFlow: l.flow ?? 0 });
    this.draw(l.strip);
  }
  drawLane(l) {
    if (!l.mesh) {
      const n = l.pts.length, P = new Float32Array(n * 4), N = new Float32Array(n * 4), S = new Float32Array(n * 4);
      l.pts.forEach(([x, z, s], i) => {
        const a = l.pts[Math.max(0, i - 1)], b = l.pts[Math.min(n - 1, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / d, nz = (b[0] - a[0]) / d;
        P.set([x, z, x, z], i * 4); N.set([nx, nz, nx, nz], i * 4); S.set([-1, s, 1, s], i * 4);
      });
      l.mesh = this.mesh({ aP: [2, P], aN: [2, N], aS: [2, S] }, null, this.gl.TRIANGLE_STRIP);
    }
    this.use("lane", { uHalf: l.half, uShow: l.show, uGrow: l.grow, uEnd: [l.pts[0][2], l.pts.at(-1)[2]] });
    this.draw(l.mesh);
  }
  drawFoam(f) {
    const n = Math.min(360, f.length), P = new Float32Array(n * 4), N = new Float32Array(n * 4), S = new Float32Array(n * 8), o = f.length - n;
    for (let i = 0; i < n; i++) {
      const p = f[o + i], a = f[Math.max(0, o + i - 1)], b = f[Math.min(f.length - 1, o + i + 1)], d = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = -(b.z - a.z) / d, nz = (b.x - a.x) / d;
      P.set([p.x, p.z, p.x, p.z], i * 4); N.set([nx, nz, nx, nz], i * 4); S.set([-1, p.t, p.v, p.w, 1, p.t, p.v, p.w], i * 8);
    }
    this.fill(this.foam, "aP", P); this.fill(this.foam, "aN", N); this.fill(this.foam, "aS", S);
    this.foam.count = n * 2;
    this.use("wake"); this.draw(this.foam);
  }
  /** 动态的字，写过才重传。 */
  upload() {
    const { gl } = this;
    if (this.murk.dirty.length) {
      this.murk.dirty.length = 0;
      this.texture(this.murk.g.canvas, { old: this.tex.murk });
    }
    if (this.sail.dirty) { this.sail.dirty = false; this.texture(this.sail.g.canvas, { old: this.tex.sail }); }
    if (this.ghost.dirty) { this.ghost.dirty = false; this.texture(this.ghost.canvas, { old: this.tex.ghost }); }
    gl.activeTexture(gl.TEXTURE0);
  }
}
const ZERO12 = new Float32Array(12);
const ZS = new Float32Array(ZEROS);
export { PAGE };

export function invert(m) {
  const o = new Float32Array(16), a = m;
  const b00 = a[0] * a[5] - a[1] * a[4], b01 = a[0] * a[6] - a[2] * a[4], b02 = a[0] * a[7] - a[3] * a[4], b03 = a[1] * a[6] - a[2] * a[5], b04 = a[1] * a[7] - a[3] * a[5], b05 = a[2] * a[7] - a[3] * a[6];
  const b06 = a[8] * a[13] - a[9] * a[12], b07 = a[8] * a[14] - a[10] * a[12], b08 = a[8] * a[15] - a[11] * a[12], b09 = a[9] * a[14] - a[10] * a[13], b10 = a[9] * a[15] - a[11] * a[13], b11 = a[10] * a[15] - a[11] * a[14];
  const d = 1 / (b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06);
  o[0] = (a[5] * b11 - a[6] * b10 + a[7] * b09) * d; o[1] = (a[2] * b10 - a[1] * b11 - a[3] * b09) * d; o[2] = (a[13] * b05 - a[14] * b04 + a[15] * b03) * d; o[3] = (a[10] * b04 - a[9] * b05 - a[11] * b03) * d;
  o[4] = (a[6] * b08 - a[4] * b11 - a[7] * b07) * d; o[5] = (a[0] * b11 - a[2] * b08 + a[3] * b07) * d; o[6] = (a[14] * b02 - a[12] * b05 - a[15] * b01) * d; o[7] = (a[8] * b05 - a[10] * b02 + a[11] * b01) * d;
  o[8] = (a[4] * b10 - a[5] * b08 + a[7] * b06) * d; o[9] = (a[1] * b08 - a[0] * b10 - a[3] * b06) * d; o[10] = (a[12] * b04 - a[13] * b02 + a[15] * b00) * d; o[11] = (a[9] * b02 - a[8] * b04 - a[11] * b00) * d;
  o[12] = (a[5] * b07 - a[4] * b09 - a[6] * b06) * d; o[13] = (a[0] * b09 - a[1] * b07 + a[2] * b06) * d; o[14] = (a[13] * b01 - a[12] * b03 - a[14] * b00) * d; o[15] = (a[8] * b03 - a[9] * b01 + a[10] * b00) * d;
  return o;
}

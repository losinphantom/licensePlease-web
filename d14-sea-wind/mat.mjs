// 小型向量与矩阵工具。列主序，右手系，y 向上，-z 为远方。
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const ease = (t) => {
  const x = clamp(t);
  return x * x * x * (x * (x * 6 - 15) + 10);
};
/** 与帧率无关的指数趋近。rate 越大越快。 */
export const damp = (a, b, rate, dt) => mix(a, b, 1 - Math.exp(-rate * dt));

export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a) => Math.hypot(a[0], a[1], a[2]);
export const norm = (a) => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
export const damp3 = (a, b, rate, dt) => mix3(a, b, 1 - Math.exp(-rate * dt));

export function perspective(fovY, aspect, near, far) {
  const f = 1 / Math.tan(fovY / 2);
  const n = 1 / (near - far);
  return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * n, -1, 0, 0, 2 * far * near * n, 0]);
}

export function ortho(w, h, near, far) {
  const n = 1 / (near - far);
  return new Float32Array([2 / w, 0, 0, 0, 0, 2 / h, 0, 0, 0, 0, 2 * n, 0, 0, 0, (far + near) * n, 1]);
}

/** 返回视图矩阵，以及相机的右、上、前三个方向。 */
export function lookAt(eye, at, roll = 0) {
  const f = norm(sub(at, eye));
  let r = norm(cross(f, Math.abs(f[1]) > 0.9995 ? [0, 0, -1] : [0, 1, 0]));
  let u = cross(r, f);
  if (roll) {
    const c = Math.cos(roll);
    const s = Math.sin(roll);
    const r2 = add(mul(r, c), mul(u, s));
    u = sub(mul(u, c), mul(r, s));
    r = r2;
  }
  const m = new Float32Array([
    r[0], u[0], -f[0], 0,
    r[1], u[1], -f[1], 0,
    r[2], u[2], -f[2], 0,
    -dot(r, eye), -dot(u, eye), dot(f, eye), 1,
  ]);
  return { m, r, u, f };
}

export function mul4(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++)
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  return o;
}

/** 世界坐标投到 NDC，第三项是相机前方距离。 */
export function project(vp, p) {
  const w = vp[3] * p[0] + vp[7] * p[1] + vp[11] * p[2] + vp[15];
  return [
    (vp[0] * p[0] + vp[4] * p[1] + vp[8] * p[2] + vp[12]) / w,
    (vp[1] * p[0] + vp[5] * p[1] + vp[9] * p[2] + vp[13]) / w,
    w,
  ];
}

/** 可复现的伪随机。 */
export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

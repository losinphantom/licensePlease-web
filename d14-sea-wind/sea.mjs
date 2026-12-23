// 海面的形状。网页里 GPU 和 CPU 用同一套数：船坐在浪上，浪才托得住船。
import { clamp, smooth } from "./mat.mjs";

/* 每道浪：方向 x z、波数、浪高、快慢。风从左后方来。 */
export const WAVES = [
  [0.937, 0.35, 0.155, 0.82, 0.92],
  [0.785, 0.62, 0.3, 0.36, 1.32],
  [0.993, -0.12, 0.57, 0.17, 1.8],
  [0.6, 0.8, 1.12, 0.07, 2.5],
];
const f = (x) => (Number.isInteger(x) ? x + ".0" : String(x));

/* 浪脊不能是直的：先把坐标揉一下 */
const warp = (x, z) => 1.15 * Math.sin(0.047 * x + 0.021 * z + 0.4) + 0.95 * Math.sin(-0.019 * x + 0.053 * z + 1.9) + 0.4 * Math.sin(0.13 * x - 0.09 * z);

/* 数学海的地形：把各个零点的因子乘起来。每个零点是一口井，全在同一条线上。位置取自公开的零点表。 */
export const ZEROS = [
  14.134725, 21.02204, 25.010858, 30.424876, 32.935062, 37.586178, 40.918719, 43.327073, 48.005151, 49.773832, 52.970321, 56.446248, 59.347044,
  60.831779, 65.112544, 67.079811, 69.546402, 72.067158, 75.704691, 77.14484,
];
export const SPAN = { sigma: 34, t: 13, from: 10.2 };
const WIDE = 2.6; // 一口井影响多远

/**
 * 水面高度。s：{ t 时间, swell 浪高, math 数学海占比, mo 原点, md 方向, warp 扭曲 }
 */
export function height(s, x, z) {
  let h = 0;
  if (s.swell > 0.001) {
    const w = warp(x, z);
    for (const [dx, dz, k, a, v] of WAVES) h += a * (1.55 * Math.exp(1.15 * (Math.sin(k * (dx * x + dz * z) + w - v * s.t) - 1)) - 0.62);
    h *= s.swell;
  }
  if (s.math > 0.001) h += s.math * mathHeight(s, x, z);
  return h;
}
export function mathAt(s, x, z) {
  const rx = x - s.mo[0],
    rz = z - s.mo[1];
  const along = rx * s.md[0] + rz * s.md[1],
    side = -rx * s.md[1] + rz * s.md[0];
  const bent = side + s.warp * (15 * Math.sin(along * 0.031) + 7 * Math.sin(along * 0.083 + 1.0));
  return [0.5 + bent / SPAN.sigma, SPAN.from + along / SPAN.t];
}
export function mathHeight(s, x, z) {
  const [sg, t] = mathAt(s, x, z);
  let m = 1;
  for (const z of ZEROS) {
    const d = Math.hypot((sg - 0.5) * 2.6, t - z);
    m *= (d + 0.05) / (d + WIDE) + 0.12;
  }
  return 1.5 * clamp(Math.log(m) + 1 + 1.7 * smooth(14, 48, t), -2, 1) * smooth(3.4, 1.5, Math.abs(sg - 0.5));
}

export const GLSL_WAVES = /* glsl */ `
uniform float uTime, uSwell, uMath, uWarp;
uniform vec4 uMO;                    // 数学海原点 xz、方向 xz
float warpAt(vec2 p) { return 1.15 * sin(0.047 * p.x + 0.021 * p.y + 0.4) + 0.95 * sin(-0.019 * p.x + 0.053 * p.y + 1.9) + 0.4 * sin(0.13 * p.x - 0.09 * p.y); }
vec2 mathAt(vec2 p) {
  vec2 r = p - uMO.xy;
  float along = dot(r, uMO.zw), side = dot(r, vec2(-uMO.w, uMO.z));
  side += uWarp * (15.0 * sin(along * 0.031) + 7.0 * sin(along * 0.083 + 1.0));
  return vec2(0.5 + side / ${f(SPAN.sigma)}, ${f(SPAN.from)} + along / ${f(SPAN.t)});
}
const int NZ = ${ZEROS.length};
uniform float uZ[NZ];
float mathHeight(vec2 p) {
  vec2 s = mathAt(p);
  float w = smoothstep(3.4, 1.5, abs(s.x - 0.5));
  if (w <= 0.0) return 0.0;
  float m = 1.0, q = (s.x - 0.5) * 2.6;
  for (int i = 0; i < NZ; i++) { float d = length(vec2(q, s.y - uZ[i])); m *= (d + 0.05) / (d + ${f(WIDE)}) + 0.12; }
  return 1.5 * clamp(log(m) + 1.0 + 1.7 * smoothstep(14.0, 48.0, s.y), -2.0, 1.0) * w;
}
/* 高度与坡度。fade 压低远处细浪 */
float waves(vec2 p, float fade, out vec2 g) {
  float h = 0.0; g = vec2(0.0);
  float w = warpAt(p);
  vec2 dw = vec2(1.15 * 0.047 * cos(0.047 * p.x + 0.021 * p.y + 0.4) - 0.95 * 0.019 * cos(-0.019 * p.x + 0.053 * p.y + 1.9) + 0.052 * cos(0.13 * p.x - 0.09 * p.y),
                 1.15 * 0.021 * cos(0.047 * p.x + 0.021 * p.y + 0.4) + 0.95 * 0.053 * cos(-0.019 * p.x + 0.053 * p.y + 1.9) - 0.036 * cos(0.13 * p.x - 0.09 * p.y));
  float ph, e;
  ${WAVES.map(
    ([dx, dz, k, a, v], i) => `
  ph = ${f(k)} * dot(vec2(${f(dx)}, ${f(dz)}), p) + w - ${f(v)} * uTime;
  e = ${f(a)} * 1.55 * exp(1.15 * (sin(ph) - 1.0))${i > 1 ? " * fade" : ""};
  h += e - ${f(+(a * 0.62).toFixed(4))}${i > 1 ? " * fade" : ""};
  g += e * 1.15 * cos(ph) * (${f(k)} * vec2(${f(dx)}, ${f(dz)}) + dw);`,
  ).join("")}
  h *= uSwell; g *= uSwell;
  return h;
}
float seaHeight(vec2 p, float fade) {
  vec2 g; float h = waves(p, fade, g);
  if (uMath > 0.001) h += uMath * mathHeight(p);
  return h;
}
`;

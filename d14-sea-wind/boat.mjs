// 船：橙色指针是船板，尖端朝前；正在写的那页稿子是帆。
import { clamp, mix } from "./mat.mjs";

/** 局部坐标：-z 是船头。full 吃风几成，trim 帆转向哪边，down 帆垂下几成。 */
export function sailShape(full, trim, t, down = 0) {
  const c = Math.cos(trim),
    s = Math.sin(trim);
  return (u, v) => {
    const w = 1.62 * (1 - 0.10 * (1 - v)),
      h = 1.98,
      x = (u - 0.5) * w;
    const flap = (1 - full) * 0.07 * Math.sin(v * 7 + u * 3 - t * 5.5) * (1 - down) + 0.012 * Math.sin(v * 9 - t * 9) * full;
    const belly = Math.sin(clamp(u) * Math.PI) * Math.sin(Math.min(1, v * 1.15 + 0.06) * Math.PI * 0.86) * mix(0.05, 0.62, full);
    /* 停风：纸顺着横桁垂下来，下角往里收 */
    const fold = down * v * (0.10 * Math.sin(u * 9) + 0.16 * (u - 0.5));
    const z = 0.18 - belly - flap - fold,
      y = 0.52 + (1 - v) * h + 0.10 * Math.sin(u * Math.PI) * (1 - v) - down * 0.05 * v;
    const xx = x * (1 - down * 0.10 * v);
    return [xx * c + (z - 0.18) * s, y, 0.18 + (z - 0.18) * c - xx * s];
  };
}
const at = (m, [x, y, z]) => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
/** 桅杆、横桁和两根帆脚索。 */
export function rig(W, m, fn, dpr, mood) {
  const seg = (pts, wide) => {
    const strip = (W.rigs ??= []).find((s) => !s.used) ?? (W.rigs.push(W.strip(12)), W.rigs.at(-1));
    strip.used = true;
    let L = 0;
    const w = pts.map((p, i) => ((L += i ? 0.3 : 0), [...at(m, p), L]));
    W.lay(strip, w);
    const k = mix(1, 0.55, mood.night);
    return { strip, wide, px: 1.2, dpr, y: 0, col: [0.16 * k, 0.15 * k, 0.22 * k, 1] };
  };
  const a = fn(0, 0),
    b = fn(1, 0),
    c = fn(0, 1),
    d = fn(1, 1),
    top = fn(0.5, 0);
  return [seg([[0, 0.12, 0.2], [0, 1.3, 0.24], [top[0], top[1] + 0.22, top[2] + 0.05]], 0.055), seg([[a[0] * 1.06, a[1] + 0.015, a[2]], [top[0], top[1] + 0.02, top[2]], [b[0] * 1.06, b[1] + 0.015, b[2]]], 0.05), seg([c, [c[0] * 0.8 - 0.1, 0.3, 0.55], [-0.45, 0.17, 0.6]], 0.02), seg([d, [d[0] * 0.8 + 0.1, 0.3, 0.55], [0.45, 0.17, 0.6]], 0.02)];
}
export const freeRig = (W) => { for (const s of W.rigs ?? []) s.used = false; };

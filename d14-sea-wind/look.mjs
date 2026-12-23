// 天色与海色。白天的纸海、过午的墨海、入夜的深处、最后一段静水。
import { clamp, mix, mix3, norm, smooth } from "./mat.mjs";

const M = (sun, skyTop, skyLow, glow, seaA, seaB, shade, foam, ink, fog, night) => ({ sun: norm(sun), skyTop, skyLow, glow, seaA, seaB, shade, foam, ink, fog, night });
export const MOODS = {
  desk: M([0.35, 0.8, -0.45], [0.66, 0.78, 0.8], [0.96, 0.92, 0.83], [1.0, 0.86, 0.6], [0.6, 0.76, 0.77], [0.31, 0.5, 0.59], [0.15, 0.27, 0.4], [0.99, 0.965, 0.905], [0.1, 0.14, 0.27], 0.0016, 0),
  paper: M([0.69, 0.5, -0.52], [0.57, 0.74, 0.79], [0.965, 0.905, 0.8], [1.0, 0.84, 0.56], [0.55, 0.75, 0.77], [0.23, 0.45, 0.56], [0.1, 0.23, 0.37], [0.995, 0.97, 0.91], [0.08, 0.13, 0.27], 0.0017, 0),
  ink: M([0.88, 0.36, 0.3], [0.32, 0.45, 0.56], [0.87, 0.76, 0.62], [1.0, 0.72, 0.42], [0.33, 0.5, 0.58], [0.11, 0.24, 0.36], [0.045, 0.1, 0.2], [0.965, 0.925, 0.84], [0.04, 0.07, 0.17], 0.0021, 0.12),
  deep: M([0.95, 0.3, 0.1], [0.045, 0.065, 0.15], [0.17, 0.2, 0.34], [1.0, 0.66, 0.34], [0.14, 0.22, 0.38], [0.035, 0.055, 0.13], [0.015, 0.025, 0.07], [0.8, 0.87, 0.93], [0.02, 0.03, 0.08], 0.0016, 1),
  calm: M([1.0, 0.16, 0.0], [0.1, 0.15, 0.27], [0.55, 0.5, 0.5], [1.0, 0.76, 0.48], [0.22, 0.33, 0.46], [0.07, 0.12, 0.22], [0.03, 0.055, 0.12], [0.93, 0.91, 0.87], [0.03, 0.05, 0.12], 0.0011, 0.55),
};
export function blend(a, b, t) {
  const o = {};
  for (const k in a) o[k] = Array.isArray(a[k]) ? mix3(a[k], b[k], t) : mix(a[k], b[k], t);
  o.sun = norm(o.sun);
  return o;
}
/** 沿途的天色。d 是离岸多远。 */
const KEYS = [[0, "paper"], [420, "paper"], [860, "ink"], [1300, "ink"], [1560, "deep"], [2200, "deep"], [2420, "calm"], [9e9, "calm"]];
export function moodAt(d) {
  let i = 0;
  while (i < KEYS.length - 2 && d > KEYS[i + 1][0]) i++;
  const [a, ka] = KEYS[i],
    [b, kb] = KEYS[i + 1];
  return blend(MOODS[ka], MOODS[kb], smooth(0, 1, clamp((d - a) / (b - a))));
}
/** 沿途的海况。 */
export function seaAt(d) {
  const calm = smooth(2290, 2450, d);
  return {
    swell: mix(0.75, 1.05, smooth(60, 420, d)) * mix(1, 1.2, smooth(700, 1100, d)) * mix(1, 0.5, smooth(1350, 1560, d)) * mix(1, 0.1, calm),
    math: smooth(1340, 1540, d) * mix(1, 0.0, smooth(2330, 2480, d)),
    warp: mix(1, 0, smooth(2060, 2290, d)),
    curl: 0.0034 * smooth(1430, 1680, d) * mix(1, 0, smooth(2060, 2300, d)),
    writing: mix(0.95, 0.42, smooth(200, 700, d)) * mix(1, 0, smooth(1300, 1500, d)),
    calm,
  };
}

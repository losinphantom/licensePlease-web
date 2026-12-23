// 海图：把这一局走过的路摊平。从左岸到右岸，绕的圈还在，用得上的那条另外描出来。
import { clamp, mix, rng } from "./mat.mjs";
import { straighten } from "./voyage.mjs";

/**
 * 眼前这一段照原样，再往后按“离岸多远”摊开，两座岛总隔着整片海。
 * 返回世界坐标里的点：船在哪儿，图就从哪儿铺出去。
 */
export function chart(v) {
  const e = v.track.at(-1), g = [Math.sin(v.go), -Math.cos(v.go)], n = [-g[1], g[0]];
  const uE = v.track.at(-1)[3], sE = v.track.at(-1)[4], near = 380, u0 = 0, L = clamp(uE, 2350, 3100);
  const stretch = (L - near) / Math.max(200, uE - near - u0);
  const at = (u, s) => {
    const back = uE - u, b = back < near ? back : near + (back - near) * stretch;
    const side = clamp((s - sE) * 1, -900, 900);
    return [e[0] - g[0] * b + n[0] * side, e[1] - g[1] * b + n[1] * side];
  };
  const all = v.track.map((p) => at(p[3], p[4]));
  const path = straighten(all);
  // 桥：找它挨着航迹的哪一段，转个方向搬过去
  const bridges = v.bridges.map((b) => {
    const T = v.track, i = clamp(b.i ?? 0, 0, T.length - 1), c = Math.cos(v.go - b.go), s = Math.sin(v.go - b.go), o = at(T[i][3], T[i][4]);
    return { ok: b.ok || b.used, mine: b.mine, pts: b.pts.filter((_, k) => k % 3 === 0).map(([x, z]) => { const dx = x - T[i][0], dz = z - T[i][1]; return [o[0] + dx * c - dz * s, o[1] + dx * s + dz * c]; }) };
  });
  const isles = v.isles.filter((s) => s.mine).map((s) => {
    const T = v.track, i = clamp(s.i ?? 0, 0, T.length - 1), c = Math.cos(v.go - (s.go ?? v.go)), k = Math.sin(v.go - (s.go ?? v.go)), o = at(T[i][3], T[i][4]), dx = s.x - T[i][0], dz = s.z - T[i][1];
    return { ...s, x: o[0] + dx * c - dz * k, z: o[1] + dx * k + dz * c, r: s.r * 1.5 };
  });
  const start = all[0], G = v.goal;
  const far = Math.hypot(G.x - start[0], G.z - start[1]), ex = [(G.x - start[0]) / far, (G.z - start[1]) / far], ey = [-ex[1], ex[0]];
  const put = (o, a, b) => [o[0] + ex[0] * a + ey[0] * b, o[1] + ex[1] * a + ey[1] * b];
  // 两片大陆：剪纸叠出来的大块，各自早就连着自己那座岛
  const R = rng(1859), land = [];
  const mass = (o, dir) => {
    for (const [a, b, r] of [[640, -60, 250], [560, 300, 190], [600, -400, 210], [980, 420, 360], [1000, -480, 380], [1400, 0, 640], [385, 40, 74]]) {
      const [x, z] = put(o, a * dir, b * (dir > 0 ? 1 : -1));
      land.push({ x, z, r: r * (0.94 + 0.12 * R()), h: 26 + r * 0.05, seed: R(), kind: 2, side: dir });
    }
  };
  mass(start, -1);
  mass([G.x, G.z], 1);
  const left = { x: put(start, -78, 0)[0], z: put(start, -78, 0)[1], r: 86, h: 26, seed: 0.31, kind: 2, side: -1, isle: true };
  const mid = [(start[0] + G.x) / 2, (start[1] + G.z) / 2];
  const road = (pts) => { let S = 0; return pts.map((p, i) => ((S += i ? Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), [p[0], 0, p[1], S])); };
  const wob = (o, dir) => { const q = []; for (let i = 0; i <= 26; i++) { const a = mix(900, 0, i / 26); q.push(put(o, a * dir, 60 * Math.sin(a * 0.011) * Math.min(1, a / 200))); } return dir < 0 ? q : q.reverse(); };
  return {
    start, end: [G.x, G.z], far, ex, ey, mid, land, left, isles, bridges,
    west: road([...wob([left.x, left.z], -1), start]),
    all: road(all),
    path: road([...path, put([G.x, G.z], -G.r * 0.9, 0)]),
    east: road([put([G.x, G.z], -G.r * 0.9, 0), ...wob([G.x, G.z], 1)]),
  };
}

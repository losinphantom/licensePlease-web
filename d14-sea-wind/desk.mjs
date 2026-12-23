// 桌面上一起读稿。橙色跟着玩家，蓝色是教授。一个动作：顺着这一行过去，到头等他。
import { clamp, damp, mix, rng, smooth } from "./mat.mjs";
import { PAGE, READ, columns, rowY } from "./ink.mjs";

export const GAP = 5; // 两份稿子之间留着的空
export const ORIGIN = rowY(READ[2]); // 最后一行出纸的地方是原点，也是海岸
export const onA = (row, x) => [x - PAGE.w, rowY(row) - ORIGIN];

export class Desk {
  /** rows：要读的行。lead：谁带着走，"ke" 或 "prof" */
  constructor(rows = READ, lead = "ke") {
    this.rows = rows;
    this.lead = lead;
    this.i = 0;
    this.t = 0;
    this.wet = rows.map(() => (lead === "ke" ? PAGE.left - 0.05 : PAGE.left - 0.05));
    this.under = rows.map(() => 0);
    this.ends = rows.map((r) => (r === READ[2] && lead === "ke" ? PAGE.w - 0.02 : columns(r).at(-1) + 0.1));
    const [x, z] = onA(rows[0], PAGE.left);
    this.ke = { x: x + 2.4, z: z - 2.2, tap: 0 };
    this.prof = { x: x - 0.2, z: z + 0.12, tap: 0, mode: "wait", t: 0 };
    this.idle = 0;
    this.done = false;
    this.events = [];
    this.slipped = lead !== "ke";
    this.rand = rng(9);
    this.lost = null;
  }
  say(k, o = {}) { this.events.push({ k, ...o }); }
  /** point：橙色想去的地方，没有就是玩家没动。 */
  step(dt, point) {
    this.t += dt;
    const { ke, prof } = this, row = this.rows[this.i];
    const [ax, z] = onA(row, 0);
    this.idle = point ? 0 : this.idle + dt;
    ke.tap = Math.max(0, ke.tap - dt * 3.2);
    prof.tap = Math.max(0, prof.tap - dt * 3.2);
    let to = point;
    // 放着不动，小克自己往下读，慢一点
    if (!to && this.idle > 1.6 && !this.done) to = this.lead === "ke" ? [Math.min(ke.x + 1.5, ax + Math.min(this.wet[this.i] + 0.5, this.ends[this.i])), z + 0.1] : [ax + this.wet[this.i] - 0.3, z + 0.1];
    if (to) {
      ke.x = damp(ke.x, to[0], point ? 26 : 5, dt);
      ke.z = damp(ke.z, to[1], point ? 26 : 5, dt);
    }
    if (this.done) return;
    const end = this.ends[this.i], at = ke.x - ax, on = Math.abs(ke.z - z) < 1.0;
    const was = this.wet[this.i];
    if (this.lead === "ke") {
      if (on && at > was - 2.5) this.wet[this.i] = Math.max(was, Math.min(end, at, was + (point ? 15 : 4.2) * dt));
      this.follow(dt, ax, z, end);
    } else {
      // 他念，小克指
      this.wet[this.i] = Math.min(end, was + 3.3 * dt);
      this.walk(ax + this.wet[this.i] + 0.1, z + 0.06, 9, dt);
      this.under[this.i] = this.wet[this.i];
    }
    if (this.wet[this.i] - was > 0.001 && Math.floor(was * 1.6) !== Math.floor(this.wet[this.i] * 1.6)) this.say("ink", { v: 0.4, pan: at / 11 - 0.6 });
    const last = this.i === this.rows.length - 1;
    if (this.lead === "ke" && last && this.wet[this.i] >= end - 0.05) { this.done = true; return this.say("edge"); }
    const he = Math.abs(prof.x - (ax + Math.min(end, 10.3))) < 1.2 && Math.abs(prof.z - z) < 0.4, me = on && Math.abs(at - end) < 1.7 && this.wet[this.i] >= end - 0.06;
    if (he && me && prof.mode === "wait") {
      prof.tap = 1;
      this.say("low");
      this.beat = 0.24;
      prof.mode = "beat";
    }
    if (prof.mode === "beat" && (this.beat -= dt) <= 0) {
      ke.tap = 1;
      this.say("high");
      prof.mode = "wait";
      if (last) this.done = true;
      else { this.i++; prof.t = 0; }
    }
    // 他等得久了，在行尾轻轻敲两下
    if (he && !me && prof.mode === "wait") { prof.t += dt; if (prof.t > 3.4) { prof.t = 0; prof.tap = 1; this.say("nudge"); } }
  }
  walk(x, z, v, dt) {
    const p = this.prof, dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz), k = Math.min(1, (v * dt) / Math.max(d, 1e-5));
    p.x += dx * k;
    p.z += dz * k;
    return d < 0.05;
  }
  follow(dt, ax, z, end) {
    const p = this.prof, i = this.i, wet = this.wet[i], stop = Math.min(end, 9.3);
    if (p.mode === "beat") return;
    // 第二行读到一半，他看串了一行，又退回来
    if (!this.slipped && i === 1 && this.under[i] > 4.6) { this.slipped = true; p.mode = "slip"; p.t = 0; this.say("slip"); }
    if (p.mode === "slip") {
      p.t += dt;
      const below = onA(this.rows[i] + 1, 0)[1];
      if (p.t < 1.25) { this.walk(ax + 4.7 + p.t * 1.7, below + 0.06, 5.5, dt); this.lost = { row: this.rows[i] + 1, from: 4.7, to: Math.max(4.7, p.x - ax) }; }
      else if (p.t < 1.95) p.x += Math.sin(p.t * 26) * 0.012;
      else { if (this.walk(ax + this.under[i], z + 0.06, 8, dt)) p.mode = "wait"; this.lost = null; }
      return;
    }
    // 跟在后面。小克到头了，他也到，再让开半个字
    const lim = wet >= end - 0.06 ? stop + 0.42 : Math.max(PAGE.left - 0.2, wet - 1.35);
    this.walk(ax + lim, z + 0.06, 4.6 + 1.5 * smooth(2, 6, wet - (p.x - ax)), dt);
    if (Math.abs(p.z - z) < 0.3) this.under[i] = Math.max(this.under[i], Math.min(p.x - ax, stop));
  }
}
/** 指针的摆放：尖端落在 (x, z)。 */
export const TILT = -0.38;

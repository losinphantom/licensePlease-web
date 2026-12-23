// 这一场怎么走。只推进状态，不碰网页，node 里也能整场跑。
import { clamp, damp, ease, mix, smooth } from "./mat.mjs";
import { Voyage, D } from "./voyage.mjs";
import { Desk, GAP, onA } from "./desk.mjs";
import { PAGE, READ } from "./ink.mjs";
import { SEA } from "./words.mjs";
import { chart } from "./chart.mjs";

export const AT = { call: 150, user: 430, whale: 950, prof: 1760 };
export const LAUNCH = 4.4;
/** 拉远之后的拍子，秒。 */
export const MAP = { up: 9, gap: 9.4, old: 12.6, run: 14.6, meet: 19.2, dry: 20.4, title: 25.2, ready: 27.5 };
export const QUOTA_AT = (d) => (d >= D.far - D.stop - 2 ? 0.1 : Math.max(0.2, 68 * (1 - Math.pow(d / (D.far - D.stop), 1.05))));

export class Story {
  constructor(route = "focus") {
    this.route = route;
    this.phase = "chat";
    this.t = 0;
    this.v = new Voyage();
    this.desk = new Desk();
    this.cues = [];
    this.lines = [];
    this.line = null;
    this.user = { k: 0, t: 0, n: 0, push: 0, state: "off" };
    this.whale = { k: 0, t: 0, push: 0, state: "off" };
    this.prof = { k: 0, t: 0, state: "off", round: 0, hold: 0 };
    this.stop = { t: 0, text: "", card: "none", left: 99.9, green: false };
    this.muted = false;
    this.pick = 0;
    this.cards = 1;
    this.away = 0;
  }
  to(phase) { this.phase = phase; this.t = 0; this.cue("phase", { to: phase }); }
  cue(name, o = {}) { this.cues.push({ name, ...o }); }
  say(who, text, dur = 3) { this.lines.push({ who, text, dur }); }
  hushLines() { this.lines.length = 0; this.line = null; }

  open() { if (this.phase === "chat") this.to("read"); }

  /** input：{ point 桌面坐标|null, aim, on, sweep } */
  step(dt, input) {
    this.t += dt;
    if (this.line && (this.line.t += dt) > this.line.dur) this.line = null;
    if (!this.line && this.lines.length) { this.line = { ...this.lines.shift(), t: 0 }; this.cue("say", { who: this.line.who }); }
    this["_" + this.phase]?.(dt, input);
    for (const e of this.desk.events) this.deskCue(e);
    this.desk.events.length = 0;
    for (const e of this.v.events) this.seaCue(e);
    this.v.events.length = 0;
  }
  deskCue(e) {
    const pan = clamp((e.k === "high" ? this.desk.ke.x : this.desk.prof.x) / 11 + 0.4, -0.6, 0.6);
    if (e.k === "low") this.cue("low", { pan });
    else if (e.k === "high") this.cue("high", { pan });
    else if (e.k === "nudge") this.cue("low", { pan });
    else if (e.k === "slip") this.cue("slip", { pan });
    else if (e.k === "ink") this.cue("trail", { pan: e.pan, v: 0.5 });
  }
  seaCue(e) { this.cue("sea", e); }

  /* ------------------------------ 一起读 */
  _read(dt, { point }) {
    this.desk.step(dt, this.t > 1.5 ? point : null);
    if (this.desk.done) this.to("launch");
  }
  /* ------------------------------ 墨漫过来，下水 */
  _launch(dt, input) {
    const v = this.v;
    v.pace = smooth(0.7, 2.6, this.t);
    v.step(dt, { ...input, sweep: null, on: input.on && this.t > 2.4 });
    if (this.t > LAUNCH) { v.pace = 1; this.to("sail"); this.cue("sail"); }
  }
  /* ------------------------------ 海上 */
  _sail(dt, input) {
    const v = this.v;
    if (!this.called && v.d >= AT.call) {
      this.called = true;
      this.say("prof", SEA.wait, 1.9);
      if (this.route === "normal") return this.to("fold");
      for (const [w, t, s] of SEA.on) this.say(w, t, s);
      this.page = 1;
    }
    if (this.page) this.page = Math.max(0, this.page - dt / 10);
    v.step(dt, input);
    this.reflect(dt);
    this.knock(dt);
    this.voice(dt);
    if (v.goal && !this.lone && v.left <= D.stop + 26) { this.lone = true; v.lastOne(); }
    if (v.goal && v.left <= D.stop) { this.to("stop"); this.hushLines(); v.stroke = null; }
  }
  /* 用户的窗口映在水上。不理它，它自己会沉 */
  reflect(dt) {
    const u = this.user;
    if (u.state === "off" && this.v.d >= AT.user) { u.state = "on"; u.t = 0; this.cue("notify"); }
    if (u.state === "on") {
      u.t += dt;
      u.k = damp(u.k, 1, 2.2, dt);
      const n = Math.min(SEA.user.length, Math.max(0, Math.floor((u.t - 1) / 0.16)));
      if (n > u.n) { u.n = n; this.cue("key", { n }); }
      if (u.t > 11) u.state = "sink";
    }
    if (u.state === "sink") { u.k = damp(u.k, 0, 1.1, dt); if (u.k < 0.02) u.state = "gone"; }
    if (u.state === "swept") { u.push = Math.min(1.3, u.push + dt * 1.6); u.k = damp(u.k, 0, 1.6, dt); if (u.k < 0.02) u.state = "gone"; }
  }
  /* 大肥鱼敲窗 */
  knock(dt) {
    const w = this.whale;
    if (w.state === "off" && this.v.d >= AT.whale) { w.state = "on"; w.t = 0; this.cue("glass"); }
    if (w.state === "on") {
      w.t += dt;
      w.k = damp(w.k, 1, 3, dt);
      if (w.t > 4.2 && !w.twice) { w.twice = true; this.cue("glass"); }
      if (w.t > 12) { w.state = "leave"; }
    }
    if (w.state === "leave" || w.state === "swept") { w.k = damp(w.k, 0, w.state === "leave" ? 1.2 : 4, dt); if (w.k < 0.02) { w.state = "gone"; } }
  }
  /* 教授喊人。不处理，海和稿纸就一直叠着 */
  voice(dt) {
    const p = this.prof, v = this.v;
    if (p.state === "off" && v.d >= AT.prof) { p.state = "on"; p.round = 1; p.t = 0; v.cap = v.d + 12; this.cue("call", { n: 1 }); this.say("prof", SEA.call, 4.6); }
    if (p.state === "off" || p.state === "gone") return;
    p.t += dt;
    if (p.state === "on") p.k = damp(p.k, 1, 0.85, dt);
    if (p.state === "swept") {
      p.k = damp(p.k, 0, 2.6, dt);
      if (p.t > (p.round === 1 ? 5.5 : 2.4)) {
        // 拂开，过一会儿又响起来
        p.round++;
        p.state = "on";
        p.t = 0;
        this.cue("call", { n: p.round });
        this.say("prof", SEA.again, 2.6);
      }
    }
    if (p.state === "muting") { p.k = damp(p.k, 0, 1.5, dt); if (p.t > 2.2) { p.state = "gone"; v.cap = Infinity; } }
  }
  /** 从打扰的东西身上起手划开。 */
  sweepOff(what) {
    if (what === "user" && this.user.state === "on") { this.user.state = "swept"; this.cue("breeze"); }
    if (what === "whale" && this.whale.state === "on") { this.whale.state = "swept"; this.cue("reply", { n: 2 }); this.cue("breeze"); }
    if (what === "prof" && this.prof.state === "on" && this.prof.t > 0.4) { this.prof.state = "swept"; this.prof.t = 0; this.hushLines(); this.cue("breeze"); }
  }
  /** 按住他的声音，松手前都不算数。 */
  hold(dt, down) {
    const p = this.prof;
    if (p.round < 2 || p.state === "muting" || p.state === "gone" || p.state === "off") { p.hold = 0; return; }
    p.hold = down ? Math.min(1, p.hold + dt / 0.9) : Math.max(0, p.hold - dt * 3);
    if (p.hold >= 1) { this.muted = true; p.state = "muting"; p.t = 0; this.hushLines(); this.cue("mute"); }
  }

  /* ------------------------------ 额度见底 */
  _stop(dt, input) {
    const v = this.v, s = this.stop;
    v.pace = Math.max(0, 1 - this.t / 1.9);
    if (v.pace > 0.001) v.step(dt, { aim: null, on: false, sweep: null });
    this.down = smooth(0.6, 2.6, this.t);
    if (!s.open && this.t > 3) { s.open = true; s.t = 0; this.cue("notify"); this.say("think", SEA.lost, 3.6); }
    if (!s.open) return;
    s.t += dt;
    if (s.card === "used") {
      s.used += dt;
      s.left = Math.max(0, 99.9 * (1 - ease(s.used / 1.1)));
      if (s.used > 1.9) { this.to("last"); this.cue("wind"); }
      return;
    }
    // 打了半句，又删回去
    const T = s.t - 3.4, full = SEA.draft, typed = clamp(Math.floor(T / 0.15), 0, full.length), cut = 0.15 * full.length + 2.6;
    s.green = T > cut - 1.1;
    const text = T < cut ? full.slice(0, typed) : full.slice(0, Math.max(SEA.keep, full.length - Math.floor((T - cut) / 0.085)));
    if (text !== s.text) { s.text = text; this.cue("key", { n: text.length }); }
    if (s.green && !s.rang) { s.rang = true; this.cue("tick"); const k = v.skiffs.find((q) => q.final); if (k) { k.lit = 1; k.phase = "back"; k.age = 0; } }
  }
  /** 点那张卡，再在回执上确认。两下都得是新的一下。 */
  card(what) {
    const s = this.stop;
    if (this.phase !== "stop" || !s.open || s.t < 0.7) return;
    if (what === "pick" && s.card === "none") { s.card = "ask"; s.asked = s.t; this.cue("paper", { n: 1 }); }
    else if (what === "no" && s.card === "ask") s.card = "none";
    else if (what === "yes" && s.card === "ask" && s.t - s.asked > 0.35) { s.card = "used"; s.used = 0; this.cards = 0; this.cue("stamp"); }
  }
  /* ------------------------------ 风起，最后一段水 */
  _last(dt) {
    const v = this.v;
    this.down = damp(this.down, 0, 1.3, dt);
    v.pace = smooth(0.2, 1.6, this.t);
    v.landing = true;
    v.busy = false;
    v.step(dt, { aim: null, on: false, sweep: null });
    if (v.left < 1.2 || this.t > 24) { this.to("land"); this.chart = chart(v); }
  }
  _land(dt) {
    const v = this.v;
    v.slow = Math.max(0, 1 - this.t);
    v.step(dt, { aim: null, on: false, sweep: null });
    if (this.t > 2.6) { this.to("rise"); this.cue("rise"); }
  }
  /* ------------------------------ 拉远，接通 */
  _rise(dt) {
    const v = this.v, t = this.t;
    v.slow = 0;
    v.step(dt, { aim: null, on: false, sweep: null });
    const hit = (k, at, o) => { if (t >= at && !this["_" + k]) { this["_" + k] = 1; this.cue(k, o); } };
    hit("pulse", MAP.gap);
    hit("relit", MAP.old);
    hit("run", MAP.run);
    hit("resolved", MAP.meet);
    hit("title", MAP.title);
  }
  leaveMap() { if (this.phase === "rise" && this.t > MAP.ready) { this.to("back"); this.cue("fold"); } }

  /* ------------------------------ 回到桌上 */
  _back(dt) {
    if (this.t > 5.2) {
      this.to("check");
      this.lamp = -1;
      const [x, z] = onA(READ[2], 9.4);
      Object.assign(this.desk.prof, { x, z: z + 0.06, tap: 0, mode: "wait" });
      Object.assign(this.desk.ke, { x: GAP + 1.6, z: 0.2, tap: 0 });
      this.say("think", SEA.row, 2.6);
      this.say("ke", SEA.ask, 2);
    }
  }
  /** 蓝光标从头看到尾，再到回执，让开半个字。 */
  _check(dt, { point }) {
    const { ke, prof } = this.desk, t = this.t - 5.2, d = this.desk;
    ke.tap = Math.max(0, ke.tap - dt * 3.2);
    prof.tap = Math.max(0, prof.tap - dt * 3.2);
    if (point) { ke.x = damp(ke.x, point[0], 26, dt); ke.z = damp(ke.z, point[1], 26, dt); }
    if (t < 0) return;
    const n = Math.floor(t / 0.62);
    if (t < LAMPS.length * 0.62) {
      d.walk(LAMPS[n], 0.10, 7, dt);
      if (n !== this.lamp) { this.lamp = n; prof.tap = 0.6; this.cue("lamp", { n }); }
    } else if (t < LAMPS.length * 0.62 + 1.1) return;
    else if (this.slip === undefined) { if (d.walk(SLIP.x - 0.2, SLIP.z + 0.1, 5, dt)) this.slip = 0; }
    else if (this.slip < 1) {
      // 回执被他拖到一边
      this.slip = Math.min(1, this.slip + dt / 1.5);
      const k = ease(this.slip);
      prof.x = SLIP.x - 0.2 + k * SLIP.move;
      prof.z = SLIP.z + 0.1;
      if (this.slip >= 1) this.cue("paper", { n: 2 });
    } else {
      const out = d.walk(SPOT[0] + 1.0, SPOT[1], 3.4, dt);
      this.wait = (this.wait ?? 0) + dt;
      if (out && Math.hypot(ke.x - SPOT[0], ke.z - SPOT[1]) < 0.75 && this.met === undefined) { this.met = 0; prof.tap = 1; this.cue("low", { pan: 0.05 }); }
      if (out && this.met === undefined && this.wait > 5) { this.wait = 0; prof.tap = 1; this.cue("low", { pan: 0.05 }); }
      if (this.met !== undefined) {
        this.met += dt;
        if (this.met > 0.42 && !this.rung) { this.rung = true; ke.tap = 1; this.cue("high", { pan: -0.05 }); }
        if (this.met > 3.4) { this.to("end"); this.cue("end"); }
      }
    }
  }

  /* ------------------------------ 普通路线：海收回纸上 */
  _fold(dt) {
    const v = this.v;
    v.slow = Math.max(0.12, 1 - this.t * 0.5);
    v.busy = false;
    v.step(dt, { aim: null, on: false, sweep: null });
    if (!this.folded && this.t > 1.7) { this.folded = true; this.cue("fold"); }
    if (this.t > 5.6) {
      this.desk = new Desk([5, 6], "prof");
      Object.assign(this.desk.ke, { x: 1.4, z: 0.4 });
      for (const l of SEA.back) this.say(...l);
      this.to("home");
    }
  }
  _home(dt, { point }) {
    const talk = SEA.back.reduce((a, l) => a + l[2], 0), d = this.desk;
    if (this.t < talk) {
      const { ke } = d;
      if (point) { ke.x = damp(ke.x, point[0], 26, dt); ke.z = damp(ke.z, point[1], 26, dt); }
      const [x, z] = onA(5, PAGE.left - 0.1);
      d.walk(x, z + 0.06, 2.4, dt);
      return;
    }
    d.step(dt, point);
    if (d.done && (this.after = (this.after ?? 0) + dt) > 2.4) { this.to("end"); this.cue("end"); }
  }
}
export const LAMPS = [0.4, 1.0, 1.6, 2.2, 2.8, 3.4, 4.0, 4.6];
export const SLIP = { x: 6.4, z: 2.4, move: 3.4, w: 4.4, h: 2.5 }; // 拖开以后，“剩余 0 张”在 (8.0..10.2, 3.1)
export const SPOT = [8.75, 3.28];

// 浏览器这头的声音：开上下文、取两段纸响、把每帧的提示送过去。
import { Score } from "./score.mjs";
import { clamp } from "./mat.mjs";

const PAPERS = { paper_01: "sfx/paper_01", paper_02: "sfx/paper_02", key: "sfx/key_tactile", notify: "sfx/ui_notify", stamp: "sfx/stamp_normal", office: "amb/amb_server_hum" };

export class Sound {
  constructor() {
    this.on = true;
    this.away = false;
    this.ctx = null;
    this.send = null;
    this.waiting = [];
  }

  /** 必须在手势里调用，浏览器才肯出声。 */
  start() {
    if (this.ctx) return this.wake();
    const Ctx = window.AudioContext ?? window.webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx({ latencyHint: "interactive" });
    this.wake();
    this.open();
  }

  async open() {
    const { ctx } = this;
    let post;
    try {
      await ctx.audioWorklet.addModule(new URL("./score-worklet.mjs", import.meta.url));
      const node = new AudioWorkletNode(ctx, "d14-sea-score", { numberOfInputs: 0, outputChannelCount: [2] });
      node.connect(ctx.destination);
      post = (m, move) => node.port.postMessage(m, move ?? []);
    } catch {
      // 非安全来源或被沙箱拦下时没有 AudioWorklet，退回主线程上算
      const score = new Score(ctx.sampleRate);
      const node = ctx.createScriptProcessor(2048, 0, 2);
      node.onaudioprocess = ({ outputBuffer: o }) => {
        const L = o.getChannelData(0), R = o.getChannelData(1);
        for (let i = 0; i < L.length; i += 128) score.render(L.subarray(i, i + 128), R.subarray(i, i + 128), 128);
      };
      node.connect(ctx.destination);
      this.keep = node;
      post = (m) => {
        if (m.cues) for (const c of m.cues) score.cue(c);
        if (m.state) score.state(m.state);
        if (m.buf) score.buf[m.buf] = { data: m.data, sr: m.sr };
        if (m.reset) score.reset();
      };
    }
    this.send = post;
    post({ state: { on: this.on ? 1 : 0 } });
    for (const name in PAPERS) this.fetchPaper(name);
  }

  async fetchPaper(name) {
    try {
      const r = await fetch(new URL(`../audio/${PAPERS[name]}.ogg`, import.meta.url));
      const b = await this.ctx.decodeAudioData(await r.arrayBuffer());
      const data = b.getChannelData(0).slice();
      this.send({ buf: name, data, sr: b.sampleRate }, [data.buffer]);
    } catch (e) {
      // 个别 Safari 解不了 ogg：少两声纸响，浪和敲纸照常
      console.warn("纸响没有载入", name, e);
    }
  }

  /** 日常对话里的小声响。 */
  desk(k) { this.frame([{ name: { tick: "tick", paper: "paper" }[k] ?? "msg", n: 1 }], { office: 0.5 }); }
  /** 剧情里的事翻成声音。 */
  play(cues, st) {
    const out = [], v = st.v, ph = st.phase, sail = ph === "sail" || ph === "launch", d = v.d;
    for (const c of cues) {
      if (c.name === "phase") { const k = { launch: "swell", stop: "freeze", land: "ashore" }[c.to]; if (k) out.push({ name: k }); }
      else if (c.name === "wind") out.push({ name: "fill" });
      else if (c.name !== "sail" && c.name !== "say") out.push(c);
    }
    const page = st.prof.state === "gone" ? 0 : st.prof.k, calm = clamp((d - 2280) / 160), whale = st.whale.k;
    const sea = { launch: clamp(st.t / 3), sail: 1, stop: clamp(1 - st.t / 1.6), last: clamp(st.t / 3), land: 0.7, rise: clamp(1 - st.t / 7) * 0.6, fold: clamp(1 - st.t / 4) }[ph] ?? 0;
    this.frame(out, {
      sea: sea * (1 - 0.6 * page) * (1 - 0.35 * calm),
      open: sail || ph === "last" ? clamp(0.25 + d / 700) : ph === "rise" ? 0.9 : ph === "land" ? 0.7 : 0,
      speed: v.boat.v / 26,
      gust: v.boat.gust ?? 0,
      drive: (ph === "sail" ? clamp((d - 20) / 160) * (0.62 + 0.38 * v.grip) * (1 - 0.7 * page) * (1 - 0.45 * whale) * (1 - 0.86 * calm) : ph === "last" ? 0.55 * clamp(st.t / 3) * clamp((v.left ?? 0) / 60) : 0),
      deep: clamp((d - 1300) / 300),
      talk: st.line && st.line.who !== "think" ? 1 : 0,
      office: { read: 0.5, launch: 0.5 * clamp(1 - st.t / 2), sail: Math.max(0.8 * whale, 0.7 * page), stop: st.stop.open ? 0.1 : 0, back: 0.4 * clamp((st.t - 3) / 2), check: 0.4, fold: 0.5 * clamp((st.t - 3) / 2), home: 0.5, end: 0.32 }[ph] ?? 0,
    });
  }
  frame(cues, state) {
    if (this.send && !this.away) this.send({ cues: cues.length ? cues : undefined, state });
  }
  reset() {
    this.send?.({ reset: true });
    this.send?.({ state: { on: this.on ? 1 : 0 } });
  }
  toggle() {
    this.on = !this.on;
    this.send?.({ state: { on: this.on ? 1 : 0 } });
    return this.on;
  }
  sleep() {
    this.away = true;
    this.ctx?.suspend();
  }
  wake() {
    this.away = false;
    this.ctx?.resume();
  }
}

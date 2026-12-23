// 这一段的全部声音，逐采样算出来：敲纸、纸响、浪、和声。不碰浏览器，网页和离线渲染用同一份。
const TAU = Math.PI * 2;
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** 状态变量滤波器。 */
class Svf {
  constructor() {
    this.a = 0;
    this.b = 0;
  }
  set(f, q, sr) {
    const g = Math.tan((Math.PI * Math.min(f, sr * 0.45)) / sr);
    this.k = 1 / q;
    this.a1 = 1 / (1 + g * (g + this.k));
    this.a2 = g * this.a1;
    this.a3 = g * this.a2;
  }
  run(x) {
    const v3 = x - this.b;
    const v1 = this.a1 * this.a + this.a2 * v3;
    const v2 = this.b + this.a2 * this.a + this.a3 * v3;
    this.a = 2 * v1 - this.a;
    this.b = 2 * v2 - this.b;
    this.bp = v1;
    this.lp = v2;
    return x - this.k * v1 - v2;
  }
}

class Noise {
  constructor(seed) {
    this.s = seed | 0 || 1;
    this.p0 = this.p1 = this.p2 = 0;
  }
  white() {
    this.s ^= this.s << 13;
    this.s ^= this.s >>> 17;
    this.s ^= this.s << 5;
    return this.s / 2147483648;
  }
  pink() {
    const w = this.white();
    this.p0 = 0.99765 * this.p0 + w * 0.099046;
    this.p1 = 0.963 * this.p1 + w * 0.2965164;
    this.p2 = 0.57 * this.p2 + w * 1.0526913;
    return (this.p0 + this.p1 + this.p2 + w * 0.1848) * 0.22;
  }
}

/** 一阵浪：慢慢涨、碎开、退下去。 */
const breaker = (x) => {
  const u = x - Math.floor(x);
  return u < 0.42 ? Math.pow(u / 0.42, 2.6) : Math.pow(1 - (u - 0.42) / 0.58, 1.7);
};

/*
 * 和声只在四个和弦之间走，每个都缺着落脚的那个音；低音要到画面最宽时才进来。
 * 数是 MIDI 音高，首位是低音。
 */
const CHORDS = [
  [38, 57, 64, 66, 71],
  [34, 53, 62, 64, 69],
  [43, 55, 62, 66, 71],
  [45, 52, 62, 64, 67],
];
// 一接一小句。最末一笔不写 D，留给正片。
const INK = [
  [
    [0, 76],
    [0.84, 78],
  ],
  [
    [0, 69],
    [0.65, 76],
    [1, 78],
    [2.3, 73],
  ],
  [
    [0, 74],
    [0.46, 77],
    [1.68, 76],
    [2.2, 69],
  ],
  [
    [0, 71],
    [1.2, 69],
    [1.92, 66],
  ],
  [
    [0, 64],
    [0.58, 71],
    [1.06, 73],
    [2.2, 76],
  ],
];

// 起桥、过桥、过灯都从这几排音里取。没有 D：那个音只留给两岸接通的时候。
const LADDER = [
  [57, 64, 66, 69, 71, 76, 78, 81, 83, 88],
  [53, 60, 64, 65, 69, 72, 76, 77, 81, 84],
  [55, 59, 64, 66, 71, 76, 78, 79, 83, 88],
  [52, 57, 61, 64, 67, 69, 73, 76, 79, 81],
];
const RUN = [0, 3, 1, 4, 2, 5, 3, 6, 4, 2, 5, 1, 3, 6, 2, 4];

export class Score {
  constructor(sr) {
    this.sr = sr;
    this.buf = {};
    this.noise = [new Noise(911), new Noise(4177), new Noise(77003)];
    this.surf = [0, 1].map(() => ({ low: new Svf(), high: new Svf() }));
    this.rub = [new Svf(), new Svf()];
    this.tear = [new Svf(), new Svf()];
    this.room = new Svf();
    this.combs = [0, 1].map((c) =>
      [1557, 1617, 1491, 1422].map((n) => ({ d: new Float32Array(Math.round((((n + c * 23) * sr) / 44100) * 1.6)), i: 0, z: 0 })),
    );
    this.alls = [0, 1].map((c) => [225, 556].map((n) => ({ d: new Float32Array(Math.round(((n + c * 23) * sr) / 44100)), i: 0 })));
    this.pads = [0, 1, 2, 3, 4].map((i) => ({ i, m: 0, f: hz(CHORDS[0][i]), a: 0, to: 0, p: i * 1.7, q: i * 0.9, rate: 0.5 }));
    this.reset();
  }

  reset() {
    this.t = 0;
    for (const filter of [...this.rub, ...this.tear, this.room, ...this.surf.flatMap((s) => [s.low, s.high])]) {
      filter.a = filter.b = 0;
    }
    this.voices = [];
    this.want = { sea: 0, open: 0, trail: 0, pan: 0, strain: 0, speed: 0, talk: 0, on: 1, drive: 0, deep: 0, office: 0, gust: 0 };
    this.step = 0;
    this.beat = 0;
    this.bar = 0;
    this.flow = false;
    this.root = 0;
    this.loop = 0;
    this.now = { ...this.want };
    this.gate = 1; // 底噪总闸，揭海前收掉
    this.gateTo = 1;
    this.duck = 1;
    this.duckTo = 1;
    this.sweep = null;
    this.harmony = null;
    this.bass = 0;
    this.master = 0;
    for (const banks of [this.combs, this.alls])
      for (const bank of banks)
        for (const k of bank) {
          k.i = k.z = 0;
          k.d.fill(0);
        }
    this.pads.forEach((p, i) => Object.assign(p, { a: 0, to: 0, f: hz(CHORDS[0][i]), next: 0, p: i * 1.7, q: i * 0.9 }));
  }

  /** 每帧送来的连续量。 */
  state(s) {
    Object.assign(this.want, s);
  }

  chord(i, level, rate = 0.45) {
    this.harmony = { since: this.t };
    CHORDS[i].forEach((m, k) => {
      const p = this.pads[k];
      p.next = hz(m);
      p.to = level * (k ? 1 - 0.1 * k : this.bass ? 1.15 : 0);
      p.rate = rate;
    });
  }
  quiet(rate = 1.2) {
    this.harmony = null;
    this.pads.forEach((p) => {
      p.to = 0;
      p.rate = rate;
    });
  }
  bell(m, gain, pan = 0, { decay = 1.4, parts = [1, 2.76, 5.4], hard = 0.3, at = 0, wet = 0.5 } = {}) {
    this.voices.push({ kind: "bell", f: hz(m), gain, pan, decay, parts, hard, wet, t: -at });
  }
  /** 指尖敲纸。低的厚，高的脆。 */
  knock(low, pan, gain = 1) {
    this.paper(low ? "paper_01" : "paper_02", { rate: low ? 0.79 : 1.24, gain: 0.32, pan, at: 0.015 });
    this.bell(low ? 57 : 76, low ? 0.072 : 0.047, pan, { decay: 0.48, parts: [1, 2, 3.02], hard: 0.18, wet: 0.2 });
    this.voices.push({ kind: "knock", low, pan, gain, t: 0, z: 0, n: new Noise(low ? 5101 : 9203) });
  }
  paper(name, { rate = 1, gain = 0.6, pan = 0, at = 0, wide = 0, wet = 0.1 }) {
    const b = this.buf[name];
    if (b) this.voices.push({ kind: "paper", b, pos: 0, rate: (rate * b.sr) / this.sr, gain, pan, wide, wet, t: -at });
  }

  note(i, gain, pan = 0, o = {}) {
    const L = LADDER[this.root], n = L.length;
    this.bell(L[((i % n) + n) % n] + 12 * Math.floor(i / n), gain, pan, { decay: 1.1, hard: 0.16, parts: [1, 2.003, 4.01], wet: 0.75, ...o });
  }
  wash(gain, pan, f, len, wet = 0.4) {
    this.voices.push({ kind: "wash", gain, pan, f, len, wet, t: 0, z: 0, y: 0, n: new Noise(Math.round(f * 7 + this.t * 1000) | 1) });
  }
  /** 海上每件事各有一声。 */
  sea(e) {
    const side = (this.side = -(this.side ?? 0.4));
    switch (e.k) {
      case "ink":
        this.want.trail = Math.max(this.want.trail, 0.25 + 0.7 * e.v);
        break;
      case "bridge":
        this.paper("paper_02", { gain: 0.34, rate: 0.55, wide: 0.7, wet: 0.5, pan: side * 0.6 });
        this.wash(0.10, side, 700, 1.1);
        break;
      case "rise":
        if (e.n < 14) this.note(e.n, 0.052 * Math.exp(-e.n * 0.06), side * 0.8 * (1 - e.n / 9), { decay: 1.5 });
        break;
      case "under":
        for (let i = 0; i < 4; i++) this.note(2 + i * 2 + (e.n % 2), 0.05, -0.6 + i * 0.4, { at: i * 0.055, decay: 1.8 });
        this.wash(0.16, 0, 420, 0.9);
        break;
      case "gust":
        this.paper("paper_02", { gain: 0.3, rate: 0.36, wide: 0.9, wet: 0.5 });
        this.wash(0.16, 0, 950, 2.6, 0.5);
        break;
      case "hop":
        this.wash(0.16 + 0.2 * Math.min(1, e.v), 0, 260, 0.55, 0.3);
        this.wash(0.09, side, 2600, 0.9, 0.5);
        break;
      case "brush":
        this.paper("paper_01", { gain: 0.3, rate: 0.7, pan: side * 0.6 });
        break;
      case "isle":
        for (const [i, at] of [[0, 0], [2, 0.12], [4, 0.26], [7, 0.44]]) this.note(i, 0.07, (i - 3) * 0.14, { at, decay: 2.6 });
        this.wash(0.2, 0, 210, 1.4, 0.5);
        break;
      case "send":
        this.paper("paper_01", { gain: 0.07, rate: 2.1, pan: Math.max(-0.8, Math.min(0.8, e.pan ?? 0)) });
        break;
      case "found":
        this.note(7, 0.034, side * 0.7, { decay: 1.7 });
        this.note(9, 0.026, side * 0.7, { at: 0.11, decay: 1.7 });
        break;
      case "sunk":
        this.bell(51, 0.035, side * 0.7, { decay: 0.7, hard: 0, wet: 0.8 });
        this.bell(50.4, 0.03, side * 0.7, { decay: 0.8, hard: 0, at: 0.14, wet: 0.8 });
        break;
      // 带回来一条，帆上落一枚 ∎
      case "home":
        this.voices.push({ kind: "knock", low: false, pan: 0.05, gain: 0.55, t: 0, z: 0, n: new Noise(9203) });
        this.note(5 + (e.n % 4), 0.05, 0, { decay: 1.3 });
        break;
      case "zero":
        this.note(3 + (e.n % 7), e.near ? 0.085 : 0.04, 0, { decay: 3.2, hard: 0.05, wet: 1 });
        this.bell(LADDER[this.root][0] - 12, e.near ? 0.06 : 0.02, 0, { decay: 2.6, hard: 0.05, wet: 0.8 });
        break;
      default:
    }
  }

  cue(c) {
    const pan = c.pan ?? 0;
    switch (c.name) {
      case "low":
        this.knock(true, pan);
        break;
      case "high":
        this.knock(false, pan, 1.4);
        break;
      case "paper":
        this.paper(c.n % 2 ? "paper_01" : "paper_02", { gain: 0.55, rate: 0.94 + 0.05 * c.n });
        break;
      case "trail":
        this.want.trail = c.v;
        this.want.pan = pan;
        break;
      // 第三轮：这一声高音由墨里的水来答
      case "ink":
        this.bell(76, 0.15, 0.1, { decay: 2.6, hard: 0.05, wet: 0.9 });
        this.bell(88, 0.03, 0.2, { decay: 1.8, hard: 0, wet: 1, at: 0.05 });
        break;
      case "over":
        this.paper("paper_02", { gain: 0.7, rate: 0.62, wide: 0.5, wet: 0.3 });
        break;
      case "slip":
        this.bell(75, 0.05, pan, { decay: 0.5, hard: 0, wet: 0.4 });
        this.bell(76.4, 0.05, -pan, { decay: 0.42, hard: 0, wet: 0.4 });
        this.paper("paper_01", { gain: 0.22, rate: 1.7, pan });
        break;
      case "join":
        this.join(c.n, pan);
        break;
      case "drift":
        this.paper("paper_01", { gain: 0.4, rate: 0.5, wide: 0.6, wet: 0.5 });
        break;
      case "strain":
        this.want.strain = c.v;
        break;
      case "hush":
        this.gateTo = 0;
        this.voices = [];
        this.quiet(18);
        this.want.trail = this.want.strain = 0;
        break;
      // 同一阵纸响，从手边的翻页慢慢摊开，成了左右两侧的浪
      case "swell":
        this.gateTo = 1;
        this.sweep = { t: 0, dur: 8.2 };
        this.paper("paper_02", { gain: 0.95, rate: 0.72, wet: 0.2 });
        this.paper("paper_01", { gain: 0.7, rate: 0.42, wide: 0.7, wet: 0.4, at: 0.5 });
        this.paper("paper_02", { gain: 0.6, rate: 0.27, wide: 1, wet: 0.6, at: 1.7 });
        break;
      case "wide":
        this.bell(81, 0.055, -0.4, { decay: 2.8, hard: 0 });
        break;
      case "lowtone":
        this.bass = 1;
        this.chord(0, 1, 0.34);
        this.phrase(
          [
            [0.27, 57],
            [1.6, 64],
            [2.25, 66],
            [5, 61],
          ],
          -0.52,
        );
        break;
      case "still":
        this.voices = this.voices.filter((v) => v.t >= 0);
        this.bass = 0;
        this.duckTo = 0.26;
        this.pads.forEach((p, k) => {
          p.to = 0;
          p.rate = 1.1;
        });
        this.harmony = null;
        break;
      case "fold":
        this.quiet(0.7);
        this.sweep = null;
        this.paper("paper_02", { gain: 0.8, rate: 0.34, wide: 1, wet: 0.5 });
        this.paper("paper_01", { gain: 0.8, rate: 0.7, wide: 0.3, wet: 0.2, at: 2.6 });
        this.paper("paper_02", { gain: 0.6, rate: 1, at: 3.9 });
        break;
      case "leave":
        this.duckTo = 1;
        this.sweep = { t: 0, dur: 6, from: 0.55 };
        this.bass = 1;
        this.chord(2, 0.8, 0.4);
        break;
      case "sail":
        this.chord(1, 1.05, 0.5);
        this.phrase(
          [
            [0.1, 53],
            [1.2, 60],
            [1.82, 62],
            [3.5, 69],
            [4.12, 76],
            [4.85, 77],
            [6.8, 72],
            [8.8, 76],
          ],
          0.58,
        );
        break;
      case "wind":
        this.chord(c.n, 0.67, 0.23);
        this.phrase(
          [
            [
              [0.2, 57],
              [2.4, 64],
              [3.7, 66],
              [7, 61],
            ],
            [
              [1, 53],
              [2.8, 60],
              [4, 62],
              [7, 69],
            ],
            [
              [0.2, 55],
              [2, 62],
              [5.4, 66],
              [7.2, 64],
            ],
            [
              [0.4, 57],
              [1.7, 64],
              [2.7, 67],
              [7, 71],
            ],
          ][c.n],
          -0.42,
        );
        break;
      case "glass":
        for (const at of [0, 0.31]) this.bell(82, 0.11, 0.6, { at, decay: 0.32, hard: 0.5 });
        break;
      case "reply":
        if (c.n === 2) this.bell(76, 0.13, 0.6, { decay: 2 });
        if (c.n === 3) {
          this.duckTo = 0.65;
          this.quiet(1);
        }
        break;
      case "breeze":
        this.paper("paper_02", { pan: -0.8, rate: 0.42, gain: 0.54 });
        this.paper("paper_01", { pan: 0.75, rate: 0.52, gain: 0.46, at: 0.8 });
        break;
      case "resolved":
        this.duckTo = 1;
        this.bass = 1;
        this.chord(0, 1.9, 0.8);
        this.wash(0.30, 0, 520, 5.5, 0.7);
        // 一串音从左岸跑到右岸，最后落在一直空着的那个 D
        for (let i = 0; i < 12; i++) this.bell([50, 57, 64, 66, 69, 73, 76, 78, 81, 85, 88, 90][i], 0.075, -0.8 + i * 0.145, { at: 0.1 * i, decay: 2.4, hard: 0.16, wet: 0.8 });
        for (const [m, g] of [[62, 0.14], [74, 0.12], [86, 0.05], [50, 0.12]]) this.bell(m, g, 0, { at: 4.2, decay: 6, hard: 0.12, wet: 0.9 });
        this.phrase(
          [
            [0, 57],
            [1, 64],
            [1.6, 66],
            [3, 61],
            [4.2, 62],
          ],
          -0.46,
        );
        this.phrase(
          [
            [0.2, 69],
            [1.2, 76],
            [1.8, 78],
            [3.2, 73],
            [4.2, 74],
          ],
          0.52,
        );
        this.bell(38, 0.13, 0, { at: 4.2, decay: 5, wet: 0.8 });
        break;
      case "home":
        this.phrase(
          [
            [0.24, 57],
            [0.92, 64],
            [1.29, 66],
            [2.38, 61],
          ],
          -0.16,
        );
        break;
      case "end":
        this.quiet(0.36);
        break;
      case "sea":
        this.sea(c);
        break;
      case "tick":
        this.voices.push({ kind: "knock", low: false, pan: 0, gain: 0.3, t: 0, z: 0, n: new Noise(9203) });
        break;
      case "key":
        this.paper("key", { gain: 0.16, rate: 0.95 + 0.1 * ((c.n * 7) % 3) });
        break;
      case "notify":
        this.paper("notify", { gain: 0.4, wet: 0.3 });
        break;
      case "msg":
        this.voices.push({ kind: "knock", low: true, pan: 0.25, gain: 0.3, t: 0, z: 0, n: new Noise(5101) });
        break;
      case "stamp":
        this.paper("stamp", { gain: 0.6 });
        break;
      // 他一出声，海就矮下去
      case "call":
        for (const at of [0, 0.34]) this.voices.push({ kind: "knock", low: true, pan: 0.35, gain: 0.8, t: -at, z: 0, n: new Noise(5101) });
        this.duckTo = 0.42;
        break;
      case "mute":
        this.voices = this.voices.filter((v) => v.kind !== "knock");
        this.duckTo = 1;
        this.wash(0.2, 0, 380, 2.8, 0.6);
        break;
      case "freeze":
        this.flow = false;
        this.gateTo = 0;
        this.quiet(2.4);
        this.voices = this.voices.filter((v) => v.t >= 0);
        break;
      case "fill":
        this.gateTo = 1;
        this.duckTo = 1;
        this.bass = 1;
        this.sweep = { t: 0, dur: 5, from: 0.4 };
        this.paper("paper_02", { gain: 0.8, rate: 0.4, wide: 1, wet: 0.5 });
        this.root = 3;
        this.chord(3, 1.05, 0.7);
        this.phrase([[0.5, 57], [1.3, 64], [2, 67], [3.4, 71], [5, 69]], 0.3);
        break;
      case "ashore":
        this.quiet(0.8);
        this.paper("paper_01", { gain: 0.5, rate: 0.5, wide: 0.4, wet: 0.4 });
        this.wash(0.2, 0, 300, 2.6, 0.5);
        break;
      case "rise":
        this.root = 2;
        this.chord(2, 0.8, 0.22);
        this.phrase([[1.4, 55], [3.2, 62], [5, 66], [6.8, 71]], -0.3);
        break;
      // 光到了岸边，过不去：同一个音敲两下，没有下文
      case "pulse":
        for (const at of [0.9, 2.6]) { this.bell(69, 0.06, -0.6, { at, decay: 1.1, hard: 0.1, wet: 0.8 }); this.bell(73, 0.05, -0.5, { at: at + 0.22, decay: 0.9, hard: 0.1, wet: 0.8 }); }
        break;
      case "relit":
        for (let i = 0; i < 9; i++) this.note(i, 0.03, -0.7 + i * 0.16, { at: i * 0.2, decay: 1.4 });
        break;
      case "run":
        this.root = 3;
        this.bass = 1;
        this.chord(3, 1.1, 0.4);
        for (let i = 0; i < 24; i++) this.note(RUN[i % 16] + Math.floor(i / 5), 0.030 + i * 0.0016, -0.8 + (i / 24) * 1.5, { at: i * 0.19, decay: 1.2 });
        break;
      case "title":
        this.bell(74, 0.05, 0.1, { decay: 3.4, hard: 0.04, wet: 1 });
        break;
      case "lamp":
        this.bell([69, 71, 73, 76, 78, 81, 83, 86][c.n] ?? 86, 0.05, -0.5 + c.n * 0.13, { decay: 0.9, hard: 0.1, wet: 0.5 });
        break;
      default:
    }
  }
  phrase(notes, pan) {
    notes.forEach(([at, m], i) => {
      this.bell(m, i ? 0.068 : 0.096, pan, { at, decay: 1.95, parts: [1, 2.001, 3.005, 5.02], hard: 0.22, wet: 0.68 });
      this.bell(m + 0.043, 0.033, -pan, { at: at + 0.036, decay: 2.75, parts: [1, 2, 4.01], hard: 0.07, wet: 0.92 });
    });
  }
  join(n, pan) {
    this.voices = this.voices.filter((v) => v.t >= 0);
    if (n && n < 4) this.chord(n, 0.86, 0.79);
    this.phrase(INK[n], pan * 0.68);
    this.paper("paper_01", { gain: 0.16, rate: 1.3, pan });
  }

  /** 填 n 个采样。 */
  render(L, R, n) {
    const { sr, now, want } = this;
    const dt = n / sr;
    this.t += dt;
    const go = (k, rate) => (now[k] += (want[k] - now[k]) * (1 - Math.exp(-rate * dt)));
    go("sea", 2);
    go("open", 1.6);
    go("trail", 14);
    go("pan", 10);
    go("strain", 8);
    go("speed", 1.5);
    go("talk", 5);
    // 擦纸声只在手真的在动时才有：没有新消息就自己落下去
    want.trail *= Math.exp(-9 * dt);
    want.strain *= Math.exp(-9 * dt);
    const rate = 1 - Math.exp(-dt * (this.gateTo < this.gate ? 34 : 3));
    this.gate += (this.gateTo - this.gate) * rate;
    this.duck += (this.duckTo * (1 - 0.34 * now.talk) - this.duck) * (1 - Math.exp(-2.6 * dt));

    /* 跟着船走的那一串：越快越密，松手也不停 */
    go("drive", 1.1);
    go("deep", 0.6);
    go("office", 1.4);
    go("gust", 2);
    if (now.drive > 0.02) {
      if (!this.flow) { this.flow = true; this.beat = 0; this.step = 0; this.bar = 0; this.bass = 1; }
      this.beat -= dt * mix(3.1, 5.7, clamp(now.speed * 0.75 + now.gust * 0.35));
      if (this.beat <= 0) {
        this.beat += 1;
        const s = this.step++;
        if (s % 32 === 0) {
          this.root = this.bar % 4;
          this.chord(this.root, mix(0.62, 0.9, now.open) * mix(1, 0.82, now.deep), 0.5);
          this.bar++;
        }
        const acc = s % 8 === 0 ? 1 : s % 4 === 0 ? 0.72 : 0.5, i = RUN[s % 16] + (s % 32 >= 16 ? 1 : 0);
        if (s % 2 === 0 || now.speed > 0.42) this.note(i, 0.034 * acc * now.drive, 0.55 * Math.sin(s * 0.8), { decay: mix(0.8, 1.5, now.deep), hard: mix(0.3, 0.08, now.deep), wet: mix(0.45, 0.95, now.deep) });
        if (s % 8 === 0 && now.speed > 0.3) this.bell(LADDER[this.root][0] - 24, 0.10 * now.drive, 0, { decay: 0.7, hard: 0.2, parts: [1, 2], wet: 0.2 });
      }
    } else this.flow = false;

    // 久等时只退到持续的和声，等待下一笔。
    const H = this.harmony;
    const hold = H ? 1 - 0.69 * smooth(5, 16, this.t - H.since) : 1;

    /* 浪：左右各走各的，风从左来，所以右边晚一点碎 */
    const T = this.t;
    const vast = now.open;
    const seaGain = now.sea * mix(0.13, 0.26, vast) * this.gate * this.duck;
    const env = [0, 1].map((c) => {
      const lag = c ? 0.13 : 0;
      return 0.55 * breaker(T / 7.9 - lag) + 0.32 * breaker(T / 5.3 - lag * 1.4 + 0.4) + 0.24 * breaker(T / 12.7 - lag + 0.7);
    });
    [0, 1].forEach((c) => {
      const e = mix(env[0] * 0.5 + env[1] * 0.5, env[c], vast);
      this.surf[c].low.set(170 + 520 * e * mix(0.5, 1, vast) + 160 * now.speed, 0.6, sr);
      this.surf[c].high.set(1700 + 1500 * e, 0.6, sr);
      this.surf[c].g = 0.26 + 0.95 * e;
      this.surf[c].h = (0.1 + e * e * 0.75) * vast + 0.1 * now.speed;
    });
    this.rub[0].set(2300, 0.9, sr);
    this.rub[1].set(5200, 0.8, sr);
    this.room.set(150, 0.7, sr);
    let sweepG = 0,
      sweepW = 0;
    if (this.sweep) {
      const s = this.sweep;
      s.t += dt;
      const u = clamp(s.t / s.dur);
      const from = s.from ?? 0;
      const f = 3400 * Math.pow(0.105, mix(from, 1, smooth(0, 0.85, u)));
      this.tear[0].set(f, 0.75, sr);
      this.tear[1].set(f * 1.06, 0.75, sr);
      sweepG = smooth(0, 0.1, u) * (0.32 + 1.1 * smooth(0.1, 0.72, u)) * (1 - smooth(0.62, 1, u)) * 0.24;
      sweepW = smooth(0.05, 0.6, mix(from, 1, u));
      if (u >= 1) this.sweep = null;
    }
    const pan = now.pan;
    const hum = this.buf.office, humG = now.office * 0.55;
    const rubG = Math.min(1, now.trail) * 0.2 * this.gate;
    const strainG = now.strain * 0.07 * this.gate;
    const roomG = 0.05 * (1 - 0.7 * vast) * this.gate;
    const wetBus = [this.wl ?? (this.wl = new Float32Array(n)), this.wr ?? (this.wr = new Float32Array(n))];
    if (wetBus[0].length !== n) {
      this.wl = wetBus[0] = new Float32Array(n);
      this.wr = wetBus[1] = new Float32Array(n);
    }
    wetBus[0].fill(0);
    wetBus[1].fill(0);

    const [A, B, C] = this.noise;
    for (let i = 0; i < n; i++) {
      const pa = A.pink(),
        pb = B.pink(),
        w = C.white();
      const near = (pa + pb) * 0.5;
      let l = 0,
        r = 0;
      if (seaGain > 1e-4) {
        for (let c = 0; c < 2; c++) {
          const s = this.surf[c];
          const x = mix(near, c ? pb : pa, vast);
          s.low.run(x);
          const hi = s.high.run((c ? pb : pa) * 0.7 + w * 0.08);
          const y = (s.low.lp * s.g * 1.5 + hi * s.h) * seaGain;
          c ? (r += y) : (l += y);
        }
      }
      if (rubG > 1e-4 || strainG > 1e-4) {
        // 指腹擦过纸：一粒一粒的
        this.grain = (this.grain ?? 0) * 0.9955 + (Math.abs(w) > 0.9965 ? 0.55 : 0);
        this.rub[0].run(w);
        this.rub[1].run(w);
        const y =
          (this.rub[0].bp * 0.8 + this.rub[1].bp * 0.5) * (rubG * (0.35 + this.grain) + strainG * (0.12 + this.grain * 1.4));
        l += y * (1 - Math.max(0, pan));
        r += y * (1 + Math.min(0, pan));
      }
      if (sweepG > 1e-4) {
        this.tear[0].run(mix(near, pa, sweepW));
        this.tear[1].run(mix(near, pb, sweepW));
        l += (this.tear[0].bp * 1.6 + this.tear[0].lp * 0.5) * sweepG;
        r += (this.tear[1].bp * 1.6 + this.tear[1].lp * 0.5) * sweepG;
      }
      if (hum && humG > 1e-4) {
        // 办公室的底噪，循环着放
        this.loop = (this.loop + hum.sr / sr) % (hum.data.length - 2);
        const k = Math.floor(this.loop), x = hum.data[k] + (hum.data[k + 1] - hum.data[k]) * (this.loop - k);
        l += x * humG;
        r += x * humG;
      }
      this.room.run(near);
      l += this.room.lp * roomG;
      r += this.room.lp * roomG;
      L[i] = l;
      R[i] = r;
    }

    /* 长音 */
    for (const p of this.pads) {
      if (p.to < 1e-4 && p.a < 1e-4) continue;
      const a0 = p.a;
      // 换和弦时先收住再换音，不滑音
      const moving = p.next && Math.abs(p.next - p.f) > 0.01;
      const target = moving ? 0 : p.to * hold;
      p.a += (target - p.a) * (1 - Math.exp(-(moving ? 2.6 : p.rate) * dt));
      if (moving && p.a < 0.03) p.f = p.next;
      const low = p.i === 0;
      const g = low ? 0.112 : 0.065;
      const pl = low ? 0.7 : 0.5 + 0.34 * Math.cos(p.i * 1.9),
        pr = low ? 0.7 : 0.5 - 0.34 * Math.cos(p.i * 1.9);
      const f1 = p.f * (1 + 0.0016 * Math.sin(T * 0.71 + p.i)),
        f2 = p.f * (1.0032 + 0.0014 * Math.sin(T * 0.53 + p.i * 2));
      const breath = 0.82 + 0.18 * Math.sin(T * 0.37 + p.i * 1.3);
      const talk = 1 - 0.3 * now.talk;
      for (let i = 0; i < n; i++) {
        p.p += f1 / sr;
        p.q += f2 / sr;
        if (p.p > 1) p.p -= 1;
        if (p.q > 1) p.q -= 1;
        // 二倍、三倍的泛音从同一组正弦余弦推出来
        const s1 = Math.sin(TAU * p.p), s2 = Math.sin(TAU * p.q);
        const x = s1 * (1 + 0.68 * Math.cos(TAU * p.p) + 0.12 * (3 - 4 * s1 * s1));
        const y = s2 * (1 + 0.6 * Math.cos(TAU * p.q) + 0.1 * (3 - 4 * s2 * s2));
        const a = mix(a0, p.a, i / n) * g * breath * talk;
        const sl = (x * 0.62 + y * 0.38) * a * pl,
          sr_ = (x * 0.38 + y * 0.62) * a * pr;
        L[i] += sl;
        R[i] += sr_;
        wetBus[0][i] += sl * 0.55;
        wetBus[1][i] += sr_ * 0.55;
      }
    }

    /* 一次性的声音 */
    this.voices = this.voices.filter((v) => this.voice(v, L, R, wetBus, n));

    /* 混响，空间随海面打开 */
    const room = mix(0.1, 0.34, vast),
      fb = mix(0.72, 0.86, vast);
    for (let c = 0; c < 2; c++) {
      const src = wetBus[c],
        out = c ? R : L;
      for (let i = 0; i < n; i++) {
        let y = 0;
        for (const k of this.combs[c]) {
          const o = k.d[k.i];
          k.z = o * 0.72 + k.z * 0.28;
          k.d[k.i] = src[i] + k.z * fb + 1e-18;
          if (++k.i >= k.d.length) k.i = 0;
          y += o;
        }
        for (const k of this.alls[c]) {
          const o = k.d[k.i];
          const x = y + o * 0.5;
          k.d[k.i] = x;
          y = o - x * 0.5;
          if (++k.i >= k.d.length) k.i = 0;
        }
        out[i] += y * room * 0.42;
      }
    }

    const m0 = this.master;
    this.master += (want.on * 0.92 - this.master) * (1 - Math.exp(-(want.on ? 18 : 140) * dt));
    for (let i = 0; i < n; i++) {
      const g = mix(m0, this.master, i / n) * 1.18;
      L[i] = Math.tanh(L[i] * g);
      R[i] = Math.tanh(R[i] * g);
    }
  }

  /** 一声钟：每个泛音是一个自己慢慢停下来的摆，每步只要两次乘法。 */
  strike(v, L, R, wet, n, pl, pr) {
    const { sr } = this, step = 1 / sr, send = v.wet ?? 0.12;
    v.osc ??= v.parts.map((p, k) => {
      const w = (TAU * v.f * p) / sr, q = Math.exp((-(1 + k * 1.7) / v.decay) * 2.2 * step);
      return { a: 2 * q * Math.cos(w), b: -q * q, y: q * Math.sin(w), z: 0, g: k ? v.hard / k + 0.06 : 1 };
    });
    for (let i = 0; i < n; i++) {
      v.t += step;
      if (v.t < 0) continue;
      let x = 0;
      for (const o of v.osc) { x += o.y * o.g; const y = o.a * o.y + o.b * o.z; o.z = o.y; o.y = y; }
      x *= v.gain * Math.min(1, v.t / 0.004);
      const l = x * pl, r = x * pr;
      L[i] += l;
      R[i] += r;
      wet[0][i] += l * send;
      wet[1][i] += r * send;
    }
    return v.t < v.decay * 3.2;
  }
  voice(v, L, R, wet, n) {
    const { sr } = this;
    const step = 1 / sr;
    const pl = Math.cos(((v.pan + 1) * Math.PI) / 4) * 1.2,
      pr = Math.sin(((v.pan + 1) * Math.PI) / 4) * 1.2;
    if (v.t + n * step < 0) { v.t += n * step; return true; }
    if (v.kind === "bell") return this.strike(v, L, R, wet, n, pl, pr);
    for (let i = 0; i < n; i++) {
      v.t += step;
      if (v.t < 0) continue;
      const t = v.t;
      let l = 0,
        r = 0;
      if (v.kind === "knock") {
        if (t > 0.7) return false;
        const w = v.n.white();
        let x;
        if (v.low) {
          v.z += (w - v.z) * 0.1;
          const f = 96 * (1 + 0.42 * Math.exp(-t / 0.018));
          x =
            Math.sin(TAU * f * t) * Math.exp(-t / 0.115) * 0.95 +
            Math.sin(TAU * f * 2.31 * t) * Math.exp(-t / 0.05) * 0.34 +
            v.z * Math.exp(-t / 0.016) * 1.5;
        } else {
          v.z += (w - v.z) * 0.5;
          const f = 659.3;
          x =
            Math.sin(TAU * f * t) * Math.exp(-t / 0.075) * 0.36 +
            Math.sin(TAU * f * 2.76 * t) * Math.exp(-t / 0.026) * 0.18 +
            (w - v.z) * Math.exp(-t / 0.006) * 0.42;
        }
        x *= v.gain * 0.48 * Math.min(1, t / 0.0012);
        l = x * pl;
        r = x * pr;
      } else if (v.kind === "wash") {
        if (t > v.len * 2.2) return false;
        const w = v.n.white(), k = Math.min(0.9, (TAU * v.f) / sr);
        v.z += (w - v.z) * k;
        v.y += (v.z - v.y) * k * 0.25;
        const x = (v.z - v.y) * 3.2 * v.gain * Math.min(1, t / (v.len * 0.22)) * Math.exp((-t / v.len) * 2.4);
        l = x * pl;
        r = x * pr;
      } else {
        const at = v.pos;
        const k = Math.floor(at);
        if (k + 2 >= v.b.data.length) return false;
        const u = at - k;
        const D = v.b.data;
        const x = (D[k] + (D[k + 1] - D[k]) * u) * v.gain;
        // 展宽：右边晚一小步听见同一阵纸响
        const j = Math.max(0, k - Math.round(v.wide * 0.017 * v.b.sr));
        const y = v.wide ? mix(x, D[j] * v.gain, v.wide) : x;
        l = x * pl;
        r = y * pr;
        v.pos += v.rate;
      }
      L[i] += l;
      R[i] += r;
      const send = v.wet ?? 0.12;
      wet[0][i] += l * send;
      wet[1][i] += r * send;
    }
    return true;
  }
}

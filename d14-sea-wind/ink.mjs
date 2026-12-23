// 纸面上的字全在画布里写好：红通道是墨，绿通道是教授的蓝笔。
import { clamp, mix, rng } from "./mat.mjs";

const HAND = '"LXGW WenKai", "Kaiti SC", KaiTi, serif';
const SONG = '"Noto Serif SC", "Songti SC", serif';
const MONO = '"JetBrains Mono", "Noto Sans SC", Consolas, monospace';
const UI = '"Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif';

/** 稿纸：世界单位。左边这张的右边缘就是海岸。 */
export const PAGE = { w: 11, h: 14, em: 0.62, pitch: 1.04, left: 0.85, top: 0.95 };
// 占位的稿面：只写通用的估计与拆项，不出现题名和结论。
export const ROWS = [
  "第三节　承第二节末，",
  "先固定一个小量，再取 N 充分大。",
  "对每一行分别估计，由（3.9）知",
  "左端不超过右端的两倍，此处",
  "常数与行数无关。前一段直接用",
  "（3.4）；后一段逐项比较。",
  "左端的每一项，",
  "都能在右端找到与它相合的",
  "项。余下的误差并入上一行，",
  "不再另记。由（3.12）与（3.14），",
  "对第十四行逐字复核，",
  "于是两段在断开的地方",
];
const NARROW = /[A-Za-z0-9. ]/,
  HALF = /[（）；]/;
const wide = (ch) => (NARROW.test(ch) ? 0.56 : HALF.test(ch) ? 0.72 : 1);
/** 一行字每个字的左缘，单位是稿纸宽。 */
export function columns(row, left = PAGE.left) {
  const at = [left];
  for (const ch of ROWS[row]) at.push(at[at.length - 1] + PAGE.em * wide(ch));
  return at;
}
export const rowY = (i) => PAGE.top + i * PAGE.pitch;
/** 一起读的三行。最后一行的收笔一直拖出纸边。 */
export const READ = [5, 6, 7];

const make = (canvas, w, h) => {
  const g = canvas(w, h).getContext("2d");
  g.fillStyle = "#000";
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = "lighter";
  g.textBaseline = "middle";
  return g;
};
const RED = "#ff0000",
  GREEN = "#00ff00";

function hand(g, text, x, y, em, k, rand, color = RED, weight = 700) {
  g.fillStyle = color;
  g.textAlign = "center";
  for (const ch of text) {
    const w = em * wide(ch);
    x += w / 2;
    g.save();
    g.translate((x + (rand() - 0.5) * 0.03 * em) * k, (y + (rand() - 0.5) * 0.08 * em) * k);
    g.rotate((rand() - 0.5) * 0.06);
    g.font = `${weight} ${em * (0.98 + rand() * 0.08) * k}px ${HAND}`;
    g.fillText(ch, 0, 0);
    g.restore();
    x += w / 2;
  }
  return x;
}
function pen(g, pts, w, k, color = GREEN) {
  g.strokeStyle = color;
  g.lineWidth = w * k;
  g.lineCap = g.lineJoin = "round";
  g.beginPath();
  pts.forEach(([x, y], i) => {
    if (!i) return g.moveTo(x * k, y * k);
    const [a, b] = pts[i - 1];
    g.quadraticCurveTo(a * k, b * k, ((a + x) / 2) * k, ((b + y) / 2) * k);
  });
  g.lineTo(pts.at(-1)[0] * k, pts.at(-1)[1] * k);
  g.stroke();
}
/** 拖出纸边的那一笔：先顿后行，越走越干。from、to 是横坐标。 */
function dash(g, from, to, y, r, k, rand, flip = false) {
  g.fillStyle = RED;
  g.beginPath();
  const N = 40,
    side = (s) => (i) => {
      const u = i / N,
        v = flip ? 1 - u : u;
      const th = r * (0.55 + 0.75 * Math.exp(-v * 9) + 0.12 * Math.sin(v * 9)) * (1 + 0.1 * rand());
      return [mix(from, to, u) * k, (y - 0.05 * Math.sin(v * 2.6) + s * th) * k];
    };
  for (let i = 0; i <= N; i++) g.lineTo(...side(-1)(i));
  for (let i = N; i >= 0; i--) g.lineTo(...side(1)(i));
  g.fill();
  g.globalCompositeOperation = "source-over";
  g.fillStyle = "#000";
  for (let i = 0; i < 34; i++) {
    const u = 0.35 + 0.65 * rand();
    g.fillRect(mix(from, to, flip ? 1 - u : u) * k, (y + (rand() - 0.5) * r * 1.5) * k, (0.2 + rand() * 0.8) * k, Math.max(1, 0.010 * k * (0.6 + rand())));
  }
  g.globalCompositeOperation = "lighter";
}

/** 左边那张：他教了好些年的一份，最后一行没写完。 */
export function sheetA(canvas, k = 176) {
  const g = make(canvas, PAGE.w * k, PAGE.h * k),
    rand = rng(14);
  ROWS.forEach((t, i) => hand(g, t, PAGE.left, rowY(i), PAGE.em, k, rand));
  const y = rowY(READ[2]);
  dash(g, columns(READ[2]).at(-1) + 0.12, PAGE.w + 0.1, y, 0.085, k, rand);
  const p = (a, w = 0.03) => pen(g, a, w, k);
  p([[3.2, 1.72], [4.4, 1.66], [5.9, 1.75]], 0.035);
  p([[3.3, 2.16], [4.6, 2.1], [5.8, 2.18]], 0.032);
  p([[7.9, 4.3], [8.5, 4.7], [8.9, 5.3], [8.86, 5.75]]);
  p([[8.68, 5.56], [8.86, 5.8], [9.06, 5.55]]);
  p([[1.2, 9.6], [2.6, 9.68], [4.4, 9.58]], 0.04);
  p([[0.52, 8.9], [0.36, 9.1], [0.38, 10.0], [0.26, 10.2], [0.38, 10.4], [0.36, 11.4], [0.52, 11.6]]);
  hand(g, "同前", 6.5, 1.5, 0.36, k, rand, GREEN, 400);
  hand(g, "见旁注", 8.6, 4.05, 0.38, k, rand, GREEN, 400);
  hand(g, "？", 9.9, 2.95, 0.5, k, rand, GREEN, 400);
  hand(g, "此处重抄", 8.7, 9.3, 0.38, k, rand, GREEN, 400);
  hand(g, "二〇〇四年", 7.9, 12.75, 0.34, k, rand, GREEN, 400);
  g.strokeStyle = GREEN;
  g.lineWidth = 0.028 * k;
  g.beginPath();
  g.ellipse(9.15 * k, 4.05 * k, 0.86 * k, 0.33 * k, -0.04, 0.3, Math.PI * 2 + 0.05);
  g.stroke();
  return g.canvas;
}
const FAR = ["项，一一对应。", "以下各条，前已备齐：", "其一，", "其二，", "其三，见右边第一页。", "　", "", "　　　　　　一项。", "由此往下，都是现成的。", "其四，", "其五，"];
/** 右边那张：它的开头也有一笔，伸向左边，够不着。 */
export function sheetB(canvas, k = 150) {
  const g = make(canvas, PAGE.w * k, PAGE.h * k),
    rand = rng(59);
  FAR.forEach((t, i) => hand(g, t, i === 7 ? 0.5 : 1.7, rowY(i), PAGE.em, k, rand));
  dash(g, -0.1, 2.9, rowY(READ[2]), 0.085, k, rand, true);
  pen(g, [[1.2, 2.9], [0.98, 3.1], [1.0, 5.3], [1.22, 5.5]], 0.03, k);
  return g.canvas;
}
/** 铺满海面的手稿，可以接着往四面排。 */
export function writing(canvas, size = 2048) {
  const g = make(canvas, size, size),
    rand = rng(77),
    k = size / 26;
  for (let i = 0; i < 13; i++) {
    const row = ROWS[i % ROWS.length].replace("　", "") + ROWS[(i + 5) % ROWS.length];
    hand(g, row, 0.3 + rand() * 0.6, 1 + i * 2, 1.22, k, rand);
  }
  for (let i = 0; i < 9; i++) {
    const x = rand() * 22,
      y = 2 + Math.floor(rand() * 12) * 2;
    pen(g, [[x, y], [x + 1.5, y - 0.1], [x + 3.2, y + 0.05]], 0.07, k);
  }
  return g.canvas;
}

/** 桌上那张核销回执。 */
export function slipPaper(canvas, k = 170) {
  const g = make(canvas, 4.4 * k, 2.5 * k);
  g.fillStyle = RED;
  g.strokeStyle = RED;
  g.lineWidth = 0.045 * k;
  g.strokeRect(0.05 * k, 0.05 * k, 4.3 * k, 2.4 * k);
  g.textAlign = "left";
  g.font = `600 ${0.4 * k}px ${UI}`;
  g.fillText("周限重置卡　× 1", 0.32 * k, 0.52 * k);
  g.font = `500 ${0.3 * k}px ${MONO}`;
  g.fillText("已核销　23:10", 0.32 * k, 1.08 * k);
  g.fillRect(0.32 * k, 1.46 * k, 3.76 * k, 0.02 * k);
  g.font = `700 ${0.46 * k}px ${UI}`;
  g.fillText("剩余　0 张", 0.32 * k, 1.96 * k);
  return g.canvas;
}

/** 水下的字：一行占一格，写一行传一行。 */
export class Murk {
  constructor(canvas, rows = 16, w = 2048, h = 2048) {
    this.g = make(canvas, w, h);
    Object.assign(this, { rows, w, h, next: 0, dirty: [] });
  }
  put(text, kind = "mono") {
    const i = this.next++ % this.rows,
      lh = this.h / this.rows,
      { g } = this;
    g.globalCompositeOperation = "source-over";
    g.fillStyle = "#000";
    g.fillRect(0, i * lh, this.w, lh);
    g.fillStyle = "#fff";
    g.textAlign = "left";
    const face = kind === "mono" ? `500 ${lh * 0.52}px ${MONO}` : kind === "song" ? `600 ${lh * 0.62}px ${SONG}` : `700 ${lh * 0.6}px ${HAND}`;
    g.font = face;
    const span = Math.min(this.w - 24, g.measureText(text).width);
    g.fillText(text, 12, (i + 0.52) * lh, this.w - 24);
    this.dirty.push(i);
    return { row: i, uv: [0, i / this.rows, (span + 24) / this.w, 1 / this.rows], long: (span + 24) / lh };
  }
}

/** 帆：正在写的那页稿子。成立一段，段末落一枚 ∎。 */
export class Sail {
  constructor(canvas) {
    this.w = 640;
    this.h = 832;
    this.g = make(canvas, this.w, this.h);
    this.rand = rng(5);
    this.reset();
  }
  reset() {
    this.lines = [];
    this.left = "";
    this.dirty = true;
    this.key = "";
  }
  /** lines：[{text, k 写到哪儿 0..1, ok}] */
  draw(lines, left) {
    const key = lines.map((l) => l.text + Math.round(l.k * 40) + l.ok).join() + left;
    if (key === this.key) return;
    this.key = key;
    this.dirty = true;
    const { g, w, h } = this,
      rand = rng(31);
    g.globalCompositeOperation = "source-over";
    g.fillStyle = "#000";
    g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = "lighter";
    const n = 8,
      show = lines.slice(-n),
      k = w / 11;
    show.forEach((l, i) => {
      const y = 1.35 + i * 1.42,
        cut = l.text.slice(0, Math.ceil(l.k * l.text.length));
      const x = hand(g, cut, 0.9, y, 0.86, k, rand);
      if (l.ok) {
        g.fillStyle = RED;
        g.fillRect((Math.min(x, 9.4) + 0.22) * k, (y - 0.34) * k, 0.6 * k, 0.68 * k);
      }
    });
    if (left) {
      g.fillStyle = GREEN;
      g.textAlign = "right";
      g.font = `500 ${0.62 * k}px ${MONO}`;
      g.fillText(left, 10.2 * k, 13.3 * k);
    }
  }
}

/** 海面上映出来的聊天窗口。 */
export function chatGhost(canvas) {
  const c = canvas(960, 560),
    g = c.getContext("2d");
  const box = (x, y, w, h, r) => {
    g.beginPath();
    g.roundRect(x, y, w, h, r);
  };
  return {
    canvas: c,
    /** n：对方已经打出的字数。 */
    draw(text, n, who = "用户", time = "11:36") {
      g.clearRect(0, 0, 960, 560);
      box(6, 6, 948, 548, 18);
      g.fillStyle = "rgba(250,249,245,.94)";
      g.fill();
      g.strokeStyle = "rgba(20,20,19,.55)";
      g.lineWidth = 3;
      g.stroke();
      g.fillStyle = "rgba(226,230,238,.98)";
      box(6, 6, 948, 58, [18, 18, 0, 0]);
      g.fill();
      g.fillStyle = "#2a2f38";
      g.font = `600 27px ${UI}`;
      g.textAlign = "left";
      g.textBaseline = "middle";
      g.fillText(`A/ 实时会话 · ${who}`, 34, 36);
      g.fillStyle = "#3f9b5a";
      g.beginPath();
      g.arc(900, 36, 8, 0, 7);
      g.fill();
      const words = text.slice(0, n),
        rows = [];
      g.font = `500 42px ${UI}`;
      let row = "";
      for (const ch of words) {
        if (g.measureText(row + ch).width > 640) {
          rows.push(row);
          row = "";
        }
        row += ch;
      }
      rows.push(row);
      const h = 62 * rows.length + 46;
      g.fillStyle = "#e9e1d2";
      box(210, 130, 716, h, [28, 28, 6, 28]);
      g.fill();
      g.fillStyle = "#141413";
      rows.forEach((r, i) => g.fillText(r, 244, 184 + i * 62));
      g.fillStyle = "#64635d";
      g.font = `500 26px ${MONO}`;
      g.textAlign = "right";
      g.fillText(time, 918, 130 + h + 28);
      box(40, 440, 880, 88, 24);
      g.fillStyle = "#fffefb";
      g.fill();
      g.stroke();
    },
  };
}

/** 可平铺的噪声：R 分形噪声，G 纸纤维，B 细颗粒，A 大块云斑。 */
export function grain(size = 256) {
  const rand = rng(1859);
  const value = (cells) => {
    const g = new Float32Array(cells * cells).map(() => rand());
    return (x, y) => {
      const fx = (x / size) * cells;
      const fy = (y / size) * cells;
      const x0 = Math.floor(fx);
      const y0 = Math.floor(fy);
      const s = (t) => t * t * (3 - 2 * t);
      const u = s(fx - x0);
      const v = s(fy - y0);
      const at = (i, j) => g[(j % cells) * cells + (i % cells)];
      return mix(mix(at(x0, y0), at(x0 + 1, y0), u), mix(at(x0, y0 + 1), at(x0 + 1, y0 + 1), u), v);
    };
  };
  const oct = [8, 16, 32, 64, 128].map(value);
  const big = [3, 6, 12].map(value);
  const fiber = new Float32Array(size * size);
  for (let n = 0; n < 620; n++) {
    let x = rand() * size;
    let y = rand() * size;
    let a = rand() * Math.PI * 2;
    const bend = (rand() - 0.5) * 0.09;
    const l = 14 + rand() * 60;
    const w = 0.25 + rand() * 0.75;
    for (let i = 0; i < l; i += 0.5) {
      const fade = Math.min(1, i / 6, (l - i) / 6) * w;
      const xi = Math.floor(x);
      const yi = Math.floor(y);
      for (let dy = 0; dy < 2; dy++)
        for (let dx = 0; dx < 2; dx++) {
          const c = (1 - Math.abs(x - xi - dx)) * (1 - Math.abs(y - yi - dy));
          const j = ((yi + dy + size) % size) * size + ((xi + dx + size) % size);
          fiber[j] = Math.max(fiber[j], fade * c * 1.3);
        }
      x += Math.cos(a) * 0.5;
      y += Math.sin(a) * 0.5;
      a += bend * 0.5;
      x = (x + size) % size;
      y = (y + size) % size;
    }
  }
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      let f = 0;
      let amp = 0.5;
      for (const o of oct) {
        f += o(x, y) * amp;
        amp *= 0.5;
      }
      const c = big[0](x, y) * 0.55 + big[1](x, y) * 0.3 + big[2](x, y) * 0.15;
      data[i * 4] = clamp(f * 1.03) * 255;
      data[i * 4 + 1] = clamp(fiber[i]) * 255;
      data[i * 4 + 2] = rand() * 255;
      data[i * 4 + 3] = clamp((c - 0.5) * 1.5 + 0.5) * 255;
    }
  return { data, size };
}

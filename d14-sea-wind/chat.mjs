// 日常那段。外壳是从游戏里原样抽出来的聊天窗口，这里只往里填本场的对话。
import { CHAT, QUOTA, USER } from "./words.mjs";
import { sheetA, sheetB } from "./ink.mjs";

const at = (p) => new URL(p, import.meta.url).href;
const el = (html) => { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const EXTRA = `
:host { all: initial; position: absolute; inset: 0; display: block; }
#aos-stage { position: absolute; }
.win { pointer-events: auto; } .aw-user-btn, .aw-nav-item, .ban-btn, .t-ctrl { pointer-events: none; }
.aw-log { overflow-anchor: none; }
.v-print { display: none !important; } .v-real { display: contents !important; }
.w-tool { margin: 8px 0 2px 26px; padding: 0; list-style: none; font: 500 12.5px/1.95 "JetBrains Mono", "Noto Sans SC", monospace; color: var(--aw-ink-2); }
.w-tool li { display: flex; gap: 9px; align-items: baseline; }
.w-tool b { font-weight: 600; color: var(--aw-ink); }
.w-tool i { width: 13px; font-style: normal; text-align: center; color: var(--aw-ink-3); }
.w-tool .ok i { color: #2f7d4a; } .w-tool .no i, .w-tool .no span { color: #b0402a; }
.w-tool .run i { animation: w-spin .9s linear infinite; }
@keyframes w-spin { to { transform: rotate(360deg); } }
.w-typing { display: inline-flex; gap: 5px; padding: 4px 2px; }
.w-typing u { width: 6px; height: 6px; border-radius: 50%; background: var(--aw-ink-3); animation: w-dot 1s infinite; }
.w-typing u:nth-child(2) { animation-delay: .15s; } .w-typing u:nth-child(3) { animation-delay: .3s; }
@keyframes w-dot { 30% { transform: translateY(-4px); } 60%, 100% { transform: none; } }
.w-in { animation: w-in .28s cubic-bezier(.2,.8,.3,1) both; }
@keyframes w-in { from { opacity: 0; transform: translateY(8px); } }
.w-quota { min-width: 236px; padding: 12px 14px; background: var(--wp-card); border: 1px solid var(--aw-border-2); border-radius: 12px; font: 400 13px/1.7 var(--aw-sans); color: var(--aw-ink-2); }
.w-quota h4 { display: flex; justify-content: space-between; margin: 0 0 6px; font-size: 13px; color: var(--aw-ink); }
.w-quota .bar { height: 7px; margin: 3px 0 7px; border-radius: 4px; background: var(--wp-parch-2); overflow: hidden; }
.w-quota .bar i { display: block; width: 68%; height: 100%; background: var(--aw-coral); }
.w-quota p { margin: 0; } .w-quota hr { height: 1px; margin: 8px 0; border: 0; background: var(--aw-border); }
.w-files { display: flex; gap: 34px; justify-content: flex-end; }
.w-file { display: block; width: 176px; padding: 0; text-align: left; font: 500 12px/1.4 var(--aw-sans); color: var(--aw-ink); background: var(--wp-card); border: 1.5px solid var(--aw-ink); border-radius: 8px; box-shadow: 3px 3px 0 rgba(20,20,19,.85); overflow: hidden; cursor: default; }
.w-file canvas { display: block; width: 100%; aspect-ratio: 11 / 9; border-bottom: 1.5px solid var(--aw-ink); }
.w-file span { display: block; padding: 7px 9px 0; font-family: "JetBrains Mono", "Noto Sans SC", monospace; }
.w-file em { display: block; padding: 0 9px 7px; font-style: normal; color: var(--aw-ink-3); }
.is-ready .w-file { cursor: pointer; animation: w-up 1.7s ease-in-out infinite; }
.is-ready .w-file:hover, .is-ready .w-file:focus-visible { box-shadow: 3px 3px 0 var(--aw-coral); outline: none; }
@keyframes w-up { 50% { transform: translateY(-3px); } }
.aw-svg-stamp { color: #2f7d4a; }
.aw-msg.user .w-in { max-width: 100%; }
[data-shell="pda"] .w-files { gap: 22px; } [data-shell="pda"] .w-file { width: min(150px, 38vw); }
@media (prefers-reduced-motion: reduce) { * { animation-duration: .01s !important; } }
`;

export class Chat {
  constructor(host, make) {
    this.host = host;
    this.make = make;
    this.i = -1;
    this.t = 0;
    this.done = false;
    this.root = host.attachShadow({ mode: "open" });
    this.on = {};
  }
  async load(tall) {
    this.kind = tall ? "pda" : "desk";
    const [html, css] = await Promise.all([`./shell-${this.kind}.html`, `./shell-${this.kind}.css`].map((p) => fetch(at(p)).then((r) => r.text())));
    const page = html.replaceAll("meme_curator_k", USER).replaceAll('src="./', `src="${at("../")}`).replaceAll("D02 · 11-02", "D14 · 11-14").replaceAll("2026-11-02", "2026-11-14").replaceAll("09:30 PST", "09:45 PST").replace("对方本地时间 01:30 UTC+8", "对方本地时间 18:45 UTC+1").replace("01:30 UTC+8", "18:45 UTC+1").replaceAll("AI 拟人二创", QUOTA.plan).replaceAll("破冰对话中", "实时会话中");
    this.root.innerHTML = `<style>${css.replaceAll(":root", ":host").replace(/(^|[}\s])(html|body)(?=[\s,{])/g, "$1:host")}${EXTRA}</style>${page}`;
    const $ = (s) => this.root.querySelector(s);
    this.stage = $("#aos-stage");
    this.log = $(".aw-log");
    this.thread = $(".aw-thread");
    this.who = $(".aw-msg.you .aw-msg-who").cloneNode(true);
    this.thread.innerHTML = `<div class="chat-sys"><span>09:45 · 已接管会话</span></div>`;
    this.count = $(".aw-autoplay-status .mono");
    this.next = $(".aw-step-btn");
    this.bar = $(".aw-autoplay-bar");
    this.cot = $(".avg .tx");
    if (this.cot) this.cot.textContent = "……";
    this.next.addEventListener("click", (e) => { e.stopPropagation(); this.hurry(); });
    this.root.addEventListener("click", () => { if (!this.done) this.hurry(); });
    this.total = CHAT.length;
    this.a = sheetA(this.make, 40);
    this.b = sheetB(this.make, 40);
    this.fit();
  }
  fit() {
    const W = innerWidth, H = innerHeight, st = this.stage.style;
    const s = this.kind === "pda" ? 1 : Math.min(1.5, Math.max(0.62, Math.min(W / 1120, H / 640)) ), w = W / s, h = H / s;
    for (const [k, v] of Object.entries({ "--s": s, "--stage-w": `${w}px`, "--stage-h": `${h}px`, "--pda-vh": `${h}px`, width: `${w}px`, height: `${h}px` })) k.startsWith("--") ? st.setProperty(k, v) : (st[k] = v);
    const win = this.root.querySelector(".win");
    if (this.kind === "desk") { const ww = Math.min(1080, w - 20), hh = Math.min(760, h - 64); Object.assign(win.style, { width: `${ww}px`, height: `${hh}px`, left: `${Math.max(10, (w - ww) / 2)}px`, top: `${Math.max(6, (h - 56 - hh) / 2)}px` }); }
    this.log.scrollTop = 1e6;
  }
  start() { this.go(); }
  say(k, o) { this.on.cue?.(k, o); }
  /** 一条走完走下一条。 */
  go() {
    if (++this.i >= CHAT.length) return this.ready();
    this.t = 0;
    this.cur = null;
    this.count.textContent = `${this.i + 1} / ${this.total}`;
    this.cur = this["_" + CHAT[this.i].who](CHAT[this.i]);
  }
  /** 点一下：手上这条立刻放完。 */
  hurry() { this.on.touch?.(); if (this.done || !this.cur) return; if (this.cur.full) { this.cur.full(); this.cur.full = this.cur.tick = null; this.cur.end = this.t + 0.15; } else this.cur.end = 0; }
  step(dt) {
    if (this.done || !this.cur) return;
    this.t += dt;
    this.cur.tick?.(this.t);
    if (this.t >= this.cur.end) { this.cur.full?.(); this.go(); }
  }
  put(node) { node.classList.add("w-in"); this.thread.append(node); this.down(); return node; }
  down() { this.log.scrollTo({ top: this.log.scrollHeight, behavior: "smooth" }); }
  mine(html, cls = "") { const n = el(`<div class="aw-msg you ${cls}"></div>`); if (this.lastWho !== "me") n.append(this.who.cloneNode(true)); this.lastWho = "me"; n.append(...[html].flat().map(el)); const m = n.querySelector(".aw-time"); if (m) m.textContent = this.clock ?? "09:45"; return this.put(n); }
  his(inner, time) { this.lastWho = "him"; if (time) this.clock = time; return this.put(el(`<div class="aw-msg user">${inner}${time ? `<span class="mono aw-time">${time}</span>` : ""}</div>`)); }

  _prof({ text, at: time }) {
    const wait = 0.7 + text.length * 0.035, n = this.his(`<p><span class="w-typing"><u></u><u></u><u></u></span></p>`, time);
    const full = () => { if (n.dataset.ok) return; n.dataset.ok = 1; n.querySelector("p").textContent = text; this.say("reply"); this.down(); };
    return { full, tick: (t) => t > wait && full(), end: wait + 0.9 + text.length * 0.06 };
  }
  stream(p, text, rate, from) {
    let n = -1;
    return (t) => { const k = Math.min(text.length, Math.floor((t - from) * rate)); if (k <= n || k < 0) return; n = k; p.textContent = text.slice(0, k); if (k < text.length) p.append(el(`<i class="caret"></i>`)); if (k % 9 === 0) this.down(); };
  }
  _think({ text }) {
    const n = this.mine(`<div class="aw-inline-cot is-thinking is-open"><button type="button" class="aw-inline-cot-head" tabindex="-1"><span class="aw-inline-cot-caret" aria-hidden="true">▾</span><span class="aw-inline-cot-title">思考中</span></button><div class="aw-inline-cot-body"><p class="aw-inline-cot-line last" style="white-space:pre-line"></p></div></div>`, "is-thought-only");
    const p = n.querySelector("p"), run = this.stream(p, text, 24, 0.3), stop = 0.3 + text.length / 24;
    const full = () => { p.textContent = text; n.querySelector(".aw-inline-cot").classList.replace("is-thinking", "is-done"); n.querySelector(".aw-inline-cot-title").textContent = "已深度思考"; if (this.cot) this.cot.textContent = text; this.down(); };
    return { full, tick: (t) => { if (t < stop) { run(t); if (this.cot) this.cot.textContent = p.textContent; } }, end: stop + 0.8 };
  }
  _ke({ text }) {
    const n = this.mine(`<p class="aw-msg-reply"></p>`), p = n.querySelector("p"), run = this.stream(p, text, 22, 0.25), stop = 0.25 + text.length / 22;
    return { full: () => { p.textContent = text; this.down(); }, tick: (t) => t < stop && run(t), end: stop + 0.75 };
  }
  _tool({ rows }) {
    const n = this.mine(`<ul class="w-tool"></ul>`), u = n.querySelector("ul"), each = 0.78;
    let k = -1;
    const show = (j, done) => { let li = u.children[j]; if (!li) { li = el(`<li class="run"><i>◌</i><b>${rows[j][0]}</b><span></span></li>`); u.append(li); this.down(); } if (done && li.className === "run") { li.className = rows[j][2] ? "ok" : "no"; li.children[0].textContent = rows[j][2] ? "✓" : "✗"; li.children[2].textContent = rows[j][1]; this.say("tick", { ok: rows[j][2] }); } };
    return { full: () => rows.forEach((_, j) => show(j, true)), tick: (t) => { const j = Math.min(rows.length - 1, Math.floor(t / each)); if (j > k) { if (k >= 0) show(k, true); k = j; show(j); } if (t - j * each > each * 0.72) show(j, true); }, end: rows.length * each + 0.4 };
  }
  _svg() {
    this.mine(`<figure class="aw-svg-card in-message tone-normal"><figcaption class="aw-svg-head"><span class="aw-svg-kind mono">SVG</span><span class="aw-svg-file mono">pelican.svg</span><span class="aw-svg-stamp mono tone-normal">640 × 420</span></figcaption><div class="aw-svg-frame"><img alt="骑自行车的鹈鹕" src="${at("../materials/pelican/pelican-normal.svg")}"></div></figure>`).querySelector("img").addEventListener("load", () => this.down());
    this.say("paper");
    return { end: 2.2 };
  }
  _quota() {
    this.his(`<div class="w-quota"><h4><span>用量</span><span>${QUOTA.plan}</span></h4><p>${QUOTA.left}</p><div class="bar"><i></i></div><p>${QUOTA.reset}</p><hr><p>${QUOTA.card}</p></div>`);
    this.say("reply");
    return { end: 2.8 };
  }
  _files({ at: time }) {
    const n = this.his(`<div class="w-files"><button type="button" class="w-file" data-f="a" tabindex="-1"><canvas width="440" height="360"></canvas><span>A_第三节.pdf</span><em>41 页</em></button><button type="button" class="w-file" data-f="b" tabindex="-1"><canvas width="440" height="360"></canvas><span>B_整数上.pdf</span><em>63 页</em></button></div>`, time);
    for (const [k, src] of [["a", this.a], ["b", this.b]]) thumb(n.querySelector(`[data-f="${k}"] canvas`), src);
    this.files = n;
    this.say("paper");
    return { end: 1.6 };
  }
  /** 对话说完，两份附件可以打开了。 */
  ready() {
    this.done = true;
    this.files.classList.add("is-ready");
    const open = (e) => { e.stopPropagation(); this.on.open?.(this.cards()); };
    for (const f of this.files.querySelectorAll(".w-file")) { f.tabIndex = 0; f.addEventListener("click", open); }
    this.next.textContent = "打开附件 ↗";
    this.next.addEventListener("click", open);
    this.bar.querySelector(".aw-autoplay-actions .dim")?.remove();
    this.next.focus({ preventScroll: true });
    this.files.scrollIntoView({ block: "center", behavior: "smooth" });
  }
  /** 两张卡在屏幕上的位置，演出从这儿接过去。 */
  cards() {
    const out = {};
    for (const k of ["a", "b"]) { const r = this.files.querySelector(`[data-f="${k}"] canvas`).getBoundingClientRect(); out[k] = { x: r.x, y: r.y, w: r.width, h: r.height }; }
    return out;
  }
}
function thumb(c, src) {
  const g = c.getContext("2d");
  g.fillStyle = "#f3e8d2";
  g.fillRect(0, 0, c.width, c.height);
  const t = document.createElement("canvas");
  t.width = c.width; t.height = c.height;
  const q = t.getContext("2d", { willReadFrequently: true });
  q.drawImage(src, 0, 0, src.width, src.width * (c.height / c.width), 0, 0, c.width, c.height);
  const d = q.getImageData(0, 0, c.width, c.height), p = d.data;
  for (let i = 0; i < p.length; i += 4) { const r = p[i], b = p[i + 1], m = Math.max(r, b); p[i] = b > r ? 66 : 29; p[i + 1] = b > r ? 107 : 36; p[i + 2] = b > r ? 191 : 64; p[i + 3] = m; }
  q.putImageData(d, 0, 0);
  g.drawImage(t, 0, 0);
}

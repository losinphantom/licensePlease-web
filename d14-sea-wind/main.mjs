// 把这一场装到网页上：指针、画面、窗口、声音。
import { World } from "./render.mjs";
import { View } from "./view.mjs";
import { Story, QUOTA_AT } from "./story.mjs";
import { Chat } from "./chat.mjs";
import { Sound } from "./sound.mjs";
import { ground, project } from "./scene.mjs";
import { clamp, damp } from "./mat.mjs";
import { SEA, TITLE } from "./words.mjs";

const $ = (s) => document.querySelector(s);
const stage = $("#stage"), over = $("#over"), sea = $("#sea"), cut = $("#cut");
const make = (w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h });
const show = (n, on) => { if (n.hidden === !!on) n.hidden = !on; };
const text = (n, s) => { if (n.textContent !== s) n.textContent = s; };
const route = new URLSearchParams(location.search).get("route") === "normal" ? "normal" : "focus";
const SEAS = new Set(["launch", "sail", "stop", "last", "land", "rise", "fold"]);

const gl = sea.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: true, preserveDrawingBuffer: true, powerPreference: "high-performance" });
const sound = new Sound();
let story = new Story(route), world, view, cards = null, size = { w: 0, h: 0, dpr: 1 };
const chat = new Chat($("#chat"), make);

/* ---------------------------------------------------------------- 指针 */
const P = { x: 0, y: 0, down: false, touch: false, seen: false, moved: -9, sweep: false, pace: 0, id: null };
const keys = new Set();
const now = () => performance.now() / 1000;
const let_go = () => { P.down = false; P.id = null; P.sweep = false; if (P.touch) P.seen = false; };
over.addEventListener("pointerdown", (e) => {
  if (P.id !== null && e.pointerId !== P.id) return;
  sound.start();
  P.touch = e.pointerType === "touch";
  Object.assign(P, { id: e.pointerId, down: true, seen: true, x: e.clientX, y: e.clientY, moved: now(), sweep: false, pace: 0 });
  over.setPointerCapture(e.pointerId);
});
over.addEventListener("pointermove", (e) => {
  if (P.id !== null && e.pointerId !== P.id) return;
  const t = now(), dt = Math.max(0.004, t - P.moved), far = Math.hypot(e.clientX - P.x, e.clientY - P.y);
  if (far < 0.5) return;
  // 看一小段时间的快慢。划起来以后，中间慢一下不算断
  if (P.seen) { P.pace += (far / Math.min(innerWidth, innerHeight) / dt - P.pace) * (1 - Math.exp(-dt / 0.05)); P.sweep = P.pace > (P.down ? (P.touch ? 0.42 : 0.3) : 0.95) * (P.sweep ? 0.6 : 1); }
  Object.assign(P, { x: e.clientX, y: e.clientY, seen: true, moved: t, touch: e.pointerType === "touch" });
});
for (const k of ["pointerup", "pointercancel", "lostpointercapture"]) over.addEventListener(k, (e) => { if (e.pointerId === P.id) let_go(); });
over.addEventListener("pointerleave", () => { if (!P.down) P.seen = false; });
addEventListener("blur", () => { let_go(); P.seen = false; keys.clear(); });
addEventListener("keydown", (e) => {
  if (story.phase === "chat") { if ((e.key === " " || e.key === "Enter") && !chat.done) { e.preventDefault(); chat.hurry(); } return; }
  if (e.key.startsWith("Arrow")) { keys.add(e.key); e.preventDefault(); sound.start(); }
});
addEventListener("keyup", (e) => keys.delete(e.key));
addEventListener("contextmenu", (e) => story.phase !== "chat" && e.preventDefault());

const lift = () => (P.touch ? 58 * clamp((innerHeight - P.y) / 90) : 0); // 手指底下看不见，尖端抬高一点；贴着屏幕下沿时不抬
function deskPoint() {
  const k = arrows();
  if (k) { const d = story.desk.ke; return [d.x + k[0] * 1.1, d.z + k[1] * 1.1]; }
  if (!P.seen || (P.touch && !P.down) || !world.vp) return null;
  if (!P.touch && now() - P.moved > 6) return null;
  return view.onDesk(P.x / innerWidth, (P.y - lift()) / innerHeight);
}
const arrows = () => (keys.size ? [(keys.has("ArrowRight") ? 1 : 0) - (keys.has("ArrowLeft") ? 1 : 0), (keys.has("ArrowDown") ? 1 : 0) - (keys.has("ArrowUp") ? 1 : 0)] : null);
/** 想往哪儿开。指在船前面就照着去，指在船侧后就一直往那边打舵。 */
function seaInput() {
  const none = { aim: null, on: false, sweep: null }, b = story.v.boat, k = arrows();
  if (k) { const a = view.chase.h + k[0] * 1.15; return { aim: [b.x + Math.sin(a) * 40, b.z - Math.cos(a) * 40], on: true, sweep: null }; }
  const idle = now() - P.moved;
  if (!P.seen || !world.vp || (P.touch ? !P.down : !P.down && idle > 2.6)) return none;
  const x = P.x / innerWidth, y = P.y / innerHeight, s = project(world.vp, [b.x, b.y + 0.5, b.z]), g = ground(world.vp, view.eye, x, y);
  let aim = g;
  if (y > s.y - 0.07) { const a = view.chase.h + clamp((x - s.x) * (innerWidth / Math.min(innerWidth, innerHeight * 1.2)) * 3.4, -1.5, 1.5); aim = [b.x + Math.sin(a) * 40, b.z - Math.cos(a) * 40]; }
  view.mark = g;
  return { aim, on: true, sweep: P.sweep && idle < 0.07 ? g : null };
}

/* ---------------------------------------------------------------- 从打扰的东西身上起手划开 */
function draggable(node, what) {
  let from = null;
  const off = (dx, dy) => { node.style.transform = `translate(${dx}px, ${dy}px)`; };
  node.addEventListener("pointerdown", (e) => { from = [e.clientX, e.clientY]; node.setPointerCapture(e.pointerId); node.style.transition = "none"; sound.start(); e.stopPropagation(); });
  node.addEventListener("pointermove", (e) => {
    if (!from) return;
    const dx = e.clientX - from[0], dy = e.clientY - from[1];
    if (what !== "user") off(dx, dy);
    if (Math.hypot(dx, dy) > 64) { from = null; node.style.transition = "transform .7s ease-in"; const l = Math.hypot(dx, dy), k = 1.2 * Math.max(innerWidth, innerHeight); if (what !== "user") off((dx / l) * k, (dy / l) * k); story.sweepOff(what); }
  });
  const end = () => { if (from) { from = null; node.style.transition = "transform .3s ease"; off(0, 0); } };
  node.addEventListener("pointerup", end);
  node.addEventListener("pointercancel", end);
  node.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); node.style.transition = "transform .7s ease-in"; if (what !== "user") off(innerWidth, -80); story.sweepOff(what); } });
  return () => { node.style.transition = "none"; off(0, 0); };
}
const ui = { ghost: $("#ghost"), whale: $("#whale"), voice: $("#voice"), quota: $("#quota"), line: $("#line"), title: $("#title"), back: $("#back"), more: $("#more"), sound: $("#sound") };
draggable(ui.ghost, "user");
draggable(ui.whale.querySelector(".slip"), "whale");
const callBack = draggable(ui.voice.querySelector(".slip"), "prof");
text(ui.whale.querySelector("b"), SEA.whale[0]);
text(ui.whale.querySelector("em"), SEA.whale[1]);
text(ui.title.querySelector("h1"), TITLE[0]);
text(ui.title.querySelector("p"), TITLE[1]);

let holding = false;
const mute = ui.voice.querySelector(".mute");
mute.addEventListener("pointerdown", (e) => { holding = true; mute.setPointerCapture(e.pointerId); sound.start(); });
for (const k of ["pointerup", "pointercancel", "lostpointercapture", "blur"]) mute.addEventListener(k, () => { holding = false; });
mute.addEventListener("keydown", (e) => { if (e.key === " " || e.key === "Enter") { holding = true; e.preventDefault(); } });
mute.addEventListener("keyup", () => { holding = false; });

/* 核销：窗口出来以后重新按下的一下才算 */
for (const [q, what] of [[".pick", "pick"], [".no", "no"], [".yes", "yes"]]) {
  const b = ui.quota.querySelector(q);
  let armed = false;
  b.addEventListener("pointerdown", () => { armed = true; });
  b.addEventListener("click", (e) => { if (!armed && e.detail) return; armed = false; story.card(what); });
}
ui.back.addEventListener("click", () => story.leaveMap());
ui.more.addEventListener("click", () => location.reload());
ui.sound.addEventListener("click", () => { sound.start(); ui.sound.setAttribute("aria-pressed", String(sound.toggle())); });

function windows() {
  const s = story, ph = s.phase;
  if (stage.dataset.phase !== ph) stage.dataset.phase = ph;
  show(ui.sound, ph !== "chat");
  const dark = SEAS.has(ph) && ph !== "rise" && s.v.d > 1300;
  if (dark !== "night" in stage.dataset) dark ? (stage.dataset.night = "") : delete stage.dataset.night;
  // 一句话
  const l = s.line;
  show(ui.line, l);
  if (l && ui.line.dataset.k !== l.text) { ui.line.dataset.k = l.text; ui.line.className = l.who; text(ui.line.lastElementChild, l.text); ui.line.style.animation = "none"; void ui.line.offsetWidth; ui.line.style.animation = ""; }
  // 水上的倒影
  const g = s.user, v = view.last;
  const on = ph === "sail" && g.state === "on" && g.k > 0.4 && v?.ghost;
  show(ui.ghost, on);
  if (on) {
    const [x, z, w, h] = v.ghost.at, [cx, cz] = v.ghost.dir, q = [[-1, 0], [1, 0], [1, 1], [-1, 1]].map(([a, b]) => project(world.vp, [x + (a * w * cx) / 2, -b * h, z + (a * w * cz) / 2]));
    const xs = q.map((p) => p.x * innerWidth), ys = q.map((p) => p.y * innerHeight);
    Object.assign(ui.ghost.style, { left: `${Math.min(...xs)}px`, top: `${Math.min(...ys)}px`, width: `${Math.max(...xs) - Math.min(...xs)}px`, height: `${Math.max(...ys) - Math.min(...ys)}px` });
  }
  const w = s.whale;
  show(ui.whale, ph === "sail" && w.k > 0.02);
  ui.whale.style.setProperty("--k", w.state === "swept" ? Math.max(w.k, 0.3) : w.k);
  const p = s.prof, talk = ph === "sail" && p.state !== "off" && p.state !== "gone";
  show(ui.voice, talk);
  if (talk) {
    ui.voice.style.setProperty("--k", p.state === "muting" ? p.k : 1);
    ui.voice.classList.toggle("off", p.state === "muting");
    text(ui.voice.querySelector("em"), p.state === "muting" ? "已静音" : "正在说话");
    show(mute, p.round >= 2 && p.state !== "swept" || p.hold > 0);
    ui.voice.querySelector("svg").style.setProperty("--h", p.state === "muting" ? 1 : p.hold);
    if (p.state === "on" && ui.voice.dataset.n !== String(p.round)) { ui.voice.dataset.n = p.round; callBack(); }
    show(ui.voice.querySelector(".slip"), p.state !== "swept" || p.t < 0.8);
  }
  // 订阅窗口
  const q = s.stop, open = ph === "stop" && q.open;
  show(ui.quota, open);
  if (open) {
    text(ui.quota.querySelector(".used"), q.card === "used" ? `本周已用 ${q.left.toFixed(1)}%` : "本周已用 99.9%");
    ui.quota.querySelector(".bar").style.setProperty("--p", q.left);
    text(ui.quota.querySelector(".draft"), q.text);
    text(ui.quota.querySelector(".name"), `周限重置卡　× ${s.cards}`);
    text(ui.quota.querySelector(".reset"), q.card === "used" ? "已重置" : "距重置 50 分钟");
    ui.quota.querySelector(".pick").disabled = q.card !== "none";
    show(ui.quota.querySelector(".ask"), q.card === "ask");
  }
  show(ui.title, ph === "rise" && s._title);
  show(ui.back, ph === "rise" && s.t > 27.5);
  show(ui.more, ph === "end" && s.t > 2.6);
  // 指针上的名字
  const named = ph === "read" && s.t > 1.5 && s.t < 7.5;
  for (const [n, c] of [[".tag.ke", s.desk.ke], [".tag.prof", s.desk.prof]]) {
    const t = $(n);
    t.classList.toggle("on", named);
    if (named && world.vp) { const a = project(world.vp, [c.x + 0.62, 0.1, c.z + 0.78]); t.style.transform = `translate(${a.x * innerWidth}px, ${a.y * innerHeight}px)`; }
  }
}

/* ---------------------------------------------------------------- 一帧 */
function fit() {
  const cap = Math.min(innerWidth, innerHeight) < 520 ? 2 : 1.75;
  const dpr = Math.min(cap, devicePixelRatio || 1) * quality;
  size = { w: Math.round(innerWidth * dpr), h: Math.round(innerHeight * dpr), dpr };
  sea.width = cut.width = size.w;
  sea.height = cut.height = size.h;
  if (story.phase === "chat" && chat.stage) chat.fit();
}
let quality = 1, slow = 0;
/** 换景：把上一帧留在上面，慢慢淡掉。 */
function dissolve() {
  cut.getContext("2d").drawImage(sea, 0, 0);
  cut.className = "on";
  void cut.offsetWidth;
  cut.className = "out";
}
let last = 0, scene = "";
function frame(ms) {
  requestAnimationFrame(frame);
  const t = ms / 1000, raw = last ? t - last : 0.016, dt = Math.min(0.05, raw);
  last = t;
  if (story.phase === "chat") { chat.step(dt); return; }
  // 机器吃紧就先降清晰度，别掉帧
  slow = damp(slow, raw > 0.026 && raw < 0.2 ? 1 : 0, 0.8, dt);
  if (slow > 0.72 && quality > 0.6) { quality -= 0.15; slow = 0; fit(); }
  view.mark = null;
  const input = SEAS.has(story.phase) ? seaInput() : { point: deskPoint() };
  story.hold(dt, holding);
  const n = Math.max(1, Math.ceil(dt / 0.0125));
  for (let i = 0; i < n; i++) story.step(dt / n, input);
  const at = story.phase + (story.phase === "back" && story.t > 3.3 ? "2" : "");
  if ((at === "back2" && scene === "back") || (at === "home" && scene === "fold")) dissolve();
  scene = at;
  view.last = view.frame(story, size.w, size.h, size.dpr, dt, { cards });
  windows();
  sound.play(story.cues.splice(0), story);
}
async function begin() {
  const load = ["700 40px 'LXGW WenKai'", "400 40px 'LXGW WenKai'", "500 40px 'JetBrains Mono'", "500 40px 'Noto Sans SC'", "600 40px 'Noto Sans SC'", "700 40px 'Noto Sans SC'", "600 40px 'Noto Serif SC'", "700 40px 'Noto Serif SC'"].map((f) => document.fonts.load(f, "一项a"));
  await Promise.all([...load, chat.load(innerWidth / innerHeight < 0.9)]);
  chat.on.cue = (k, o) => sound.desk(k, o);
  chat.on.touch = () => sound.start();
  chat.on.open = (c) => { if (story.phase !== "chat") return; cards = c; sound.start(); story.open(); over.focus({ preventScroll: true }); sea.style.display = ""; setTimeout(() => { $("#chat").style.visibility = "hidden"; }, 1200); };
  chat.start();
  requestAnimationFrame(frame);
  // 海先在后台备好，开卷时不卡
  setTimeout(() => { world = new World(gl, make); view = new View(world); view.userText = SEA.user; fit(); }, 60);
}
addEventListener("resize", fit);
document.addEventListener("visibilitychange", () => { last = 0; if (document.hidden) { let_go(); P.seen = false; keys.clear(); sound.sleep(); } else sound.wake(); });
if (!gl) show($("#none"), true);
else begin();

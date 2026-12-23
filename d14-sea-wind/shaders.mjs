// 所有着色器。纸是底色，墨是阴影，白边是撕开的纸茬。
import { GLSL_WAVES, ZEROS } from "./sea.mjs";

const HEAD = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
`;

const COMMON = /* glsl */ `
uniform mat4 uVP;
uniform vec3 uEye, uSun;
uniform vec3 uSkyTop, uSkyLow, uGlow;       // 天顶、天边、日光
uniform vec3 uSeaA, uSeaB, uShade, uFoam, uInk;
uniform float uFog, uMap, uDawn, uCalm, uNight;
uniform vec4 uBend;                          // 原点 xz、方向 xz
uniform float uCurl;                         // 1/半径，海面往头顶卷
uniform sampler2D uGrain;                    // R 分形 G 纤维 B 颗粒 A 云斑
const vec3 PAPER = vec3(0.953, 0.910, 0.824);
const vec3 INK = vec3(0.114, 0.141, 0.251);
const vec3 ORANGE = vec3(0.851, 0.384, 0.169);
float sat(float x) { return clamp(x, 0.0, 1.0); }
vec4 noise(vec2 p) { return texture(uGrain, p); }
vec3 bend(vec3 w) {
  if (uCurl < 1e-6) return w;
  vec2 d = w.xz - uBend.xy;
  float a = dot(d, uBend.zw), R = 1.0 / uCurl;
  float t = clamp(a * uCurl, -2.9, 2.9), r = R - w.y;
  vec2 side = d - uBend.zw * a;
  vec2 q = uBend.xy + side + uBend.zw * r * sin(t);
  return vec3(q.x, R - r * cos(t), q.y);
}
/* 天：一张平涂的纸，近天边一层层撕开的云 */
vec3 sky(vec3 d) {
  float y = d.y;
  vec3 c = mix(uSkyLow, uSkyTop, smoothstep(0.0, 0.55, y));
  float s = dot(d, uSun);
  c = mix(c, uGlow, 0.62 * exp(-(1.0 - s) * 9.0) * (1.0 - uNight * 0.8));
  float az = atan(d.x, -d.z) / 6.2831853;
  for (int i = 0; i < 4; i++) {
    float k = float(i);
    float n = noise(vec2(az * (2.0 + k) + k * 0.37, 0.13 + k * 0.21)).r * 0.65 + noise(vec2(az * (9.0 + 3.0 * k), 0.4 + k * 0.17)).r * 0.35;
    float top = (0.20 - 0.045 * k) * (0.35 + 1.25 * n) - 0.03;
    float e = noise(vec2(az * 60.0, y * 3.0 + k)).r;
    float in_ = smoothstep(0.004, -0.002, y - top - (e - 0.5) * 0.010);
    float rim = smoothstep(0.010, 0.0, abs(y - top - (e - 0.5) * 0.010 + 0.004));
    vec3 lay = mix(uSkyTop, uSkyLow, 0.35 + 0.17 * k) * (0.98 - 0.035 * (3.0 - k));
    c = mix(c, lay, in_ * 0.72 * (1.0 - uNight * 0.75));
    c = mix(c, uFoam, rim * 0.35 * (1.0 - uNight * 0.9));
  }
  float disc = smoothstep(0.99935, 0.9995, s);
  c = mix(c, uGlow * 1.04, disc * (1.0 - uNight));
  c *= 0.965 + 0.07 * noise(vec2(az * 14.0, y * 2.2)).r;
  return c;
}
vec3 haze(vec3 d) { return mix(uSkyLow, uGlow, 0.35 * exp(-(1.0 - dot(normalize(vec3(d.x, 0.02, d.z)), uSun)) * 5.0)); }
float fogAt(float d) { return 1.0 - exp(-d * uFog); }
/* 丝网：网点按屏幕像素铺，远近一样大 */
float dots(vec2 px, float cell, float a) {
  float c = cos(a), s = sin(a);
  vec2 q = mat2(c, -s, s, c) * px / cell;
  return length(fract(q) - 0.5);
}
`;

/* 稿纸上的字。R 主墨 G 蓝批 */
const TEXT = /* glsl */ `
uniform sampler2D uText;
`;

const P = {};
const def = (name, vs, fs, extra = "") => (P[name] = { vs: HEAD + COMMON + extra + vs, fs: HEAD + COMMON + extra + fs });

/* ------------------------------------------------------------------ 天 */
def(
  "sky",
  /* glsl */ `
  in vec2 aP; uniform mat4 uInv; out vec3 vD;
  void main() { vec4 a = uInv * vec4(aP, 1.0, 1.0); vD = a.xyz / a.w - uEye; gl_Position = vec4(aP, 0.99999, 1.0); }`,
  /* glsl */ `
  in vec3 vD; out vec4 o; uniform float uTime; uniform float uMathA;
  void main() {
    vec3 d = normalize(vD);
    vec3 c = sky(d);
    if (uNight > 0.01) {
      /* 夜里的天是翻过来的纸：纤维在上面发亮 */
      vec2 q = vec2(atan(d.x, -d.z), asin(clamp(d.y, -1.0, 1.0)));
      float f = noise(q * vec2(0.9, 0.9)).g;
      c += uFoam * f * f * 0.10 * uNight * smoothstep(0.02, 0.3, d.y);
      vec2 g = q * 38.0; vec2 id = floor(g);
      float r = noise(id * 0.0173 + 0.31).b;
      float st = smoothstep(0.10, 0.02, length(fract(g) - 0.5 - (vec2(noise(id * 0.031).b, noise(id * 0.047).b) - 0.5) * 0.7));
      c += uFoam * st * step(0.965, r) * (0.55 + 0.45 * sin(uTime * (0.6 + r) + r * 90.0)) * uNight * smoothstep(0.03, 0.25, d.y) * 0.8;
    }
    o = vec4(c, 1.0);
  }`,
);

/* ------------------------------------------------------------------ 海 */
def(
  "sea",
  /* glsl */ `
  in vec2 aP; uniform vec2 uCenter; uniform float uLevel;
  out vec2 vP; out vec3 vW; out float vH;
  void main() {
    vec2 p = aP + uCenter;
    float r = length(aP);
    float h = seaHeight(p, 1.0 - smoothstep(50.0, 170.0, r)) * (1.0 - smoothstep(320.0, 900.0, r));
    vP = p; vH = h;
    vW = vec3(p.x, uLevel + h, p.y);
    gl_Position = uVP * vec4(bend(vW), 1.0);
  }`,
  /* glsl */ `
  in vec2 vP; in vec3 vW; in float vH; out vec4 o;
  uniform float uLevel, uWriting, uPage, uLines, uRipple;
  uniform vec4 uFlood;                 // 墨漫开的中心 xz、半径、开关
  uniform vec4 uSheet; uniform float uSheetA;   // 收成一张稿纸：中心 xz、半宽半高
  uniform vec3 uLand[14]; uniform float uCell;
  uniform vec4 uLamp;
  uniform vec4 uAxis, uLit;            // 左右怎么分；右边那片被照亮多少
  float land(vec2 p) {
    float L = 1e5;
    for (int i = 0; i < 14; i++) if (uLand[i].z > 0.0) {
      float d = length(p - uLand[i].xy) - uLand[i].z, h = clamp(0.5 + 0.5 * (L - d) / 130.0, 0.0, 1.0);
      L = mix(L, d, h) - 130.0 * h * (1.0 - h) * step(L, 9e4);
    }
    return L;
  }
  vec3 desk(vec2 p) {
    vec3 c = vec3(0.886, 0.829, 0.722);
    float d = length(fract(p * 1.55) - 0.5);
    c = mix(c, vec3(0.832, 0.760, 0.638), smoothstep(0.24, 0.17, d) * 0.5);
    c *= 0.95 + 0.09 * noise(p * 0.02).r;
    return c;
  }
  void main() {
    vec2 p = vP;
    vec3 toEye = uEye - vW;
    float dist = length(toEye);
    vec3 V = toEye / dist;
    float px = max(length(dFdx(p)), length(dFdy(p)));
    float far_ = 1.0 - smoothstep(320.0, 900.0, dist);
    vec2 g; float h = waves(p, exp(-px * 1.6), g);
    g *= far_;
    vec4 n0 = noise(p * 0.0071 + uTime * vec2(0.0006, -0.0011));
    vec4 n1 = noise(p * 0.043);
    vec4 n2 = noise(p * 0.21);
    float torn = (n1.r - 0.5) * 1.7 + (n2.r - 0.5) * 0.75 * exp(-px * 1.2) + (noise(p * 0.83).r - 0.5) * 0.32 * exp(-px * 4.0);

    /* 一层层纸浪：浪脊是撕开的纸边，压着前面那一层 */
    float w = warpAt(p);
    float ph1 = 0.155 * dot(vec2(0.937, 0.35), p) + w - 0.92 * uTime;
    float ph2 = 0.3 * dot(vec2(0.785, 0.62), p) + w - 1.32 * uTime;
    float ph3 = 0.57 * dot(vec2(0.993, -0.12), p) + w - 1.8 * uTime;
    float s1 = (ph1 + torn * 0.30) / 6.2831853 - 0.25, s2 = (ph2 + torn * 0.42) / 6.2831853 - 0.25, s3 = (ph3 + torn * 0.6) / 6.2831853 - 0.25;
    float u1 = fract(s1), u2 = fract(s2), u3 = fract(s3);
    float id1 = floor(s1);
    float env1 = smoothstep(0.40, 0.60, n0.r + 0.10 * n0.a), env2 = smoothstep(0.42, 0.64, noise(p * 0.013 + 0.4).r), env3 = smoothstep(0.46, 0.66, noise(p * 0.027 + 0.7).r);
    float a1 = px * 0.025 * 1.5, a2 = px * 0.048 * 1.5, a3 = px * 0.09 * 1.5;
    float sw = sat(uSwell * 1.6);
    float lee1 = smoothstep(0.34, 0.0, u1) * env1, lee2 = smoothstep(0.30, 0.0, u2) * env2 * 0.75, lee3 = smoothstep(0.3, 0.0, u3) * env3 * 0.5;
    /* 茬口宽窄不一 */
    float e1 = (1.0 - smoothstep(0.016 * (0.5 + n2.r) , 0.030 * (0.5 + n2.r) + a1, 1.0 - u1)) * env1;
    float e2 = (1.0 - smoothstep(0.022 * (0.4 + n2.r), 0.040 * (0.4 + n2.r) + a2, 1.0 - u2)) * env2;
    float e3 = (1.0 - smoothstep(0.022 * (0.3 + n2.r), 0.05 * (0.3 + n2.r) + a3, 1.0 - u3)) * env3 * exp(-px * 0.6);
    float edge = max(max(e1, e2 * 0.9), e3 * 0.75) * sw * (1.0 - smoothstep(180.0, 620.0, dist) * 0.7);

    vec3 N = normalize(vec3(-g.x, 1.0, -g.y));
    float lit = dot(N, uSun);
    float tint = sat(0.46 - h * 0.30 + (n0.a - 0.5) * 0.7 + (fract(id1 * 0.618) - 0.5) * 0.22);
    vec3 c = mix(uSeaA, uSeaB, tint);
    c *= 0.86 + 0.26 * smoothstep(0.0, 0.75, lit);
    /* 水彩干了以后的色边 */
    float wash = n0.r * 0.6 + n1.r * 0.4 + h * 0.10;
    float pig = smoothstep(0.030, 0.0, abs(fract(wash * 6.0) - 0.5) * 0.34) * exp(-px * 0.5);
    c = mix(c, uShade, pig * 0.13);
    c = mix(c, uShade, max(lee1, max(lee2, lee3)) * 0.62 * sw);
    /* 木刻线：顺着浪的背面走，迎光处断开 */
    float hs = u1 * 13.0 + torn * 0.35, hl = abs(fract(hs) - 0.5) * 2.0;
    float hw = 0.30 * sat(0.75 - lit) + 0.18 * lee1;
    float hatch = (1.0 - smoothstep(hw, hw + 0.10 + px * 0.9, 1.0 - hl)) * exp(-px * 1.9) * sw;
    c = mix(c, uShade, hatch * 0.40);

    /* 字顺着浪走 */
    if (uWriting > 0.003) {
      vec2 q = (p + g * 0.9) / 26.0;
      float t = texture(uText, vec2(q.y, -q.x)).r;
      float show = smoothstep(0.38, 0.62, noise(p * 0.0052 + 0.2).r + 0.12) * exp(-max(dist - 14.0, 0.0) / 60.0);
      c = mix(c, uInk, smoothstep(0.25, 0.7, t) * uWriting * show * (0.45 + 0.4 * (1.0 - edge)));
    }

    /* 天光与太阳那条路 */
    vec3 R = reflect(-V, N); R.y = abs(R.y) + 0.02; R = normalize(R);
    float F = 0.03 + 0.75 * pow(1.0 - sat(dot(N, V)), 4.0);
    vec3 up = sky(R);
    c = mix(c, up, F * mix(0.42, 0.92, uCalm));
    float gl = pow(sat(dot(R, uSun)), 26.0);
    float fleck = step(dots(gl_FragCoord.xy, uCell * 0.9, 0.52), 0.52 * sqrt(sat(gl * (0.55 + 0.9 * n2.r) * 1.6)));
    c = mix(c, uGlow, fleck * 0.8 * (1.0 - uNight) * (1.0 - uMap));

    c = mix(c, uFoam, edge * (0.80 + 0.20 * n2.g));

    /* 数学海：等高线与等相线，全部流向那几口井 */
    if (uMath > 0.002) {
      vec2 s = mathAt(p);
      float q = (s.x - 0.5) * 2.6, m = 1.0, pool = 0.0; vec2 z = vec2(1.0, 0.0);
      for (int i = 0; i < NZ; i++) {
        vec2 d = vec2(q, s.y - uZ[i]); float l = length(d) + 1e-4;
        m *= (l + 0.05) / (l + 2.6) + 0.12; d /= l;
        z = vec2(z.x * d.x - z.y * d.y, z.x * d.y + z.y * d.x);
        pool += exp(-l * l * 5.0) + 0.35 * exp(-l * 1.8);
      }
      float dz = length(vec2(length(dFdx(z)), length(dFdy(z))));
      float ph = atan(z.y, z.x) * 12.0 / 6.2831853;
      float lp = abs(fract(ph + uTime * 0.10) - 0.5), wp = dz * 12.0 / 6.2831853;
      float L1 = 1.0 - smoothstep(0.7, 1.9, (0.5 - lp) / max(wp, 1e-5));
      float lm = log(m) * 3.4, wm = fwidth(lm);
      float L2 = 1.0 - smoothstep(0.5, 1.7, (0.5 - abs(fract(lm) - 0.5)) / max(wm, 1e-5));
      float k = smoothstep(3.6, 1.7, abs(s.x - 0.5));
      float fadeP = 1.0 - smoothstep(0.10, 0.45, wp), fadeM = 1.0 - smoothstep(0.10, 0.45, wm);
      float axis = 1.0 - smoothstep(0.8, 2.6, abs(s.x - 0.5) / max(fwidth(s.x), 1e-6));
      vec3 dark = mix(uSeaB, uSeaA, sat(0.35 + 0.22 * h));
      vec3 mc = mix(c, dark, 0.55 * k);
      mc = mix(mc, uFoam, (L1 * fadeP * 0.62 + L2 * fadeM * 0.40) * k * uLines);
      mc += uGlow * min(pool, 1.8) * 0.80 * k * uLines;
      mc = mix(mc, mix(uFoam, uGlow, 0.4), axis * 0.62 * uLines * k * (1.0 - uWarp * 0.75));
      c = mix(c, mc, uMath);
    }

    c = mix(c, haze(-V), fogAt(dist) * (1.0 - uMap));
    /* 纸的肌理 */
    float gr = (noise(p * 0.55).r - 0.5) * 0.10 * exp(-px * 3.0) + (noise(gl_FragCoord.xy / 256.0).r - 0.5) * 0.055 + noise(p * 0.19).g * 0.05 * exp(-px * 2.0);
    c *= 1.0 + gr;

    /* 教授喊人：海面压平，稿纸透上来 */
    if (uPage > 0.002) {
      vec2 q = vec2(p.y, -p.x) / 26.0;
      vec4 t = texture(uText, q);
      vec3 pg = PAPER * (0.95 + 0.08 * n2.r + 0.05 * noise(p * 0.12).g);
      pg = mix(pg, INK, smoothstep(0.25, 0.7, t.r) * 0.92);
      pg = mix(pg, vec3(0.22, 0.38, 0.72), smoothstep(0.3, 0.7, t.g) * 0.8);
      c = mix(c, pg, uPage * 0.62);
    }
    if (uSheetA > 0.002) {
      vec2 q = abs(p - uSheet.xy) - uSheet.zw + (n1.r - 0.5) * 0.9;
      float d = max(q.x, q.y);
      float sh = smoothstep(9.0, 0.0, max(q.x, q.y)) * step(0.0, d);
      vec3 dk = desk(p * 0.12) * (1.0 - 0.45 * sh);
      float aa = max(px, 0.05);
      c = mix(c, dk, smoothstep(-aa, aa, d) * uSheetA);
      c = mix(c, uFoam, smoothstep(aa * 1.5 + 0.5, 0.0, abs(d + 0.4)) * uSheetA * 0.8);
    }

    /* 地图 */
    if (uMap > 0.002) {
      vec2 wp = p + (vec2(noise(p * 0.00022).r, noise(p * 0.00022 + 0.37).r) - 0.5) * 420.0 + (vec2(noise(p * 0.0011).r, noise(p * 0.0011 + 0.51).r) - 0.5) * 120.0;
      float L = land(wp);
      float un = max(px * 9.0, 1.0);
      vec3 sea = mix(mix(uSeaB, uSeaA, 0.35 + 0.3 * n0.a), vec3(0.905, 0.862, 0.765), uDawn);
      vec3 pen = mix(mix(uFoam, uSeaA, 0.45), vec3(0.27, 0.38, 0.54), uDawn);
      float cl = L / un, cw = fwidth(cl);
      float ring = (1.0 - smoothstep(0.06 + 0.10 * exp(-cl * 0.4), 0.10 + 0.10 * exp(-cl * 0.4) + cw, abs(fract(cl) - 0.5))) * smoothstep(8.5, 0.0, cl) * step(0.0, cl);
      sea = mix(sea, pen, ring * 0.75);
      vec2 gq = p / (px * 140.0); vec2 gl2 = abs(fract(gq) - 0.5); 
      float wv = noise(p / (px * 900.0)).r + 0.4 * noise(p / (px * 260.0)).r;
      float hair = smoothstep(0.06, 0.0, abs(fract(wv * 9.0) - 0.5)) * 0.20;
      sea = mix(sea, pen, hair * (1.0 - smoothstep(0.0, 9.0, cl) * 0.3));
      sea *= 0.95 + 0.10 * noise(gl_FragCoord.xy / 300.0).r;
      if (L < 0.0) {
        /* 一层层叠起来的纸，边上留着白茬，上一层的影子落在下一层 */
        float STEP = 62.0, q = -L / STEP + (noise(p * 0.0016).r - 0.5) * 0.9, k = clamp(floor(max(q, 0.0)), 0.0, 6.0), f = q - k;
        vec2 off = vec2(-0.45, 0.62) * px * 9.0;
        float q2 = -land(wp - off) / STEP + (noise((p - off) * 0.0016).r - 0.5) * 0.9;
        float on = p.x * uAxis.x + p.y * uAxis.y - uAxis.z < 0.0 ? 1.0 : (uLit.w > 0.5 ? smoothstep(0.0, -120.0, length(p - uLit.xy) - uLit.z + (noise(p * 0.004).r - 0.5) * 300.0) : 0.0);
        vec3 dim = mix(uSeaA * 0.62 + 0.03, uSeaA * 0.86 + 0.13, k / 6.0), warm = mix(vec3(0.905, 0.775, 0.575), vec3(0.992, 0.952, 0.862), sqrt(k / 6.0));
        vec3 m = mix(dim, warm, on);
        m = mix(m, m * 0.66, 0.75 * smoothstep(0.0, 0.10, q2 - k - 1.0) * step(k, 5.5));
        float w = px / STEP;
        if (k > 0.5 || f < 0.5) m = mix(m, mix(uFoam * 0.62, vec3(1.0, 0.985, 0.94), on), (1.0 - smoothstep(w * 1.2, w * 2.8, k < 0.5 ? -L / STEP : f)) * 0.85);
        float t = texture(uText, vec2(dot(p, uAxis.xy), dot(p, vec2(-uAxis.y, uAxis.x))) / 1500.0).r;
        m = mix(m, mix(uInk, vec3(0.30, 0.22, 0.17), on), smoothstep(0.3, 0.7, t) * 0.20 * smoothstep(0.0, 0.6, q));
        m *= 0.95 + 0.10 * noise(gl_FragCoord.xy / 220.0).r;
        sea = m;
      }
      c = mix(c, sea, uMap);
    }

    /* 桌面，还没漫过墨 */
    if (uFlood.w > 0.5) {
      float n = n1.r * 0.6 + n2.r * 0.4;
      float d = length((p - uFlood.xy) * vec2(1.0, 0.8)) - uFlood.z * (0.62 + 0.8 * n);
      vec3 dk = desk(p);
      dk *= 0.80 + 0.26 * exp(-pow(length(p - uLamp.xy) / uLamp.z, 2.0));
      dk = mix(dk, uInk, smoothstep(0.5 + n * 0.5, 0.0, d));
      c = mix(dk, mix(uInk * 1.15, c, smoothstep(1.5, 9.0, uFlood.z)), smoothstep(0.02, -0.02 - px, d));
    }
    o = vec4(c, 1.0);
  }`,
  GLSL_WAVES + TEXT,
);

/* ------------------------------------------------------------------ 稿纸：桌上的两张、帆、岸 */
def(
  "sheet",
  /* glsl */ `
  in vec3 aP; in vec3 aN; in vec2 aUV; uniform mat4 uM; out vec3 vW; out vec3 vN; out vec2 vUV;
  void main() { vec4 w = uM * vec4(aP, 1.0); vW = w.xyz; vN = mat3(uM) * aN; vUV = aUV; gl_Position = uVP * vec4(bend(w.xyz), 1.0); }`,
  /* glsl */ `
  in vec3 vW; in vec3 vN; in vec2 vUV; out vec4 o;
  uniform sampler2D uTex; uniform float uWet[3]; uniform vec4 uRow[3]; uniform float uBlue[3];
  uniform float uLit, uThru, uAlpha, uTorn; uniform vec4 uCrop;
  void main() {
    vec2 uv = uCrop.xy + vUV * uCrop.zw;
    /* 右边是撕开的，毛茬一直到纸的尽头 */
    if (uTorn > 0.0) {
      float e = uTorn * (0.35 + 0.9 * noise(vec2(vUV.y * 1.7, 0.3)).r + 0.5 * noise(vec2(vUV.y * 9.0, 0.6)).r - 0.55) ;
      if (vUV.x > 1.0 - e * 0.02 - 0.004) discard;
    }
    vec4 t = texture(uTex, uv);
    vec3 N = normalize(vN); vec3 V = normalize(uEye - vW);
    float back = dot(N, V) < 0.0 ? 1.0 : 0.0; if (back > 0.5) N = -N;
    float fib = noise(vUV * vec2(3.1, 3.7)).g, gr = noise(vUV * 5.0).r;
    vec3 c = PAPER * (0.94 + 0.10 * gr) + 0.05 * fib;
    float ink = t.r;
    for (int i = 0; i < 3; i++) {
      vec4 r = uRow[i];
      if (r.w <= 0.0) continue;
      float in_ = step(abs(uv.y - r.x), r.y) * step(r.z - 0.004, uv.x);
      /* 还没读到的字是干的；指尖过去，墨才重新湿 */
      float done = 1.0 - smoothstep(uWet[i] - 0.012, uWet[i] + 0.004, uv.x + (gr - 0.5) * 0.01);
      ink = mix(ink, ink * mix(0.26, 1.0, done), in_);
      float un = smoothstep(0.0022, 0.0008, abs(uv.y - r.x - r.y * 0.70 - 0.0016 * sin(uv.x * 40.0 + float(i) * 3.0)));
      c = mix(c, vec3(0.27, 0.43, 0.75), un * in_ * step(uv.x, uBlue[i]) * 0.8 * (0.7 + 0.5 * gr));
    }
    c = mix(c, vec3(0.24, 0.39, 0.72), t.g * 0.72);
    c = mix(c, INK, ink * 0.94);
    float l = dot(N, uSun);
    /* 透光的纸：背着太阳也亮，字从背面透过来 */
    vec3 lightC = mix(vec3(1.0), uGlow * 1.05, 0.5 * uLit);
    float shade = mix(1.0, 0.66 + 0.42 * max(l, 0.0) + uThru * 0.36 * sat(-l) , uLit);
    c *= mix(vec3(1.0), mix(uShade * 1.6 + 0.35, lightC, sat(shade)), uLit) * mix(1.0, 0.72 + 0.42 * sat(shade), uLit);
    float edge = min(min(vUV.x, 1.0 - vUV.x) , min(vUV.y, 1.0 - vUV.y));
    c = mix(c, vec3(0.99, 0.965, 0.91), smoothstep(0.012, 0.0, edge) * 0.5);
    c = mix(c, c * mix(vec3(1.0), uSeaA * 1.2 + 0.18, 0.55), uNight * uLit * 0.8);
    float d = length(uEye - vW);
    c = mix(c, haze(-V), fogAt(d) * uLit * (1.0 - uMap));
    o = vec4(c * uAlpha, uAlpha);
  }`,
);

/* 薄影子：桌上纸和指针的投影，水上船底的暗处 */
def(
  "blot",
  /* glsl */ `
  in vec2 aP; uniform vec4 uAt; uniform vec2 uDir; uniform float uY; out vec2 vP; out vec2 vS;
  void main() { vP = aP; vS = uAt.zw; vec2 q = aP * uAt.zw; q = vec2(q.x * uDir.x - q.y * uDir.y, q.x * uDir.y + q.y * uDir.x); gl_Position = uVP * vec4(bend(vec3(uAt.x + q.x, uY, uAt.y + q.y)), 1.0); }`,
  /* glsl */ `
  in vec2 vP; in vec2 vS; out vec4 o; uniform vec4 uCol; uniform float uSoft, uRound;
  void main() {
    float a;
    if (uRound > 0.5) a = smoothstep(1.0, 1.0 - uSoft, length(vP));
    else { vec2 d = (1.0 - abs(vP)) * vS; a = smoothstep(0.0, uSoft, d.x) * smoothstep(0.0, uSoft, d.y); }
    o = vec4(uCol.rgb * uCol.a * a, uCol.a * a);
  }`,
);

/* ------------------------------------------------------------------ 指针：桌上是光标，下了水是船板 */
def(
  "arrow",
  /* glsl */ `
  in vec3 aP; in vec3 aN; in float aE; uniform mat4 uM; out vec3 vW; out vec3 vN; out float vE; out vec3 vL;
  void main() { vec4 w = uM * vec4(aP, 1.0); vW = w.xyz; vL = aP; vN = mat3(uM) * aN; vE = aE; gl_Position = uVP * vec4(bend(w.xyz), 1.0); }`,
  /* glsl */ `
  in vec3 vW; in vec3 vN; in float vE; in vec3 vL; out vec4 o; uniform vec3 uTint; uniform float uLit, uRim;
  void main() {
    vec3 N = normalize(vN);
    vec3 c = uTint * (0.96 + 0.08 * noise(vL.xz * 0.4).r);
    if (uLit > 0.0) c *= mix(1.0, 0.70 + 0.42 * max(dot(N, uSun), 0.0) + 0.12 * N.y, uLit) * mix(vec3(1.0), uSeaA * 1.1 + 0.25, uNight * 0.6 * uLit);
    float top = step(0.7, N.y);
    c = mix(c, INK, max(1.0 - top, 1.0 - smoothstep(uRim - 0.02, uRim + 0.02, vE)));
    c = mix(c, vec3(1.0, 0.97, 0.90), top * smoothstep(0.03, 0.0, abs(vE - uRim - 0.045)) * 0.55);
    o = vec4(c, 1.0);
  }`,
);

/* 墨线、桅杆、航迹：朝向镜头的细带，屏上不细于几个像素 */
def(
  "line",
  /* glsl */ `
  in vec3 aP; in vec3 aT; in vec2 aS;   // 侧 ±1，沿长
  uniform float uWide, uMinPx, uYoff, uOnSea; uniform vec2 uView; out vec2 vS; out float vD;
  void main() {
    vec3 w = aP; if (uOnSea > 0.5) w.y = seaHeight(w.xz, 1.0) + uYoff;
    vec3 a = bend(w);
    vec4 c = uVP * vec4(a, 1.0), t = uVP * vec4(bend(w + aT * 0.4), 1.0);
    vec2 d = (t.xy / max(t.w, 1e-3) - c.xy / max(c.w, 1e-3)) * uView;
    d = length(d) > 1e-5 ? normalize(d) : vec2(1.0, 0.0);
    float px = max(uWide * uVP[1][1] * uView.y * 0.5 / max(c.w, 0.1), uMinPx);
    /* 镜头平放时横向按透视压扁 */
    c.xy += vec2(-d.y, d.x) * aS.x * px / uView * 2.0 * c.w;
    vS = aS; vD = distance(uEye, w); gl_Position = c; gl_Position.z -= 0.0006 * c.w;
  }`,
  /* glsl */ `
  in vec2 vS; in float vD; out vec4 o; uniform vec4 uCol; uniform vec2 uCut; uniform float uDry, uFlow;
  void main() {
    if (vS.y < uCut.x || vS.y > uCut.y) discard;
    float n = noise(vec2(vS.y * 0.03, vS.x * 0.12)).r;
    float a = uCol.a * smoothstep(1.0, 0.72, abs(vS.x)) * mix(1.0, smoothstep(0.32, 0.5, n), uDry);
    a *= mix(1.0, 0.45 + 0.55 * smoothstep(0.2, 0.9, fract(vS.y * 0.09 - uTime * 1.3)), uFlow);
    a *= 1.0 - fogAt(vD) * (1.0 - uMap);
    o = vec4(uCol.rgb * a, a);
  }`,
  GLSL_WAVES,
);

/* ------------------------------------------------------------------ 船尾两道白浪 */
def(
  "wake",
  /* glsl */ `
  in vec2 aP; in vec2 aN; in vec4 aS;     // 侧 ±1，时刻，船速，急转
  uniform float uNow; out vec3 vS; out float vA; out vec2 vP;
  void main() {
    float age = max(uNow - aS.y, 0.0), v = aS.z;
    float w = 0.30 + (0.42 + 0.045 * v) * pow(age, 0.80);
    vec2 p = aP + aN * aS.x * w;
    vS = vec3(aS.x, age, aS.w); vA = smoothstep(3.0, 9.0, v) * smoothstep(5.2, 0.4, age); vP = p;
    gl_Position = uVP * vec4(bend(vec3(p.x, seaHeight(p, 1.0) + 0.05, p.y)), 1.0);
    gl_Position.z -= 0.0008 * gl_Position.w;
  }`,
  /* glsl */ `
  in vec3 vS; in float vA; in vec2 vP; out vec4 o;
  void main() {
    float s = abs(vS.x), n = noise(vP * 0.16).r, n2 = noise(vP * 0.47).r;
    float thin = mix(0.90, 0.66, smoothstep(0.0, 2.2, vS.y)); float arm = smoothstep(thin - 0.10, thin + 0.04, s + (n - 0.5) * 0.30) * smoothstep(1.0, 0.95, s);
    float mid = smoothstep(0.62, 0.0, s + (n - 0.5) * 0.5) * smoothstep(0.75, 0.0, vS.y);
    float side = vS.x * vS.z;
    float a = (arm * (0.62 + 0.9 * max(side, 0.0)) + mid * 0.8) * smoothstep(0.36, 0.58, n2 + 0.16 * (1.0 - vS.y * 0.5)) * vA;
    o = vec4(uFoam * a, a);
  }`,
  GLSL_WAVES,
);

/* ------------------------------------------------------------------ 岛：一层层剪出来的纸 */
const ISLE = /* glsl */ `
const float LAY = 17.0;
vec2 lean(float i, float seed) { float a = seed * 17.0; return vec2(cos(a), sin(a)) * 0.30 * pow(i / LAY, 1.3); }
float rim(float a, float i, float seed) {
  float u = i / LAY, k = 1.0 - 0.93 * pow(u, 1.18 + 0.5 * seed) - 0.035 * sin(i * 1.7 + seed * 20.0) * step(0.5, i) * (1.0 - u) - 0.07 * smoothstep(0.12, 0.2, u) * (1.0 - u);
  float s = seed * 6.2831853;
  return k * (1.0 + 0.16 * sin(a * 2.0 + s + i * 0.16) + 0.11 * sin(a * 3.0 - s * 1.7 - i * 0.12) + 0.06 * sin(a * 5.0 + s * 3.1 + i * 0.3)
    + 0.030 * sin(a * 11.0 + s * 5.0 + i * 0.9) + 0.016 * sin(a * 23.0 + s * 9.0 + i * 1.3));
}
`;
def(
  "isle",
  /* glsl */ `
  in vec3 aP;                      // 角度、层、0 底边 1 顶边 2 圆心
  in vec4 iA; in vec4 iB;          // xz 半径 高；种子 出生时刻 样式 亮度
  uniform float uNow, uFlip;
  out vec3 vW; out vec3 vL; flat out vec4 vB; flat out vec2 vR; out float vTop; out vec3 vF;
  void main() {
    float a = aP.x, i = aP.y, t = clamp((uNow - iB.y) * 1.25 - i * 0.06, 0.0, 1.0);
    float up = 1.0 - pow(1.0 - t, 3.0) * cos(t * 7.0);
    float r = aP.z > 1.5 ? 0.0 : rim(a, i, iB.x);
    float tall = iB.z > 0.5 && iB.z < 1.5 ? 1.0 + 0.6 * i / LAY : 1.0;
    float y = iA.w * pow((i + (aP.z > 0.5 ? 1.0 : 0.0)) / LAY, 1.35) * tall;
    y = mix(-1.2 - 0.1 * i, y, up);
    if (i < 0.5 && aP.z < 0.5) y = -2.4;
    float ca = cos(a), sa = sin(a);
    vec2 q = iA.xy + (vec2(ca, sa) * r + lean(i, iB.x)) * iA.z;
    vL = vec3(a, i, r); vTop = aP.z > 0.5 ? 1.0 : 0.0; vB = iB; vR = iA.zw;
    vW = vec3(q.x, y, q.y); vF = vec3(vec2(ca, sa) * r, i);
    vec3 b = bend(vW); if (uFlip > 0.5) b.y = -b.y;
    gl_Position = uVP * vec4(b, 1.0);
  }`,
  /* glsl */ `
  in vec3 vW; in vec3 vL; flat in vec4 vB; flat in vec2 vR; in float vTop; in vec3 vF; out vec4 o;
  uniform float uFlip, uTime, uWake; uniform vec4 uLight;  // 校验光：中心 xz、半径、开关
  void main() {
    vec3 X = dFdx(vW), Y = dFdy(vW); vec3 N = normalize(cross(X, Y)); vec3 V = normalize(uEye - vW);
    if (dot(N, V) < 0.0) N = -N;
    float i = floor(vF.z + 0.5), a = atan(vF.y, vF.x), r = length(vF.xy);
    float flat_ = smoothstep(0.75, 0.95, N.y);
    float px = length(fwidth(vW.xz));
    float n = noise(vW.xz * 0.09).r, n2 = noise(vW.xz * 0.6 + vW.y).r;
    float k = i / LAY;
    vec3 lo = mix(uSeaA, PAPER, 0.62), hi = vec3(0.985, 0.955, 0.890);
    float goal = step(1.5, vB.z), lip = 0.0;
    vec3 c = mix(lo, hi, smoothstep(0.0, 0.8, k + (n - 0.5) * 0.25));
    /* 上一层的影子落在这一层上 */
    if (flat_ > 0.5 && i < LAY - 1.0) {
      vec2 off = normalize(uSun.xz + 1e-4) * 0.05;
      vec2 q = vF.xy + off + lean(i, vB.x) - lean(i + 1.0, vB.x); float r1 = rim(atan(q.y, q.x), i + 1.0, vB.x);
      float d = length(q) - r1;
      c = mix(c, c * (uShade * 0.9 + 0.32), 0.75 * smoothstep(0.05, 0.0, d));
      float rr = rim(a, i, vB.x) - r;
      lip = smoothstep(0.022 + px * 0.6 / vR.x, 0.006, rr);
      c = mix(c, vec3(1.0, 0.98, 0.93), lip * 0.8);
      /* 纸上的字 */
      float word = texture(uText, vec2(vW.z, -vW.x) / 15.0 + vB.x).r;
      c = mix(c, uInk, smoothstep(0.3, 0.7, word) * 0.42 * exp(-px * 7.0));
    }
    /* 断面：一叠纸的侧面 */
    float side = 1.0 - flat_;
    float ply = smoothstep(0.35, 0.65, noise(vec2(a * 0.6, vW.y * 1.9)).r);
    c = mix(c, c * mix(vec3(0.62, 0.67, 0.76), vec3(0.88, 0.88, 0.88), ply), side * 0.75);
    float l = max(dot(N, uSun), 0.0);
    c *= mix(uShade * 0.55 + 0.52, mix(vec3(1.05), uGlow * 1.10, 0.35), 0.25 + 0.75 * l);
    /* 吃水线 */
    c = mix(c, uInk, side * smoothstep(0.55, -0.1, vW.y) * 0.55 * (1.0 - uMap));
    /* 夜里别的岛沉进海色，只有它还是一摞暖纸，落日照着的那面最亮 */
    c = mix(c, c * (uSeaA * 1.45 + 0.12), uNight * mix(0.80, 0.52, goal) * (1.0 - vB.w));
    float toSun = 0.5 + 0.5 * dot(normalize(vF.xy + 1e-4), normalize(uSun.xz + 1e-4));
    c += goal * uNight * (1.0 - uMap) * vec3(0.86, 0.52, 0.26) * (0.05 + 0.17 * toSun) * (0.45 + 0.75 * lip * flat_ + 0.5 * l * side);
    if (uMap > 0.002) {
      /* 地图上的陆地：没点亮的是墨蓝的底，光走到哪儿哪儿成了暖纸 */
      float on = vB.w;
      if (uLight.w > 0.5) on = max(on, smoothstep(0.0, -60.0, length(vW.xz - uLight.xy) - uLight.z + (n - 0.5) * 160.0) * step(1.5, vB.z));
      vec3 dim = mix(uSeaA * 0.92 + 0.05, uSeaA * 1.25 + 0.16, k);
      vec3 warm = mix(vec3(0.93, 0.80, 0.60), vec3(0.995, 0.955, 0.86), k);
      float sh = 0.86 + 0.18 * l; 
      vec3 m = mix(dim, warm, on);
      if (i < LAY - 1.0) {
        vec2 q = vF.xy + vec2(0.012, -0.018) + lean(i, vB.x) - lean(i + 1.0, vB.x); float d = length(q) - rim(atan(q.y, q.x), i + 1.0, vB.x);
        m = mix(m, m * 0.72, 0.8 * smoothstep(0.03, 0.0, d));
      }
      float rr = rim(a, i, vB.x) - r;
      m = mix(m, mix(uInk, uFoam, 0.25 + 0.6 * on), smoothstep(px * 1.6 / vR.x, px * 0.6 / vR.x, rr) * 0.6);
      m *= 0.95 + 0.10 * noise(gl_FragCoord.xy / 220.0).r;
      c = mix(c, m * sh, uMap);
    }
    float d = length(uEye - vW);
    c = mix(c, haze(-V), fogAt(d) * (1.0 - uMap));
    if (uFlip > 0.5) { o = vec4(c * 0.55, 0.55) * smoothstep(9.0, 0.0, vW.y - 0.4); return; }
    o = vec4(c, 1.0);
  }`,
  TEXT + ISLE,
);

/* 岛边一圈圈退开的水 */
def(
  "shoal",
  /* glsl */ `
  in vec2 aP; in vec4 iA; in vec4 iB; uniform float uNow; out vec2 vP; out vec2 vQ; flat out vec4 vA; flat out vec4 vB;
  void main() {
    vec2 q = iA.xy + aP * iA.z * 1.75; vP = q; vQ = aP * 1.75; vA = iA; vB = iB;
    gl_Position = uVP * vec4(bend(vec3(q.x, seaHeight(q, 1.0) + 0.06, q.y)), 1.0); gl_Position.z -= 0.0006 * gl_Position.w;
  }`,
  /* glsl */ `
  in vec2 vP; in vec2 vQ; flat in vec4 vA; flat in vec4 vB; out vec4 o; uniform float uNow;
  void main() {
    float d = (length(vQ) - rim(atan(vQ.y, vQ.x), 0.0, vB.x)) * vA.z;
    float n = noise(vP * 0.11).r, n2 = noise(vP * 0.37).r, on = smoothstep(0.0, 0.8, uNow - vB.y);
    float reach = 5.0 * on;
    float sh = smoothstep(2.6, 0.0, d) * 0.42;
    float fo = smoothstep(0.55, 0.15, d + (n2 - 0.5) * 0.9);
    float rg = smoothstep(0.62, 0.90, 0.5 + 0.5 * sin(d * 2.6 - uTime * 1.5 + (n - 0.5) * 5.0)) * smoothstep(reach, 0.2, d) * smoothstep(0.32, 0.6, n2);
    float a = sat(max(fo, rg * 0.8)) * on * (1.0 - fogAt(length(uEye - vec3(vP.x, 0.0, vP.y))));
    sh *= on * (1.0 - a) * (1.0 - fogAt(length(uEye - vec3(vP.x, 0.0, vP.y))));
    o = vec4(uFoam * a + uShade * sh, a + sh) * (1.0 - uMap) * step(-1.5, d);
  }`,
  GLSL_WAVES + ISLE,
);

/* ------------------------------------------------------------------ 桥：指针划过，纸从水里翻起来 */
def(
  "bridge",
  /* glsl */ `
  in vec4 aP; in vec4 aS;            // xyz、出生时刻；沿长、横向 -1..1、墙面高 0..1、面 0 顶 1 侧 2 拱腹
  uniform float uNow, uFlip, uFlat; uniform vec4 uBoat; out vec3 vW; out vec4 vS; out float vG;
  void main() {
    float t = clamp((uNow - aP.w) * 1.15, 0.0, 1.0);
    float up = 1.0 - pow(1.0 - t, 3.0) * cos(t * 6.5);
    vec3 w = aP.xyz; w.y = mix(-1.6, w.y, up); { float k = 1.0 - smoothstep(2.6, 11.0, distance(w.xz, uBoat.xy)); w.y += uBoat.z * k * k * (3.0 - 2.0 * k) * smoothstep(0.0, 0.6, t); }
    if (uFlat > 0.5) { w.xz -= uSun.xz / max(uSun.y, 0.2) * w.y * 0.7; w.y = seaHeight(w.xz, 1.0) + 0.08; }
    vS = aS; vW = w; vG = t; vec3 b = bend(w); if (uFlip > 0.5) b.y = -b.y;
    gl_Position = uVP * vec4(b, 1.0); if (uFlat > 0.5) gl_Position.z -= 0.0007 * gl_Position.w;
  }`,
  /* glsl */ `
  in vec3 vW; in vec4 vS; in float vG; out vec4 o; uniform float uFlat, uFlip, uGold; uniform vec2 uLitTo;
  void main() {
    if (vG < 0.01) discard;
    float d = length(uEye - vW);
    /* 贴着镜头的那一段化成网点，别挡着船 */
    if (d < 11.0 && uFlat < 0.5 && dots(gl_FragCoord.xy, 7.0, 0.5) < 0.72 * (1.0 - smoothstep(4.0, 11.0, d))) discard;
    if (uFlat > 0.5) { float a = 0.34 * vG * (1.0 - fogAt(d)) * (1.0 - uMap) * smoothstep(6.0, 20.0, d); o = vec4(uShade * a, a); return; }
    vec3 V = (uEye - vW) / d, N = normalize(cross(dFdx(vW), dFdy(vW))); if (dot(N, V) < 0.0) N = -N;
    float px = length(fwidth(vW));
    float n = noise(vS.xz * vec2(0.05, 0.4)).r, n2 = noise(vec2(vS.x * 0.4, vW.y * 0.6)).r;
    vec3 c = mix(PAPER, vec3(0.985, 0.955, 0.89), n) * (0.94 + 0.1 * n2);
    if (vS.w < 0.5) {
      float edge = abs(vS.y); c = mix(c, c * 0.80, smoothstep(0.72, 0.80, edge)); c = mix(c, vec3(1.0, 0.98, 0.93), smoothstep(0.90, 0.96, edge));
    } else if (vS.w < 1.5) {
      /* 墙面上还是那一行字 */
      float t = texture(uText, vec2(vS.x / 26.0, 0.008 + (1.0 - vS.z) * 0.060)).r;
      c = mix(c, uInk, smoothstep(0.3, 0.7, t) * 0.70 * exp(-px * 3.0));
      c = mix(c, vec3(1.0, 0.98, 0.93), smoothstep(0.90, 0.97, vS.z));
      float cut = smoothstep(0.14, 0.02, vS.z); c = mix(c, c * 0.78, cut * 0.6);
    } else c *= 0.62;
    float l = max(dot(N, uSun), 0.0);
    c *= mix(uShade * 0.6 + 0.50, mix(vec3(1.05), uGlow * 1.1, 0.35), 0.22 + 0.78 * l);
    c = mix(c, uInk, smoothstep(0.7, -0.2, vW.y) * 0.5);
    /* 深处：纸面翻成墨底，只剩一根根亮线 */
    float ln = max(smoothstep(0.86, 0.96, abs(vS.y)) * step(vS.w, 0.5), max(smoothstep(0.88, 0.97, vS.z), smoothstep(0.10, 0.02, vS.z)) * step(0.5, vS.w));
    float bar = smoothstep(0.42, 0.49, abs(fract(vS.x * 0.55) - 0.5)) * exp(-px * 2.0);
    vec3 deep = mix(uSeaB * 1.1, uSeaA, 0.35 + 0.4 * l) + uFoam * max(ln * 0.85, bar * 0.35);
    c = mix(c, deep, uMath * 0.92);
    c = mix(c, c * (uSeaA * 1.2 + 0.2), uNight * 0.6 * (1.0 - uMath));
    c = mix(c, uGlow, uGold * mix(0.55 * (0.5 + 0.5 * ln), 0.16 + 0.75 * ln, uMath));
    c = mix(c, haze(-V), fogAt(d) * (1.0 - uMap));
    o = vec4(c, 1.0) * (uFlip > 0.5 ? 0.4 : 1.0);
  }`,
  GLSL_WAVES + TEXT,
);

/* ------------------------------------------------------------------ 数学海里的形体：参数曲面，会自己换样子 */
def(
  "form",
  /* glsl */ `
  in vec2 aP; uniform vec4 uAt; uniform vec4 uKind;  // xz 尺寸 出生；样式 相位 种子 转
  uniform float uNow, uFlip; out vec2 vU; out vec3 vW; out float vG;
  vec3 shape(vec2 u) {
    float a = u.x * 6.2831853, b = u.y * 2.0 - 1.0, th = uKind.y;
    if (uKind.x < 0.5) {
      /* 螺旋面与悬链面：同一张皮，边走边互相变形，处处等距 */
      float v = b * 1.6, uu = (u.x * 2.0 - 1.0) * 3.14159 * 1.5; float ct = cos(th), st = sin(th);
      vec3 h = vec3(sinh(v) * sin(uu), uu, -sinh(v) * cos(uu)), k = vec3(cosh(v) * cos(uu), v, cosh(v) * sin(uu));
      vec3 p = ct * h + st * k; return vec3(p.x * 0.42, p.y * 0.42 + 2.0, p.z * 0.42);
    }
    if (uKind.x < 1.5) {
      /* 三叶结 */
      vec3 q = vec3(sin(a) + 2.0 * sin(2.0 * a), cos(a) - 2.0 * cos(2.0 * a), -sin(3.0 * a));
      float a2 = a + 0.01; vec3 q2 = vec3(sin(a2) + 2.0 * sin(2.0 * a2), cos(a2) - 2.0 * cos(2.0 * a2), -sin(3.0 * a2));
      vec3 t = normalize(q2 - q), n = normalize(cross(t, vec3(0.31, 0.2, 0.93))), m = cross(t, n);
      float r = 0.42, w = b * 3.14159; vec3 p = q + (n * cos(w) + m * sin(w)) * r; return vec3(p.x, p.y + 3.2, p.z) * 0.62;
    }
    /* 四维里转着的环面，投下来的影子 */
    float w = b * 3.14159, c = cos(th), s = sin(th);
    vec4 q = vec4(cos(a), sin(a), cos(w), sin(w)) * 0.7071;
    q = vec4(q.x * c - q.w * s, q.y, q.z, q.x * s + q.w * c);
    vec3 p = q.xyz / (1.18 - q.w); return vec3(p.x, p.z + 1.9, p.y) * 1.05;
  }
  void main() {
    vG = clamp((uNow - uAt.w) * 0.7, 0.0, 1.0); float up = 1.0 - pow(1.0 - vG, 3.0);
    vec3 p = shape(aP) * uAt.z; float c = cos(uKind.w), s = sin(uKind.w);
    p = vec3(p.x * c - p.z * s, p.y, p.x * s + p.z * c); p.xz *= 0.3 + 0.7 * up; p.y = mix(-3.0 * uAt.z, p.y, up);
    vU = aP; vW = vec3(uAt.x, 0.0, uAt.y) + p; vec3 b = bend(vW); if (uFlip > 0.5) b.y = -b.y; gl_Position = uVP * vec4(b, 1.0);
  }`,
  /* glsl */ `
  in vec2 vU; in vec3 vW; in float vG; out vec4 o; uniform vec4 uKind; uniform float uSolid;
  void main() {
    vec3 V = uEye - vW; float d = length(V); V /= d;
    vec3 N = normalize(cross(dFdx(vW), dFdy(vW))); if (dot(N, V) < 0.0) N = -N;
    vec2 g = vU * (uKind.x < 0.5 ? vec2(40.0, 14.0) : uKind.x < 1.5 ? vec2(84.0, 8.0) : vec2(36.0, 24.0)), w = fwidth(g);
    vec2 l = smoothstep(vec2(0.5) - 0.03 - w * 1.1, vec2(0.5), abs(fract(g) - 0.5));
    l *= 1.0 - smoothstep(vec2(0.25), vec2(0.7), w);
    float line = max(l.x, l.y * 0.75), rimL = pow(1.0 - sat(dot(N, V)), 3.0);
    vec3 paper = mix(PAPER, uSeaA, 0.25) * (0.60 + 0.5 * max(dot(N, uSun), 0.0));
    paper = mix(paper, uInk, line * 0.55);
    vec3 deep = mix(uSeaB, uSeaA, 0.25 + 0.5 * sat(dot(N, uSun))) + uFoam * (line * 0.72 + rimL * 0.25);
    vec3 c = mix(paper, deep, sat(uMath * 1.2));
    c = mix(c, haze(-V), fogAt(d));
    o = vec4(c, 1.0) * vG;
  }`,
  GLSL_WAVES,
);

/* ------------------------------------------------------------------ 小纸船 */
def(
  "skiff",
  /* glsl */ `
  in vec3 aP; in vec3 aN; in vec4 iA; in vec4 iB;   // xz y 朝向；歪 沉 大小 亮
  out vec3 vW; out vec3 vN; out vec4 vB; out vec3 vL;
  void main() {
    vec3 p = aP * iB.z, n = aN; float c = cos(iB.x), s = sin(iB.x);
    p.xy = mat2(c, s, -s, c) * p.xy; n.xy = mat2(c, s, -s, c) * n.xy;
    float a = iB.y * 1.1; c = cos(a); s = sin(a); p.yz = mat2(c, s, -s, c) * p.yz;
    c = cos(iA.w); s = sin(iA.w); p.xz = mat2(c, s, -s, c) * p.xz; n.xz = mat2(c, s, -s, c) * n.xz;
    vW = vec3(iA.x, iA.z, iA.y) + p; vN = n; vB = iB; vL = aP; gl_Position = uVP * vec4(bend(vW), 1.0);
  }`,
  /* glsl */ `
  in vec3 vW; in vec3 vN; in vec4 vB; in vec3 vL; out vec4 o;
  void main() {
    vec3 N = normalize(cross(dFdx(vW), dFdy(vW))), V = uEye - vW; float d = length(V); V /= d; if (dot(N, V) < 0.0) N = -N;
    vec3 c = vec3(0.985, 0.955, 0.89) * (0.58 + 0.5 * max(dot(N, uSun), 0.0) + 0.12 * N.y);
    c = mix(c, uShade * 1.2, vB.y * 0.75);
    c = mix(c, c * (uSeaA + 0.45), uNight * 0.6);
    c = mix(c, uGlow, vB.w * 0.75);
    c = mix(c, uInk, smoothstep(0.06, 0.0, vL.y) * 0.35);
    c = mix(c, haze(-V), fogAt(d) * 0.8);
    float a = 1.0 - smoothstep(0.55, 1.0, vB.y); o = vec4(c * a, a);
  }`,
);

/* ------------------------------------------------------------------ 水下的字：工具调用、公式、试错 */
def(
  "murk",
  /* glsl */ `
  in vec2 aP; uniform vec4 uAt, uRowUV; uniform vec2 uDir; out vec2 vU; out vec2 vP;
  void main() {
    vec2 q = aP * uAt.zw * 0.5; q = vec2(q.x * uDir.x - q.y * uDir.y, q.x * uDir.y + q.y * uDir.x);
    vec2 p = uAt.xy + q; vP = p; vU = aP * 0.5 + 0.5;
    gl_Position = uVP * vec4(bend(vec3(p.x, seaHeight(p, 1.0) + 0.03, p.y)), 1.0); gl_Position.z -= 0.0005 * gl_Position.w;
  }`,
  /* glsl */ `
  in vec2 vU; in vec2 vP; out vec4 o; uniform vec4 uRowUV, uCol; uniform sampler2D uTex; uniform float uShow, uFrom;
  void main() {
    vec2 g; float h = waves(vP, 1.0, g);
    vec2 n = noise(vP * 0.06 + uTime * vec2(0.013, -0.009)).ra - 0.5;
    vec2 u = vU + g * vec2(0.010, 0.10) + n * vec2(0.012, 0.16);
    float t = texture(uTex, uRowUV.xy + clamp(u, 0.0, 1.0) * uRowUV.zw).r;
    /* 浪头过去才看得清，浪背上又暗下去 */
    float veil = 0.34 + 0.66 * smoothstep(-0.35, 0.55, h + noise(vP * 0.045).r - 0.42);
    float a = t * uCol.a * uShow * veil * smoothstep(0.0, 0.02, uFrom - vU.x);
    a *= 1.0 - fogAt(length(uEye - vec3(vP.x, 0.0, vP.y)));
    o = vec4(uCol.rgb * a, a);
  }`,
  GLSL_WAVES,
);

/* 水面上办公室的倒影：聊天窗口 */
def(
  "ghost",
  /* glsl */ `
  in vec2 aP; uniform vec4 uAt; uniform vec2 uDir; out vec2 vU; out vec2 vP;
  void main() {
    /* 倒影在水面底下立着，和岸上的一样高 */
    vU = aP * 0.5 + 0.5;
    vec3 w = vec3(uAt.x + uDir.x * aP.x * uAt.z * 0.5, -0.1 - vU.y * uAt.w, uAt.y + uDir.y * aP.x * uAt.z * 0.5);
    vec3 d = w - uEye; vP = uEye.xz + d.xz * (uEye.y / max(uEye.y - w.y, 0.1));
    gl_Position = uVP * vec4(w, 1.0);
  }`,
  /* glsl */ `
  in vec2 vU; in vec2 vP; out vec4 o; uniform sampler2D uTex; uniform float uShow, uSmear; uniform vec2 uPush;
  void main() {
    vec2 g; float h = waves(vP, 1.0, g);
    float n = noise(vP * 0.09 + uTime * 0.012).r, n2 = noise(vP * 0.33).r;
    vec2 u = vU + g * vec2(0.018, 0.014) + (n - 0.5) * vec2(0.020, 0.012) - uPush * uSmear * (0.6 + n2);
    if (u.x < 0.0 || u.x > 1.0 || u.y < 0.0 || u.y > 1.0) discard;
    vec4 t = texture(uTex, u);
    float strip = smoothstep(0.02, 0.30, abs(fract(vU.y * 7.0 + n * 0.8 - uTime * 0.05) - 0.5) + 0.22);
    float a = t.a * uShow * strip * smoothstep(uSmear * 1.25 - 0.18, uSmear * 1.25, n2 + 0.02) * 0.90;
    a *= 1.0 - fogAt(length(uEye - vec3(vP.x, 0.0, vP.y))) * 0.6;
    o = vec4(t.rgb * a, a);
  }`,
  GLSL_WAVES,
);

/* 水花与纸屑 */
def(
  "bits",
  /* glsl */ `
  in vec2 aP; in vec4 iA; in vec4 iB; uniform vec3 uRight, uUp; out vec2 vP; out vec4 vB;
  void main() {
    float c = cos(iB.x), s = sin(iB.x); vec2 q = mat2(c, s, -s, c) * (aP * vec2(1.0, 0.62)) * iA.w;
    vP = aP; vB = iB; gl_Position = uVP * vec4(bend(iA.xyz) + uRight * q.x + uUp * q.y, 1.0);
  }`,
  /* glsl */ `
  in vec2 vP; in vec4 vB; out vec4 o;
  void main() { float a = vB.y * step(max(abs(vP.x), abs(vP.y)) + noise(vP * 0.2 + vB.x).r * 0.5, 1.12); vec3 c = mix(uFoam, uGlow, vB.z); o = vec4(c * a, a * (1.0 - vB.w)); }`,
);

/* 光点 */
def(
  "spark",
  /* glsl */ `
  in vec2 aP; uniform vec4 uAt; uniform vec2 uView; uniform float uPx; out vec2 vP;
  void main() { vP = aP; vec4 c = uVP * vec4(bend(uAt.xyz), 1.0); float r = max(uAt.w * uVP[1][1] * uView.y * 0.5 / max(c.w, 0.1), uPx); c.xy += aP * r / uView * 2.0 * c.w; c.z -= 0.002 * c.w; gl_Position = c; }`,
  /* glsl */ `
  in vec2 vP; out vec4 o; uniform vec4 uCol;
  void main() { float r = length(vP); float a = exp(-r * r * 5.0) * 0.75 + smoothstep(0.26, 0.16, r); a *= smoothstep(1.0, 0.7, r) * uCol.a; o = vec4(uCol.rgb * a, a * 0.55); }`,
);

/* 海面上铺出来的一条快水道 */
def(
  "lane",
  /* glsl */ `
  in vec2 aP; in vec2 aN; in vec2 aS; uniform float uHalf; out vec2 vS; out vec2 vP;
  void main() { vec2 p = aP + aN * aS.x * uHalf; vS = aS; vP = p; gl_Position = uVP * vec4(bend(vec3(p.x, seaHeight(p, 1.0) + 0.045, p.y)), 1.0); gl_Position.z -= 0.0007 * gl_Position.w; }`,
  /* glsl */ `
  in vec2 vS; in vec2 vP; out vec4 o; uniform float uShow, uGrow; uniform vec2 uEnd;
  void main() {
    float n = noise(vec2(vS.y * 0.013 - uTime * 0.16, vS.x * 0.16)).r, m = noise(vec2(vS.y * 0.045 - uTime * 0.42, vS.x * 0.42)).r;
    float e = smoothstep(1.0, 0.72, abs(vS.x));
    float a = (0.16 + 0.62 * smoothstep(0.50, 0.66, n * 0.55 + m * 0.45)) * e + smoothstep(0.80, 0.90, abs(vS.x)) * e * 1.6;
    a *= uShow * step(vS.y, uGrow) * smoothstep(uEnd.x, uEnd.x + 9.0, vS.y) * smoothstep(uEnd.y, uEnd.y - 9.0, vS.y);
    a *= 1.0 - fogAt(length(uEye - vec3(vP.x, 0.0, vP.y)));
    vec3 c = mix(uFoam, uGlow, 0.35); o = vec4(c * a, a);
  }`,
  GLSL_WAVES,
);

export const PROGRAMS = P;
export { ZEROS };

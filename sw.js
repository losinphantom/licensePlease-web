/* A/OS Pocket 原子离线壳 Service Worker
   - 按 self.registration.scope 隔离缓存前缀，同源不同子路径部署互不误删；
   - install 阶段强校验 index.html 必须包含本次 ENTRY_ASSETS 全部入口 JS/CSS，不匹配则抛错中止安装，绝不混版入库；
   - 不做 skipWaiting/clients.claim 强制抢占，待旧页自然重载后再激活清理，绝不切断运行中旧页脚本；
   - fetch 运行期严禁把新 HTML 回写进旧版本缓存。 */
const BUILD_TAG = "130b9c15-109o8eo";
const ENTRY_ASSETS = [
  "assets/index-DJMHig3_.js",
  "assets/index-a7yk-WYo.css"
];
const PRECACHE = [
  "./manifest.webmanifest",
  "./pda-icon.svg",
  "./pda-icon-maskable.svg",
  "./apple-touch-icon.png",
  "./assets/index-DJMHig3_.js",
  "./assets/index-a7yk-WYo.css"
];

function scopeHash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

const SCOPE_PREFIX = "aos-pocket-shell-" + scopeHash(self.registration.scope) + "-";
const CACHE_NAME = SCOPE_PREFIX + BUILD_TAG;

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const htmlRes = await fetch("./index.html", { cache: "reload" });
      if (!htmlRes.ok) throw new Error("SW install: failed to fetch index.html");
      const htmlText = await htmlRes.clone().text();
      if (ENTRY_ASSETS.length > 0 && !ENTRY_ASSETS.every((asset) => htmlText.includes(asset))) {
        throw new Error("SW install: stale index.html missing entry assets");
      }
      const cache = await caches.open(CACHE_NAME);
      await cache.put("./index.html", htmlRes.clone());
      await cache.put("./", htmlRes);
      await cache.addAll(PRECACHE);
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith(SCOPE_PREFIX) && k !== CACHE_NAME)
            .map((k) => caches.delete(k)),
        ),
      ),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const isNavOrHtml =
    req.mode === "navigate" ||
    url.pathname.endsWith("/") ||
    /\.html?$/i.test(url.pathname);

  event.respondWith(
    fetch(req)
      .then((res) => {
        const ct = (res.headers.get("content-type") || "").toLowerCase();
        const isHtmlRes = isNavOrHtml || ct.includes("text/html");
        // HTML 与版本化入口包只通过 install 原子切换，运行期严禁将新 HTML 写入旧版本缓存
        if (res && res.ok && res.type === "basic" && !isHtmlRes) {
          const copy = res.clone();
          event.waitUntil(
            caches
              .open(CACHE_NAME)
              .then((cache) => cache.put(req, copy))
              .catch(() => undefined),
          );
        }
        return res;
      })
      .catch(async () => {
        const cache = await caches.open(CACHE_NAME);
        if (req.mode === "navigate") {
          const fallback = (await cache.match("./index.html")) || (await cache.match("./"));
          if (fallback) return fallback;
        }
        const hit = await cache.match(req);
        if (hit) return hit;
        return new Response("Offline", { status: 503, statusText: "Offline" });
      }),
  );
});

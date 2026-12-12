// Service Worker: Spieldateien vorab laden, danach "Netz zuerst, sonst Cache".
const VER = "somnia-v2";
const CORE = [
  "./", "index.html", "game-config.json", "manifest.webmanifest", "assets/style.css",
  "assets/js/app.js", "assets/js/engine.js", "assets/js/store.js", "assets/js/api.js", "assets/js/shared.js", "assets/js/delete.js",
  "assets/icons/icon-192.png", "assets/icons/icon-512.png", "assets/icons/icon-maskable-512.png",
  "impressum.html", "datenschutz.html", "konto-loeschen.html"
];
const API = new URL("api/", self.registration.scope).pathname;

self.addEventListener("install", e => {
  e.waitUntil(caches.open(VER).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VER).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== location.origin || u.pathname.startsWith(API)) return;
  e.respondWith(netFirst(r));
});
async function netFirst(r) {
  const c = await caches.open(VER);
  try {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 4000);
    const res = await fetch(r, { signal: ctl.signal }).finally(() => clearTimeout(t));
    if (res.ok) c.put(r, res.clone());
    return res;
  } catch (err) {
    const hit = await c.match(r, { ignoreSearch: true });
    if (hit) return hit;
    if (r.mode === "navigate") return (await c.match("index.html")) || Response.error();
    return Response.error();
  }
}

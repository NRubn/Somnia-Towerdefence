// Service Worker: Spieldateien vorab laden, danach "Netz zuerst, sonst Cache".
const VER = "somnia-v10";
const MUSIC = "somnia-music";   // Musik wird beim ersten Abspielen gemerkt (höchstens 12 Titel)
const CORE = [
  "./", "index.html", "game-config.json", "manifest.webmanifest", "assets/style.css",
  "assets/js/app.js", "assets/js/engine.js", "assets/js/audio.js", "assets/js/store.js", "assets/js/api.js", "assets/js/shared.js", "assets/js/delete.js",
  "assets/icons/icon-192.png", "assets/icons/icon-512.png", "assets/icons/icon-maskable-512.png",
  "konto-loeschen.html"
];
const OPTIONAL = ["impressum.php", "datenschutz.php"];   // dynamisch erzeugt, Fehler beim Laden sind unkritisch
const API = new URL("api/", self.registration.scope).pathname;
const MUS = new URL("resource/music/", self.registration.scope).pathname;

self.addEventListener("install", e => {
  e.waitUntil(caches.open(VER).then(async c => { await c.addAll(CORE); await Promise.allSettled(OPTIONAL.map(u => c.add(u))) }).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VER && k !== MUSIC).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== location.origin || u.pathname.startsWith(API)) return;
  e.respondWith(u.pathname.startsWith(MUS) ? music(r) : netFirst(r));
});
async function music(r) {
  const c = await caches.open(MUSIC);
  const hit = await c.match(r);
  if (hit) return hit;
  const res = await fetch(r);
  if (res.status === 200) {
    await c.put(r, res.clone());
    const ks = await c.keys();
    for (const k of ks.slice(0, Math.max(0, ks.length - 12))) await c.delete(k);
  }
  return res;
}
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

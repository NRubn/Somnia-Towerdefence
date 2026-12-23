// Ton: Soundeffekte werden per Web Audio erzeugt (keine Dateien, offline sofort da).
// Musik: MP3-Dateien aus resource/music/ (Liste kommt von api/music.php, zuletzt bekannte Liste liegt lokal).
const KEY = "somnia:audio", LISTKEY = "somnia:music";
const DEF = { sfx: true, sfxVol: .7, music: true, musVol: .35, muted: false };
export const prefs = (() => { try { return { ...DEF, ...JSON.parse(localStorage.getItem(KEY)) } } catch (e) { return { ...DEF } } })();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(prefs)) } catch (e) {} };

let ac = null, sfxGain = null, unlocked = false;
function ensure() {
  if (ac) return ac;
  const C = window.AudioContext || window.webkitAudioContext;
  if (!C) return null;
  ac = new C();
  const comp = ac.createDynamicsCompressor();
  sfxGain = ac.createGain();
  sfxGain.connect(comp); comp.connect(ac.destination);
  applyVolumes();
  return ac;
}

/* ---------- Bausteine für Soundeffekte ---------- */
function noiseBuf(a) {
  if (!a._nb) {
    const n = a.sampleRate, b = a.createBuffer(1, n, a.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    a._nb = b;
  }
  return a._nb;
}
function tone(a, out, t, { type = "sine", f0, f1 = f0, dur = .12, peak = .3, att = .004 }) {
  const o = a.createOscillator(), g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + att); g.gain.exponentialRampToValueAtTime(.0001, t + att + dur);
  o.connect(g); g.connect(out); o.start(t); o.stop(t + att + dur + .03);
}
function noise(a, out, t, { dur = .1, peak = .2, type = "bandpass", f0 = 2000, f1 = f0, q = 1 }) {
  const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  s.buffer = noiseBuf(a); f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + .006); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random() * .5); s.stop(t + dur + .03);
}
const notes = (a, out, t, list, step, o) => list.forEach((f, i) => tone(a, out, t + i * step, { f0: f, dur: step * 1.6, ...o }));

export const SOUNDS = {
  click: (a, o, t) => tone(a, o, t, { f0: 1200, f1: 900, dur: .04, peak: .1 }),
  deny: (a, o, t) => tone(a, o, t, { type: "square", f0: 170, f1: 120, dur: .13, peak: .12 }),
  build: (a, o, t) => { tone(a, o, t, { type: "triangle", f0: 380, f1: 560, dur: .08, peak: .25 }); tone(a, o, t + .07, { type: "triangle", f0: 560, f1: 880, dur: .1, peak: .25 }) },
  upgrade: (a, o, t) => notes(a, o, t, [523, 659, 784, 1047], .06, { type: "sine", peak: .25 }),
  sell: (a, o, t) => { tone(a, o, t, { type: "triangle", f0: 1200, dur: .06, peak: .2 }); tone(a, o, t + .06, { type: "triangle", f0: 1700, dur: .12, peak: .2 }) },
  unlock: (a, o, t) => notes(a, o, t, [1047, 1319, 1568, 2093, 2637], .055, { type: "sine", peak: .2 }),
  wave: (a, o, t) => { tone(a, o, t, { type: "sawtooth", f0: 220, f1: 440, dur: .35, peak: .12 }); tone(a, o, t, { type: "square", f0: 330, f1: 660, dur: .3, peak: .06 }) },
  boss: (a, o, t) => { tone(a, o, t, { type: "sawtooth", f0: 90, f1: 45, dur: .9, peak: .3 }); noise(a, o, t, { dur: .6, peak: .25, type: "lowpass", f0: 600, f1: 80 }); tone(a, o, t + .35, { type: "square", f0: 140, f1: 70, dur: .5, peak: .12 }) },
  clear: (a, o, t) => notes(a, o, t, [523, 659, 784, 1047], .09, { type: "square", peak: .1 }),
  shoot_traum: (a, o, t) => tone(a, o, t, { type: "square", f0: 900, f1: 500, dur: .05, peak: .045 }),
  shoot_seele: (a, o, t) => tone(a, o, t, { type: "sine", f0: 500, f1: 900, dur: .09, peak: .08 }),
  shoot_nacht: (a, o, t) => { tone(a, o, t, { type: "sawtooth", f0: 320, f1: 70, dur: .16, peak: .1 }); noise(a, o, t, { dur: .06, peak: .08, f0: 1500 }) },
  shoot_stern: (a, o, t) => { noise(a, o, t, { dur: .18, peak: .1, f0: 400, f1: 1400, q: .8 }); tone(a, o, t, { f0: 200, f1: 80, dur: .18, peak: .1 }) },
  shoot_wind: (a, o, t) => { noise(a, o, t, { dur: .09, peak: .08, type: "highpass", f0: 2500, f1: 5000 }); tone(a, o, t, { type: "triangle", f0: 700, f1: 1000, dur: .08, peak: .06 }) },
  shoot_speer: (a, o, t) => { tone(a, o, t, { type: "sawtooth", f0: 1800, f1: 220, dur: .2, peak: .09 }); noise(a, o, t, { dur: .12, peak: .05, f0: 3000, f1: 800 }) },
  hit: (a, o, t) => noise(a, o, t, { dur: .035, peak: .06, type: "highpass", f0: 3000 }),
  kill: (a, o, t) => { tone(a, o, t, { type: "triangle", f0: 520, f1: 150, dur: .12, peak: .14 }); noise(a, o, t, { dur: .08, peak: .07, f0: 2500 }) },
  killboss: (a, o, t) => { tone(a, o, t, { type: "sawtooth", f0: 300, f1: 40, dur: .6, peak: .22 }); noise(a, o, t, { dur: .5, peak: .2, type: "lowpass", f0: 1500, f1: 100 }) },
  life: (a, o, t) => tone(a, o, t, { type: "sawtooth", f0: 220, f1: 60, dur: .3, peak: .16 }),
  lose: (a, o, t) => notes(a, o, t, [392, 330, 262, 196], .18, { type: "triangle", peak: .16 }),
  win: (a, o, t) => notes(a, o, t, [523, 659, 784, 1047, 784, 1047, 1319], .11, { type: "square", peak: .1 })
};
// Wiederholrate begrenzen, damit viele Türme nicht zu Lärm führen
const MIN_GAP = { shoot_traum: 70, shoot_seele: 70, shoot_nacht: 90, shoot_stern: 90, shoot_wind: 90, shoot_speer: 100, hit: 60, kill: 45, click: 30 };
const LOW = /^(shoot_|hit|kill$)/;
const lastAt = {}; let voices = [];

export function sfx(name) {
  if (!prefs.sfx || prefs.muted || !unlocked) return;
  const a = ensure(); if (!a || a.state !== "running") return;
  const now = performance.now();
  if (MIN_GAP[name] && now - (lastAt[name] || 0) < MIN_GAP[name]) return;
  lastAt[name] = now;
  voices = voices.filter(e => e > a.currentTime);
  if (voices.length > 14 && LOW.test(name)) return;
  const fn = SOUNDS[name]; if (!fn) return;
  try { fn(a, sfxGain, a.currentTime + .005); voices.push(a.currentTime + .4) } catch (e) {}
}

/* ---------- Musik ---------- */
// Kurzes stilles WAV: wird beim ersten Tippen abgespielt, damit iOS/Safari das Audio-Element später frei nutzen lässt
const SILENT = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=";
let tracks = [], el = null, last = null, blobUrl = null, token = 0;
function ensureEl() {
  if (!el) { el = new Audio(); el.addEventListener("ended", () => { if (blobUrl && el.src === blobUrl) nextTrack() }) }
  return el;
}
const trackCbs = [];
const title = f => f.replace(/\.mp3$/i, "").replace(/[_]+/g, " ");
export const getTracks = () => tracks.slice();
export const current = () => (last ? title(last) : "");
export const onTrack = cb => trackCbs.push(cb);
const emit = () => trackCbs.forEach(f => f(current(), tracks.length));

async function loadList() {
  try {
    const r = await fetch("api/music.php");
    const j = await r.json();
    tracks = Array.isArray(j.tracks) ? j.tracks : [];
    try { localStorage.setItem(LISTKEY, JSON.stringify(tracks)) } catch (e) {}
  } catch (e) {
    try { tracks = JSON.parse(localStorage.getItem(LISTKEY)) || [] } catch (e2) { tracks = [] }
  }
  emit();
}

async function fetchTrack(name) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 30000);
  try {
    const r = await fetch("resource/music/" + encodeURIComponent(name), { signal: ctl.signal });
    if (!r.ok) throw new Error("http " + r.status);
    return URL.createObjectURL(await r.blob());
  } finally { clearTimeout(t) }
}

export async function nextTrack() {
  if (!tracks.length) return;
  const my = ++token, tried = new Set();
  while (tried.size < tracks.length) {
    let pool = tracks.filter(t => !tried.has(t) && t !== last);
    if (!pool.length) pool = tracks.filter(t => !tried.has(t));
    const pick = pool[Math.floor(Math.random() * pool.length)];
    tried.add(pick);
    try {
      const url = await fetchTrack(pick);
      if (my !== token) { URL.revokeObjectURL(url); return }
      ensureEl();
      if (blobUrl) URL.revokeObjectURL(blobUrl);
      blobUrl = url; last = pick; el.src = url;
      el.loop = tracks.length === 1;   // nur ein Titel: nahtlos wiederholen (ohne Pause und ohne erneutes Laden)
      applyMusic(); emit();
      return;
    } catch (e) { /* nächsten Titel versuchen (z. B. offline und nicht im Cache) */ }
  }
}

function applyVolumes() {
  if (sfxGain) sfxGain.gain.value = prefs.sfxVol;
  if (el) el.volume = Math.min(1, Math.max(0, prefs.musVol));
}
function applyMusic() {
  applyVolumes();
  const want = prefs.music && !prefs.muted && unlocked && !document.hidden;
  if (want && !blobUrl) { if (tracks.length) nextTrack(); return }
  if (!el) return;
  if (want) { const p = el.play(); if (p && p.catch) p.catch(() => {}) } else el.pause();
}

export const state = () => ({ tracks: tracks.length, current: current(), playing: !!el && !el.paused && el.src === blobUrl, time: el ? el.currentTime : 0, volume: el ? el.volume : null });
export function setPref(k, v) { prefs[k] = v; save(); applyMusic() }

/** Beim ersten Tippen/Klicken aufrufen (Browser erlauben Ton erst nach einer Nutzeraktion). */
export function unlock() {
  if (unlocked) return;
  unlocked = true;
  const a = ensure(); if (a && a.state === "suspended") a.resume().catch(() => {});
  try { ensureEl().src = SILENT; const p = el.play(); if (p && p.catch) p.catch(() => {}) } catch (e) {}
  applyMusic();
}
export function init() {
  loadList().then(applyMusic);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { if (ac && ac.state === "running") ac.suspend().catch(() => {}) }
    else if (unlocked && ac && ac.state === "suspended") ac.resume().catch(() => {});
    applyMusic();
  });
}

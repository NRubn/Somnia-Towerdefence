// Spiel-Engine (Canvas). Kennt weder Server noch Konto: Ergebnisse gehen über hooks.onEnd.
import { sfx, prefs, setPref } from "./audio.js";
const GW = 16, GH = 11, UP = [45, 75, 130];

const TW = {
  traum: { n: "Traumfänger", c: 50, d: 12, r: 2, f: 700, col: "#4da6ff", pc: "#87c4ff", t: "Schnell und zuverlässig" },
  seele: { n: "Seelenlicht", c: 80, d: 18, r: 1.7, f: 1000, col: "#40e0d0", pc: "#7ef0e6", slow: .4, t: "Verlangsamt Gegner für 1,5 s" },
  nacht: { n: "Nachtschatten", c: 120, d: 45, r: 2.7, f: 1400, col: "#a855f7", pc: "#d8b4fe", t: "Scharfschütze, hoher Schaden" },
  stern: { n: "Sternenregen", c: 150, d: 25, r: 1.8, f: 1200, col: "#fb923c", pc: "#fed7aa", aoe: 1, t: "Flächenschaden um das Ziel" },
  // Windrose: feuert gleichzeitig in 8 Richtungen (ab Stufe 2: 16), Geschosse fliegen nur r Felder weit
  wind: { n: "Windrose", c: 110, d: 11, r: 1.5, f: 900, col: "#34d399", pc: "#a7f3d0", kind: "radial", t: "8 Richtungen, ab Stufe 2: 16" },
  // Lichtspeer: Durchschlag nur waagerecht/senkrecht bis zum Spielfeldrand, jeder Gegner in der Linie wird einmal getroffen
  speer: { n: "Lichtspeer", c: 140, d: 20, r: 0, w: .38, f: 1500, col: "#f472b6", pc: "#fbcfe8", kind: "beam", t: "Durchschlag auf Geraden" }
};
const KEYS = Object.keys(TW);
const EN = {
  laeufer: { hp: 35, sp: 1.4, col: "#94a3b8", sz: .21, g: 6 },
  alptraum: { hp: 80, sp: .9, col: "#f43f5e", sz: .25, g: 10 },
  koloss: { hp: 200, sp: .5, col: "#eab308", sz: .35, g: 18 },
  phasen: { hp: 60, sp: 1.1, col: "#22d3ee", sz: .23, g: 12 }
};

function rng(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
function randomPath(seed) {
  const r = rng(seed), ri = (a, b) => a + Math.floor(r() * (b - a + 1));
  let x = 0, y = ri(2, 8); const p = [[-.5, y + .5]];
  while (x < 12) {
    x = Math.min(x + ri(2, 4), 14); p.push([x + .5, y + .5]);
    if (x >= 12) break;
    let ny; do { ny = ri(1, 9) } while (Math.abs(ny - y) < 2);
    p.push([x + .5, ny + .5]); y = ny;
  }
  p.push([16.5, y + .5]); return p;
}
/** Alle Gitterzellen, über die ein Pfad läuft ("x,y"). */
function cellsOf(pts) {
  const s = new Set();
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    for (let x = Math.floor(Math.min(a[0], b[0])); x <= Math.floor(Math.max(a[0], b[0])); x++)
      for (let y = Math.floor(Math.min(a[1], b[1])); y <= Math.floor(Math.max(a[1], b[1])); y++) s.add(x + "," + y);
  }
  return s;
}
/**
 * Zufallslevel: je nach Startwert 1 oder 2 Lanes. Die zweite läuft von rechts nach links (und ist ggf. gespiegelt).
 * Es werden mehrere Kandidaten erzeugt, gewählt wird der, dessen Lane am wenigsten an der ersten klebt,
 * damit keine zusammengeschmolzenen Korridore entstehen.
 */
function randomLanes(seed) {
  const a = randomPath(seed);
  if (rng(seed ^ 0x9e3779b9)() < .4) return [a];
  const ca = cellsOf(a), near = new Set();
  for (const c of ca) { const [x, y] = c.split(",").map(Number); for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) near.add((x + dx) + "," + (y + dy)) }
  let best = null, bestScore = Infinity;
  for (let k = 0; k < 150 && bestScore > 2; k++) {
    const b = randomPath(seed + 101 + k * 13).map(p => [16 - p[0], k % 2 ? 11 - p[1] : p[1]]);
    let score = 0; for (const c of cellsOf(b)) if (near.has(c)) score++;
    if (score < bestScore) { best = b; bestScore = score }
  }
  return [a, best];
}
function genWave(w, mul) {
  const n = Math.round((8 + (w - 1) * 2) * mul), q = [];
  for (let i = 0; i < n; i++) {
    const r = Math.random(); let k = "laeufer";
    if (w >= 7) k = r < .3 ? "laeufer" : r < .6 ? "alptraum" : r < .8 ? "phasen" : "koloss";
    else if (w >= 5) k = r < .5 ? "laeufer" : r < .8 ? "alptraum" : "phasen";
    else if (w >= 3) k = r < .3 ? "alptraum" : "laeufer";
    q.push(k);
  }
  if (w % 5 === 0) q[q.length - 1] = w >= 7 ? "koloss" : w >= 5 ? "alptraum" : "laeufer";
  return q;
}

/**
 * C = { level:{id,name,waves,hpMul,countMul,paths:[[…],…]|null}, seed, unlocked:[...] }
 * hooks = { onEnd(result)->{lines:[]}|Promise, onAgain(), onMenu() }
 * Liefert eine destroy()-Funktion.
 */
export function startGame(C, hooks) {
  const $ = s => document.querySelector(s);
  const MAXW = C.level.waves, OPEN = new Set(C.unlocked);
  const offs = [];
  const on = (t, ev, fn, o) => { t.addEventListener(ev, fn, o); offs.push(() => t.removeEventListener(ev, fn, o)) };

  /* ---------- Pfade (Lanes laufen gleichzeitig) ---------- */
  const PATH = new Set();
  function buildLane(pts) {
    const seg = []; let tot = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      seg.push({ a, b, l, s: tot }); tot += l;
    }
    for (const c of cellsOf(pts)) PATH.add(c);
    return { pts, seg, tot };
  }
  const LANES = (C.level.paths || randomLanes(C.seed)).map(buildLane);
  // Mehr Gegner pro Welle, wenn mehrere Lanes laufen (beim Zufallslevel nur bei 2 Lanes)
  const COUNT_MUL = C.level.paths ? (C.level.countMul || 1) : (LANES.length > 1 ? (C.level.countMul || 1.4) : 1);
  function posAt(L, d) {
    for (const s of L.seg) if (d <= s.s + s.l) { const t = (d - s.s) / s.l; return [s.a[0] + (s.b[0] - s.a[0]) * t, s.a[1] + (s.b[1] - s.a[1]) * t] }
    return L.pts[L.pts.length - 1];
  }

  /* ---------- Zustand ---------- */
  let G, sel = null, pick = null, hover = null, armed = null, hinted = false, paused = false, speed = 1, dirty = true, toastT = 0, ended = false, dead = false;
  G = { gold: 130, lives: 20, wave: 1, score: 0, real: 0, running: false, state: "idle", time: 0, queue: [], spawnT: 0, autoT: 0, boss: false, id: 1, enemies: [], towers: [], proj: [], shots: [], parts: [] };

  const stage = $("#stage");
  stage.innerHTML = '<canvas id="cv"></canvas><div id="toast"></div><div id="ov"><div id="ovc"></div></div>';
  $("#g-level").textContent = C.level.name;

  function toast(t) {
    const el = $("#toast"); if (!el) return;
    el.textContent = t; el.classList.add("on");
    clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove("on"), 1800);
  }
  function burst(x, y, c, n, sp) {
    for (let i = 0; i < n; i++) G.parts.push({ x, y, vx: (Math.random() - .5) * sp, vy: (Math.random() - .5) * sp, l: 400, m: 400, c, s: .02 + Math.random() * .03 });
    if (G.parts.length > 300) G.parts.splice(0, G.parts.length - 300);
  }
  function stat(t) {
    const d = TW[t.type], k = t.lvl - 1;
    t.dmg = d.d * Math.pow(1.35, k); t.range = d.r * Math.pow(1.15, k); t.rate = d.f * Math.pow(.85, k);
    t.aoe = d.aoe ? d.aoe * (1 + .15 * k) : 0; t.slow = d.slow ? Math.min(.7, d.slow + .08 * k) : 0;
    t.dirs = d.kind === "radial" ? (t.lvl >= 2 ? 16 : 8) : 0;
    t.w = d.w ? d.w * Math.pow(1.1, k) : 0;
  }
  function place(x, y) {
    if (x < 0 || y < 0 || x >= GW || y >= GH) return;
    if (PATH.has(x + "," + y)) { sfx("deny"); return toast("Der Pfad ist blockiert") }
    if (G.towers.some(t => t.x === x && t.y === y)) { sfx("deny"); return toast("Feld besetzt") }
    const d = TW[pick];
    if (G.gold < d.c) { sfx("deny"); return toast("Nicht genug Gold") }
    const t = { id: G.id++, x, y, type: pick, lvl: 1, cd: 0, spent: d.c }; stat(t);
    G.towers.push(t); G.gold -= d.c; burst(x + .5, y + .5, d.col, 12, 4); sfx("build"); dirty = true;
  }
  function upgrade() {
    const t = G.towers.find(t => t.id === sel); if (!t) return;
    if (t.lvl >= 4) { sfx("deny"); return toast("Maximale Stufe") }
    const c = UP[t.lvl - 1]; if (G.gold < c) { sfx("deny"); return toast("Nicht genug Gold") }
    G.gold -= c; t.spent += c; t.lvl++; stat(t); sfx("upgrade"); toast("Stufe " + t.lvl); dirty = true;
  }
  function sell() {
    const t = G.towers.find(t => t.id === sel); if (!t) return;
    const g = Math.floor(t.spent * .7); G.gold += g; G.towers = G.towers.filter(x => x !== t); sel = null; sfx("sell"); toast("+" + g + " Gold"); dirty = true;
  }
  function startWave() {
    if (G.running || G.state === "over" || G.state === "won") return;
    G.queue = genWave(G.wave, COUNT_MUL); G.boss = G.wave % 5 === 0; G.spawnT = 650; G.running = true; G.state = "playing"; dirty = true;
    sfx(G.boss ? "boss" : "wave");
  }
  function spawn(lane) {
    const L = LANES[lane], k = G.queue.shift(), d = EN[k], boss = G.boss && G.queue.length === 0;
    const hp = d.hp * (1 + G.wave * .18) * C.level.hpMul * (boss ? 3 : 1);
    G.enemies.push({ id: G.id++, k, lane, tot: L.tot, d: 0, x: L.pts[0][0], y: L.pts[0][1], hp, max: hp, sp: d.sp, g: d.g * (boss ? 2 : 1), col: d.col, sz: d.sz * (boss ? 1.6 : 1), boss, slowUntil: 0, slowF: 1, inv: false, dead: false });
  }
  function kill(e) {
    e.dead = true; G.gold += e.g; G.score += (e.boss ? 100 : 20) + Math.floor(e.max); burst(e.x, e.y, e.col, 14, 5); sfx(e.boss ? "killboss" : "kill"); dirty = true;
  }
  function dmgEnemy(e, dmg, col) {
    e.hp -= dmg; burst(e.x, e.y, col, 6, 4);
    if (e.hp <= 0 && !e.dead) kill(e); else sfx("hit");
  }
  // Abstand eines Punktes zur Strecke (x1,y1)-(x2,y2) und Lage t (0..1) des nächsten Punktes
  function segHit(x1, y1, x2, y2, cx, cy) {
    const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy;
    let t = l2 ? ((cx - x1) * dx + (cy - y1) * dy) / l2 : 0; t = Math.max(0, Math.min(1, t));
    return { t, d: Math.hypot(x1 + dx * t - cx, y1 + dy * t - cy) };
  }
  function hit(p) {
    const list = p.aoe ? G.enemies.filter(e => !e.dead && Math.hypot(e.x - p.tg.x, e.y - p.tg.y) <= p.aoe) : [p.tg];
    for (const e of list) {
      e.hp -= p.dmg; if (p.slow) { e.slowUntil = G.time + 1500; e.slowF = 1 - p.slow }
      burst(e.x, e.y, p.col, 6, 4);
      if (e.hp <= 0 && !e.dead) kill(e); else sfx("hit");
    }
  }
  function update(s) {
    const ms = s * 1000; G.time += ms; G.real += s;
    if (!G.running && G.state === "playing" && $("#auto").checked) { G.autoT += ms; if (G.autoT >= 1500) { G.autoT = 0; startWave() } }
    else G.autoT = 0;
    if (G.queue.length) { G.spawnT += ms; if (G.spawnT >= 650) { G.spawnT = 0; for (let l = 0; l < LANES.length && G.queue.length; l++) spawn(l) } }
    for (const e of G.enemies) {
      if (e.dead) continue;
      if (e.k === "phasen") e.inv = ((G.time + e.id * 370) % 2000) < 800;
      e.d += e.sp * (G.time < e.slowUntil ? e.slowF : 1) * s;
      if (e.d >= e.tot) { e.dead = true; G.lives -= e.boss ? 3 : 1; sfx("life"); dirty = true; if (G.lives <= 0) { G.lives = 0; endGame(false); return } continue }
      const p = posAt(LANES[e.lane], e.d); e.x = p[0]; e.y = p[1];
    }
    for (const t of G.towers) {
      t.cd -= ms; if (t.cd > 0) continue;
      const cx = t.x + .5, cy = t.y + .5; let best = null;
      const kind = TW[t.type].kind;
      if (kind === "radial") {
        // Salve in alle Richtungen, sobald ein Gegner in Reichweite ist
        let near = false;
        for (const e of G.enemies) if (!e.dead && !e.inv && Math.hypot(e.x - cx, e.y - cy) <= t.range + e.sz) { near = true; break }
        if (near) {
          sfx("shoot_wind");
          for (let i = 0; i < t.dirs; i++) { const an = i * 2 * Math.PI / t.dirs; G.shots.push({ x: cx, y: cy, vx: Math.cos(an) * 6, vy: Math.sin(an) * 6, dmg: t.dmg, col: TW[t.type].pc, rad: .07, left: t.range, pierce: false }) }
          t.cd = t.rate;
        }
        continue;
      }
      if (kind === "beam") {
        // Richtung (links/rechts/oben/unten) mit den meisten Gegnern in der Linie
        let dir = null, bestScore = 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          let cnt = 0, prog = 0;
          for (const e of G.enemies) {
            if (e.dead || e.inv) continue;
            const rx = e.x - cx, ry = e.y - cy, along = rx * dx + ry * dy, perp = Math.abs(rx * dy - ry * dx);
            if (along > .2 && perp <= t.w + e.sz) { cnt++; prog += e.d / e.tot }
          }
          const sc = cnt * 10 + (cnt ? prog / cnt : 0);
          if (cnt > 0 && sc > bestScore) { bestScore = sc; dir = [dx, dy] }
        }
        if (dir) {
          sfx("shoot_speer");
          G.shots.push({ x: cx, y: cy, vx: dir[0] * 16, vy: dir[1] * 16, dmg: t.dmg, col: TW[t.type].pc, rad: t.w, pierce: true, hit: new Set() });
          t.cd = t.rate;
        }
        continue;
      }
      for (const e of G.enemies) {
        if (e.dead || e.inv || Math.hypot(e.x - cx, e.y - cy) > t.range) continue;
        if (!best || e.d / e.tot > best.d / best.tot) best = e;
      }
      if (best) { sfx("shoot_" + t.type); G.proj.push({ x: cx, y: cy, tg: best, dmg: t.dmg, aoe: t.aoe, slow: t.slow, col: TW[t.type].pc }); t.cd = t.rate }
    }
    for (let i = G.proj.length - 1; i >= 0; i--) {
      const p = G.proj[i];
      if (p.tg.dead) { G.proj.splice(i, 1); continue }
      const dx = p.tg.x - p.x, dy = p.tg.y - p.y, dist = Math.hypot(dx, dy), step = 7 * s;
      if (dist <= Math.max(.15, step)) { hit(p); G.proj.splice(i, 1) }
      else { p.x += dx / dist * step; p.y += dy / dist * step }
    }
    for (let i = G.shots.length - 1; i >= 0; i--) {
      const b = G.shots[i], nx = b.x + b.vx * s, ny = b.y + b.vy * s;
      let gone = false;
      const cand = [];
      for (const e of G.enemies) {
        if (e.dead || e.inv || (b.hit && b.hit.has(e.id))) continue;
        const h = segHit(b.x, b.y, nx, ny, e.x, e.y);
        if (h.d <= b.rad + e.sz) cand.push([h.t, e]);
      }
      cand.sort((p, q) => p[0] - q[0]);
      for (const [, e] of cand) { dmgEnemy(e, b.dmg, b.col); if (b.pierce) b.hit.add(e.id); else { gone = true; break } }
      b.x = nx; b.y = ny;
      if (!gone) {
        if (b.left !== undefined) { b.left -= Math.hypot(b.vx, b.vy) * s; if (b.left <= 0) gone = true }
        if (b.x < -2 || b.x > GW + 2 || b.y < -2 || b.y > GH + 2) gone = true;
      }
      if (gone) G.shots.splice(i, 1);
    }
    for (let i = G.parts.length - 1; i >= 0; i--) {
      const p = G.parts[i]; p.x += p.vx * s; p.y += p.vy * s; p.l -= ms; if (p.l <= 0) G.parts.splice(i, 1);
    }
    G.enemies = G.enemies.filter(e => !e.dead);
    if (G.running && G.state === "playing" && !G.queue.length && !G.enemies.length) {
      G.running = false; const done = G.wave;
      G.score += 100; G.gold += 25 + Math.floor((done + 1) * 1.5); dirty = true;
      if (done < MAXW) sfx("clear");
      if (done >= MAXW) { endGame(true); return }
      G.wave++; toast("Welle " + done + " geschafft");
      if (G.wave % 5 === 0) setTimeout(() => { if (!dead) toast("Bosswelle " + G.wave + " kommt") }, 1900);
    }
  }

  /* ---------- Ende ---------- */
  const result = won => ({ wave: Math.min(G.wave, MAXW), score: G.score, won, secs: Math.round(G.real) });
  function finishOnce(won) {
    if (ended) return Promise.resolve(null);
    ended = true;
    return Promise.resolve(hooks.onEnd(result(won)));
  }
  async function endGame(win) {
    G.state = win ? "won" : "over"; G.running = false; dirty = true;
    sfx(win ? "win" : "lose");
    const title = win ? "Somnia gerettet" : "Der Traum ist zerbrochen";
    $("#ovc").innerHTML = "<h2>" + title + "</h2><p>Speichere…</p>";
    $("#ov").classList.add("on");
    const info = await finishOnce(win);
    if (dead) return;
    const lines = info && info.lines ? info.lines.map(l => "<p>" + l + "</p>").join("") : "";
    $("#ovc").innerHTML = "<h2>" + title + "</h2><p>Welle " + Math.min(G.wave, MAXW) + " · Score " + G.score + "</p>" + lines
      + "<div class='row'><button class='btn pri' id='again'>Nochmal</button><button class='btn' id='tomenu'>Menü</button></div>";
    $("#again").onclick = () => hooks.onAgain();
    $("#tomenu").onclick = () => hooks.onMenu();
  }

  /* ---------- Rendering ---------- */
  const cv = $("#cv"), ctx = cv.getContext("2d");
  let W = 0, H = 0, dpr = 1, cell = 1, ox = 0, oy = 0, bg = null;
  const stars = Array.from({ length: 60 }, () => ({ x: Math.random(), y: Math.random(), r: Math.random() * 1.2 + .3 }));
  function buildBg() {
    bg = document.createElement("canvas"); bg.width = cv.width; bg.height = cv.height;
    const b = bg.getContext("2d"); b.scale(dpr, dpr);
    b.fillStyle = "#0a0a14"; b.fillRect(0, 0, W, H);
    b.fillStyle = "#ffffff99";
    for (const s of stars) { b.globalAlpha = .2 + s.r * .25; b.beginPath(); b.arc(s.x * W, s.y * H, s.r, 0, 7); b.fill() }
    b.globalAlpha = 1; b.translate(ox, oy); b.scale(cell, cell);
    b.strokeStyle = "#ffffff0a"; b.lineWidth = 1 / cell;
    for (let i = 0; i <= GW; i++) { b.beginPath(); b.moveTo(i, 0); b.lineTo(i, GH); b.stroke() }
    for (let i = 0; i <= GH; i++) { b.beginPath(); b.moveTo(0, i); b.lineTo(GW, i); b.stroke() }
    b.save(); b.beginPath(); b.rect(0, 0, GW, GH); b.clip();
    b.lineJoin = "miter"; b.lineCap = "butt";
    const line = (w, c) => { b.strokeStyle = c; b.lineWidth = w; for (const L of LANES) { b.beginPath(); L.pts.forEach((p, i) => i ? b.lineTo(p[0], p[1]) : b.moveTo(p[0], p[1])); b.stroke() } };
    line(1.05, "#6366f133"); line(.85, "#151530"); line(.78, "#24245a");
    b.restore();
  }
  function resize() {
    if (dead) return;
    const r = stage.getBoundingClientRect(); W = r.width; H = r.height; dpr = window.devicePixelRatio || 1;
    if (!W || !H) { requestAnimationFrame(resize); return }
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    cell = Math.min(W / GW, H / GH); ox = (W - cell * GW) / 2; oy = (H - cell * GH) / 2; buildBg();
  }
  const ro = new ResizeObserver(resize); ro.observe(stage);

  const circle = (x, y, r, fill) => { ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill() };
  function rangeRing(x, y, r, col, a) {
    ctx.save(); ctx.setLineDash([.12, .16]); ctx.strokeStyle = col; ctx.globalAlpha = a; ctx.lineWidth = .03;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke(); ctx.globalAlpha = a * .12; ctx.fillStyle = col; ctx.fill(); ctx.restore();
  }
  // Kennzeichen je Turmtyp: Windrose = Zacken (8 bzw. 16), Lichtspeer = vier Pfeile
  function decor(x, y, type, lvl) {
    const k = TW[type].kind;
    ctx.save(); ctx.strokeStyle = "#fff"; ctx.fillStyle = "#fff"; ctx.globalAlpha = .8;
    if (k === "radial") {
      const n = lvl >= 2 ? 16 : 8; ctx.lineWidth = .03;
      for (let i = 0; i < n; i++) { const a = i * 2 * Math.PI / n; ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * .34, y + Math.sin(a) * .34); ctx.lineTo(x + Math.cos(a) * .45, y + Math.sin(a) * .45); ctx.stroke() }
    } else if (k === "beam") {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { ctx.beginPath(); ctx.moveTo(x + dx * .47, y + dy * .47); ctx.lineTo(x + dx * .33 - dy * .08, y + dy * .33 + dx * .08); ctx.lineTo(x + dx * .33 + dy * .08, y + dy * .33 - dx * .08); ctx.closePath(); ctx.fill() }
    }
    ctx.restore();
  }
  // Reichweite: Kreis, beim Lichtspeer die vier Linien bis zum Rand
  function rangeFor(x, y, type, range, w, a) {
    const d = TW[type];
    if (d.kind === "beam") {
      ctx.save(); ctx.fillStyle = d.col; ctx.globalAlpha = a * .18; ctx.fillRect(0, y - w, GW, w * 2); ctx.fillRect(x - w, 0, w * 2, GH);
      ctx.globalAlpha = a; ctx.setLineDash([.12, .16]); ctx.strokeStyle = d.col; ctx.lineWidth = .03;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(GW, y); ctx.moveTo(x, 0); ctx.lineTo(x, GH); ctx.stroke(); ctx.restore();
    } else rangeRing(x, y, range, d.col, a);
  }
  function towerShape(x, y, col, a) {
    ctx.save(); ctx.globalAlpha = a; ctx.shadowColor = col; ctx.shadowBlur = 12; circle(x, y, .32, col); ctx.restore();
    ctx.save(); ctx.globalAlpha = a; circle(x, y, .22, "#0f172a"); circle(x, y, .14, col); ctx.restore();
  }
  function draw() {
    if (!bg || !W) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    ctx.drawImage(bg, 0, 0, W, H);
    ctx.translate(ox, oy); ctx.scale(cell, cell);
    const st = G.towers.find(t => t.id === sel);
    if (st) rangeFor(st.x + .5, st.y + .5, st.type, st.range, st.w, .5);
    if (hover && pick && hover.x >= 0 && hover.y >= 0 && hover.x < GW && hover.y < GH) {
      const ok = !PATH.has(hover.x + "," + hover.y) && !G.towers.some(t => t.x === hover.x && t.y === hover.y);
      ctx.fillStyle = ok ? "#22c55e2e" : "#ef44443a"; ctx.fillRect(hover.x + .02, hover.y + .02, .96, .96);
      if (ok) { rangeFor(hover.x + .5, hover.y + .5, pick, TW[pick].r, TW[pick].w || 0, .45); towerShape(hover.x + .5, hover.y + .5, TW[pick].col, .65); decor(hover.x + .5, hover.y + .5, pick, 1) }
    }
    for (const t of G.towers) {
      const x = t.x + .5, y = t.y + .5; towerShape(x, y, TW[t.type].col, 1); decor(x, y, t.type, t.lvl);
      ctx.fillStyle = "#fff"; for (let i = 0; i < t.lvl; i++) { ctx.beginPath(); ctx.arc(x - (t.lvl - 1) * .07 + i * .14, y + .4, .04, 0, 7); ctx.fill() }
      if (t.id === sel) { ctx.strokeStyle = "#fff"; ctx.lineWidth = .04; ctx.beginPath(); ctx.arc(x, y, .44, 0, 7); ctx.stroke() }
    }
    for (const e of G.enemies) {
      ctx.globalAlpha = e.inv ? .18 : 1;
      if (e.boss) { ctx.save(); ctx.shadowColor = "#facc15"; ctx.shadowBlur = 14; circle(e.x, e.y, e.sz + .04, "#facc15"); ctx.restore() }
      circle(e.x, e.y, e.sz * 1.45, e.col + "30"); circle(e.x, e.y, e.sz, e.col); circle(e.x, e.y, e.sz * .6, "#0a0a14"); circle(e.x, e.y, e.sz * .35, e.col);
      if (G.time < e.slowUntil) { ctx.strokeStyle = "#38bdf8"; ctx.lineWidth = .04; ctx.beginPath(); ctx.arc(e.x, e.y, e.sz + .08, 0, 7); ctx.stroke() }
      ctx.globalAlpha = 1;
      const f = Math.max(0, e.hp / e.max), bw = .5;
      ctx.fillStyle = "#0009"; ctx.fillRect(e.x - bw / 2, e.y - e.sz - .17, bw, .07);
      ctx.fillStyle = f > .5 ? "#22c55e" : f > .25 ? "#eab308" : "#ef4444"; ctx.fillRect(e.x - bw / 2, e.y - e.sz - .17, bw * f, .07);
    }
    for (const p of G.proj) { circle(p.x, p.y, .14, p.col + "55"); circle(p.x, p.y, .07, p.col) }
    for (const b of G.shots) {
      if (b.pierce) {
        const sp = Math.hypot(b.vx, b.vy), ux = b.vx / sp, uy = b.vy / sp;
        ctx.save(); ctx.strokeStyle = b.col; ctx.shadowColor = b.col; ctx.shadowBlur = 10; ctx.lineWidth = .12; ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(b.x - ux * 1.1, b.y - uy * 1.1); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.restore();
      } else { circle(b.x, b.y, .11, b.col + "66"); circle(b.x, b.y, .055, b.col) }
    }
    for (const p of G.parts) { ctx.globalAlpha = Math.max(0, p.l / p.m); circle(p.x, p.y, p.s, p.c) }
    ctx.globalAlpha = 1;
  }

  /* ---------- UI ---------- */
  let hudKey = "";
  function hud() {
    const k = [G.lives, G.gold, G.wave, G.score, G.running, G.state, sel, pick, paused, speed, G.towers.length].join("|");
    if (k === hudKey && !dirty) return; hudKey = k; dirty = false;
    $("#lives").textContent = G.lives; $("#gold").textContent = G.gold;
    $("#wave").textContent = Math.min(G.wave, MAXW) + "/" + MAXW; $("#score").textContent = G.score;
    const sb = $("#start"); sb.disabled = G.running || G.state === "over" || G.state === "won";
    sb.textContent = G.running ? "Welle läuft" : G.wave === 1 && G.state === "idle" ? "Spiel starten" : "Welle " + G.wave + " starten";
    $("#speed").textContent = speed + "x"; $("#pause").textContent = paused ? "Fortsetzen" : "Pause";
    document.querySelectorAll(".tw").forEach(b => {
      b.classList.toggle("sel", b.dataset.t === pick); b.classList.toggle("poor", G.gold < TW[b.dataset.t].c);
    });
    const t = G.towers.find(t => t.id === sel), p = $("#panel");
    if (!t) { p.innerHTML = "<h2>Kein Turm gewählt</h2><div class='keys'>Wähle oben einen Turm und tippe auf ein freies Feld. Tippe auf einen gebauten Turm für Upgrade und Verkauf.</div>"; return }
    const d = TW[t.type], max = t.lvl >= 4, cost = UP[t.lvl - 1];
    p.innerHTML = "<h2>" + d.n + " · Stufe " + t.lvl + "</h2>"
      + "<div class='grid3'><div>Schaden<b>" + t.dmg.toFixed(1) + "</b></div><div>Reichweite<b>" + (d.kind === "beam" ? "Linie" : t.range.toFixed(1)) + "</b></div><div>Feuerrate<b>" + Math.round(t.rate) + " ms</b></div></div>"
      + (t.aoe ? "<div class='keys'>Explosionsradius " + t.aoe.toFixed(1) + " Felder</div>" : "")
      + (t.slow ? "<div class='keys'>Verlangsamt um " + Math.round(t.slow * 100) + " %</div>" : "")
      + (t.dirs ? "<div class='keys'>Schießt in " + t.dirs + " Richtungen" + (t.lvl < 2 ? " (ab Stufe 2: 16)" : "") + "</div>" : "")
      + (d.kind === "beam" ? "<div class='keys'>Durchschlag: trifft jeden Gegner in der Linie einmal</div>" : "")
      + "<div class='col'><button class='btn acc' id='up'" + (max || G.gold < cost ? " disabled" : "") + ">" + (max ? "Maximale Stufe" : "Upgrade (" + cost + " G)") + "</button>"
      + "<button class='btn' id='sell'>Verkaufen (" + Math.floor(t.spent * .7) + " G)</button></div>";
    $("#up").onclick = upgrade; $("#sell").onclick = sell;
  }
  $("#towers").innerHTML = KEYS.map(k => {
    const d = TW[k], open = OPEN.has(k);
    return "<button class='tw' data-t='" + k + "'" + (open ? "" : " disabled") + "><i class='dot' style='background:" + d.col + ";box-shadow:0 0 10px " + d.col + "'></i><div>" + d.n
      + "<span>" + (open ? d.t : "Gesperrt – im Menü freischalten") + "</span></div>" + (open ? "<em>" + d.c + " G</em>" : "<em class='lock'>Gesperrt</em>") + "</button>";
  }).join("");
  $("#towers").onclick = e => {
    const b = e.target.closest(".tw"); if (!b || b.disabled) return;
    pick = pick === b.dataset.t ? null : b.dataset.t; sel = null; armed = null; sfx("click"); dirty = true;
  };
  function cellAt(e) {
    const r = cv.getBoundingClientRect();
    return { x: Math.floor((e.clientX - r.left - ox) / cell), y: Math.floor((e.clientY - r.top - oy) / cell) };
  }
  on(cv, "pointermove", e => { hover = cellAt(e) });
  on(cv, "pointerleave", e => { if (e.pointerType === "mouse") hover = null });
  on(cv, "pointerdown", e => {
    if (G.state === "over" || G.state === "won") return;
    const c = cellAt(e); hover = c;
    const t = G.towers.find(t => t.x === c.x && t.y === c.y);
    if (t) { sel = t.id; pick = null; armed = null }
    else if (pick) {
      // Touch: erst Vorschau, zweites Tippen auf dasselbe Feld baut (verhindert Fehlbauten mit dem Finger)
      if (e.pointerType !== "mouse" && !(armed && armed.x === c.x && armed.y === c.y)) {
        armed = { x: c.x, y: c.y };
        if (!hinted) { hinted = true; toast("Nochmal tippen zum Bauen") }
      } else { armed = null; place(c.x, c.y); if (e.pointerType !== "mouse") hover = null }
    }
    else { sel = null; armed = null }
    dirty = true;
  });
  const toggleSpeed = () => { speed = speed === 3 ? 1 : speed + 1; dirty = true };
  const saveAuto = () => { try { localStorage.setItem("somnia_auto", $("#auto").checked ? "1" : "0") } catch (e) {} };
  const toggleAuto = () => { const a = $("#auto"); a.checked = !a.checked; saveAuto() };
  try { $("#auto").checked = localStorage.getItem("somnia_auto") === "1" } catch (e) {}
  $("#auto").onchange = saveAuto;
  $("#pause").onclick = () => { paused = !paused; sfx("click"); dirty = true };
  $("#speed").onclick = () => { sfx("click"); toggleSpeed() };
  const sndBtn = () => { const b = $("#snd"); b.classList.toggle("off", prefs.muted); b.setAttribute("aria-pressed", String(!prefs.muted)) };
  $("#snd").onclick = () => { setPref("muted", !prefs.muted); sndBtn() };
  sndBtn();
  $("#start").onclick = startWave;
  $("#quit").onclick = async () => { await finishOnce(false); hooks.onMenu() };
  on(window, "keydown", e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k >= "1" && k <= String(KEYS.length)) { const t = KEYS[+k - 1]; if (!OPEN.has(t)) return; pick = pick === t ? null : t; sel = null }
    else if (k === "escape") { pick = null; sel = null; armed = null }
    else if (k === " ") { e.preventDefault(); paused = !paused }
    else if (k === "n") startWave();
    else if (k === "m") { setPref("muted", !prefs.muted); sndBtn() }
    else if (k === "f") toggleSpeed();
    else if (k === "a") toggleAuto();
    else if (k === "u") upgrade();
    else if (k === "s") sell();
    else return;
    dirty = true;
  });
  // Tab/App wird geschlossen: bisherigen Fortschritt lokal sichern
  on(window, "pagehide", () => { if (!ended && G.score > 0) finishOnce(false) });
  on(window, "error", e => {
    const d = document.createElement("pre");
    d.style.cssText = "position:absolute;inset:0;margin:0;padding:16px;color:#fb7185;white-space:pre-wrap;overflow:auto;background:#0a0a14";
    d.textContent = "Fehler im Spiel: " + e.message; stage.appendChild(d);
  });

  /* ---------- Loop ---------- */
  let last = performance.now();
  function frame(now) {
    if (dead) return;
    requestAnimationFrame(frame);
    const dt = Math.min(now - last, 50); last = now;
    if (!paused && G.state === "playing") update(dt * speed / 1000);
    draw(); hud();
  }
  resize();
  requestAnimationFrame(frame);

  // Nur für automatische Tests: wird nur aktiv, wenn der Aufrufer ein debug-Objekt übergibt
  if (C.debug) C.debug.api = {
    G: () => G,
    step(s) { for (let i = 0; i < Math.round(s / .016); i++) update(.016) },
    addTower(type, x, y, lvl = 1) { const t = { id: G.id++, x, y, type, lvl, cd: 0, spent: 0 }; stat(t); G.towers.push(t); return t },
    addEnemy(lane, d = 0, hp = 100) {
      const L = LANES[lane], p = posAt(L, d);
      const e = { id: G.id++, k: "laeufer", lane, tot: L.tot, d, x: p[0], y: p[1], hp, max: hp, sp: 0, g: 1, col: "#94a3b8", sz: .21, boss: false, slowUntil: 0, slowF: 1, inv: false, dead: false };
      G.enemies.push(e); return e;
    }
  };

  return function destroy() {
    dead = true; clearTimeout(toastT); ro.disconnect();
    offs.forEach(f => f());
    ["#pause", "#speed", "#start", "#quit", "#towers", "#snd"].forEach(s => { const el = $(s); if (el) el.onclick = null });
    stage.innerHTML = "";
  };
}

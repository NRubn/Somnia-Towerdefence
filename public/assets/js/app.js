import * as store from "./store.js";
import * as api from "./api.js";
import { derive, runResult, uid, towerCost } from "./shared.js";
import { startGame } from "./engine.js";
import * as audio from "./audio.js";
import { sfx } from "./audio.js";

const $ = s => document.querySelector(s);
const fmt = n => Number(n).toLocaleString("de-DE");
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

let cfg, prof, stop = null, syncing = false, boardTok = 0, flashT = 0, authMode = "login";
let online = navigator.onLine;
const sess = { ok: false };
const ui = { boardLevel: "1", boardScope: "global" };

function measure() {
  const h = document.querySelector("#v-game .top");
  if (h && h.offsetHeight) document.documentElement.style.setProperty("--hh", h.offsetHeight + "px");
}
function show(id) {
  document.querySelectorAll(".view").forEach(v => { v.hidden = v.id !== id });
  window.scrollTo(0, 0);
  if (id === "v-game") measure();
}
function flash(msg) {
  const el = $("#m-flash"); el.textContent = msg; el.hidden = false;
  clearTimeout(flashT); flashT = setTimeout(() => { el.hidden = true }, 4500);
}
const state = () => derive(prof.base, prof.outbox, cfg);
const isGuest = () => prof.owner === "guest";

/* ---------- Menü ---------- */
function render() {
  const d = state();
  $("#m-name").textContent = isGuest() ? "Gast" : prof.name;
  $("#m-points").textContent = fmt(d.points);
  $("#m-net").textContent = !online ? "offline" : sess.ok ? "online" : "online · nicht angemeldet";
  $("#m-auth").textContent = sess.ok ? "Abmelden" : "Anmelden";
  $("#m-pending").textContent = prof.outbox.length && !isGuest() ? "· " + prof.outbox.length + " Änderung(en) warten auf Abgleich" : "";

  $("#m-unlock").innerHTML = Object.entries(cfg.lockedTowers).map(([id, t]) => {
    const has = d.unlocked.includes(id);
    return "<div class='box card'><h3>" + esc(t.name) + "</h3><p>" + esc(t.desc) + "</p>"
      + (has ? "<span class='ok'>Freigeschaltet</span>"
        : "<button class='btn acc' data-unlock='" + esc(id) + "'" + (d.points < towerCost(cfg, id) ? " disabled" : "") + ">Freischalten<span class='cost'>" + fmt(towerCost(cfg, id)) + " Punkte</span></button>") + "</div>";
  }).join("");

  $("#m-levels").innerHTML = Object.values(cfg.levels).map(l => {
    const lanes = l.paths ? l.paths.length : "1–2", info = l.waves + " Wellen · " + lanes + (lanes === 1 ? " Lane" : " Lanes");
    if (d.levels.includes(l.id))
      return "<button type='button' class='box card lvl' data-level='" + esc(l.id) + "'><h3>" + esc(l.name) + "</h3><p>" + esc(l.desc) + "</p><span class='hint'>" + info + "</span></button>";
    return "<div class='box card lvl locked'><h3>" + esc(l.name) + " <span class='lockbadge'>gesperrt</span></h3><p>" + esc(l.desc) + "</p><span class='hint'>" + info + "</span>"
      + "<button type='button' class='btn acc' data-unlock-level='" + esc(l.id) + "'" + (d.points < l.unlockCost ? " disabled" : "") + ">Freischalten<span class='cost'>" + fmt(l.unlockCost) + " Punkte</span></button></div>";
  }).join("");

  $("#b-levels").innerHTML = Object.values(cfg.levels).map(l =>
    "<button type='button' class='tab" + (l.id === ui.boardLevel ? " on" : "") + "' data-bl='" + esc(l.id) + "'>" + esc(l.name) + "</button>").join("");
  const scope = online ? ui.boardScope : "local";
  $("#b-scope").innerHTML = "<button type='button' class='tab" + (scope === "global" ? " on" : "") + "' data-bs='global'" + (online ? "" : " disabled") + ">Global</button>"
    + "<button type='button' class='tab" + (scope === "local" ? " on" : "") + "' data-bs='local'>Lokal</button>";
  renderBoard();
}

async function renderBoard() {
  const my = ++boardTok, el = $("#m-board");
  let rows = [], note = "", useLocal = !online || ui.boardScope === "local";
  if (!useLocal) {
    el.textContent = "Lade…";
    try {
      const r = await api.board(ui.boardLevel);
      if (r.rows) { rows = r.rows; note = "Nur online gespielte, vom Server geprüfte Runden." } else useLocal = true;
    } catch (e) { online = false; render(); return }
  }
  if (my !== boardTok) return;
  if (useLocal) {
    const who = isGuest() ? "Du (Gast)" : prof.name;
    rows = (prof.boards[ui.boardLevel] || []).map(x => ({ name: who, score: x.score, wave: x.wave }));
    note = "Lokale Bestenliste dieses Geräts.";
  }
  el.innerHTML = rows.length
    ? "<ol class='top10'>" + rows.map(r => "<li>" + esc(r.name) + " <span class='hint'>Welle " + Number(r.wave) + "</span><b>" + Number(r.score) + "</b></li>").join("") + "</ol>"
    : "<p class='hint'>Noch keine Einträge.</p>";
  el.insertAdjacentHTML("beforeend", "<p class='hint'>" + note + "</p>");
}

function unlock(id) {
  const d = state();
  if (d.unlocked.includes(id)) return;
  if (d.points < towerCost(cfg, id)) return flash("Nicht genug Punkte (" + fmt(towerCost(cfg, id)) + " nötig).");
  prof.outbox.push({ id: uid(), type: "unlock", tower: id });
  store.save(prof);
  sfx("unlock");
  flash(cfg.lockedTowers[id].name + " freigeschaltet!");
  render(); trySync();
}

function unlockLevel(id) {
  const lv = cfg.levels[id], d = state();
  if (!lv || d.levels.includes(id)) return;
  if (d.points < lv.unlockCost) return flash("Nicht genug Punkte (" + fmt(lv.unlockCost) + " nötig).");
  prof.outbox.push({ id: uid(), type: "unlockLevel", level: id });
  store.save(prof);
  sfx("unlock");
  flash(lv.name + " freigeschaltet!");
  render(); trySync();
}

/* ---------- Spiel ---------- */
async function play(levelId) {
  const lv = cfg.levels[levelId];
  if (!lv || !state().levels.includes(levelId)) return flash("Dieses Level ist noch gesperrt.");
  let token = null;
  if (online && sess.ok) {
    try { const r = await api.runStart(levelId); token = r.token || null } catch (e) { online = false }
  }
  const seed = 1 + Math.floor(Math.random() * 2147483646);
  show("v-game");
  let seen = false; try { seen = !!sessionStorage.getItem("somnia_rot") } catch (e) {}
  $("#rothint").hidden = seen;
  const leave = () => { if (stop) { stop(); stop = null } show("v-menu"); render() };
  stop = startGame(
    { level: lv, seed, unlocked: state().unlocked },
    { onEnd: r => finishRun(levelId, token, r), onAgain: () => { if (stop) { stop(); stop = null } play(levelId) }, onMenu: leave }
  );
}

function finishRun(levelId, token, r) {
  const lv = cfg.levels[levelId];
  if (r.score <= 0) return { lines: ["Keine Punkte in dieser Runde."] };
  const res = runResult(lv, r.wave, r.score, r.won, r.secs);
  const ev = { id: uid(), type: "run", level: levelId, wave: r.wave, score: r.score, won: !!r.won, secs: r.secs, t: Date.now() };
  if (token) ev.token = token;
  prof.outbox.push(ev);
  store.addBoard(prof, levelId, { score: res.score, wave: res.wave, won: res.won, t: ev.t });
  store.save(prof);
  const total = state().points;
  trySync();
  const lines = ["+" + res.earned + " Punkte · Gesamt " + total];
  if (isGuest()) lines.push("Gastspiel: Punkte bleiben auf diesem Gerät.");
  else if (!online || !sess.ok) lines.push("Wird abgeglichen, sobald du online und angemeldet bist.");
  return { lines };
}

/* ---------- Abgleich ---------- */
async function trySync() {
  if (syncing || !online || !sess.ok || isGuest() || !prof.outbox.length) return;
  syncing = true; let more = false;
  try {
    const r = await api.sync(prof.outbox.slice(0, 50));
    if (r.status === 401) sess.ok = false;
    else if (r.status === 200) {
      const done = new Set(r.done.map(x => x.id));
      prof.outbox = prof.outbox.filter(e => !done.has(e.id));
      prof.base = { points: r.points, unlocked: r.unlocked, levels: r.levels || [] };
      store.save(prof);
      more = prof.outbox.length > 0 && done.size > 0;
    }
  } catch (e) { online = false }
  finally { syncing = false; render() }
  if (more) trySync();
}

async function refreshSession() {
  try {
    const r = await api.me();
    online = true;
    if (r.user) {
      const owner = "u:" + r.user.name.toLowerCase();
      if (prof.owner !== owner) { prof = store.load(owner, r.user.name); store.setLast(owner) }
      prof.name = r.user.name;
      prof.base = { points: r.user.points, unlocked: r.user.unlocked, levels: r.user.levels || [] };
      store.save(prof); sess.ok = true;
    } else sess.ok = false;
  } catch (e) { online = false; sess.ok = false }
  render();
  trySync();
}

/* ---------- Konto ---------- */
function showAuth(mode) {
  authMode = mode;
  const reg = mode === "register";
  $("#a-title").textContent = reg ? "Registrieren" : "Anmelden";
  $("#a-submit").textContent = reg ? "Konto erstellen" : "Anmelden";
  $("#a-switch").textContent = reg ? "Schon ein Konto? Anmelden" : "Neu hier? Registrieren";
  $("#a-pw2l").hidden = !reg;
  $("#a-pw").autocomplete = reg ? "new-password" : "current-password";
  const guest = store.load("guest");
  $("#a-mergel").hidden = !(guest.outbox.length || Object.keys(guest.boards).length);
  $("#a-err").textContent = "";
  show("v-auth");
}
async function submitAuth(e) {
  e.preventDefault();
  const err = $("#a-err"), name = $("#a-name").value.trim(), pw = $("#a-pw").value;
  err.textContent = "";
  if (!name || !pw) return (err.textContent = "Bitte Name und Passwort eingeben.");
  if (authMode === "register" && pw !== $("#a-pw2").value) return (err.textContent = "Die Passwörter stimmen nicht überein.");
  try {
    const r = authMode === "register" ? await api.register(name, pw) : await api.login(name, pw);
    if (r.status !== 200 || !r.user) return (err.textContent = r.error || "Fehler bei der Anmeldung.");
    const guest = store.load("guest");
    const owner = "u:" + r.user.name.toLowerCase();
    prof = store.load(owner, r.user.name);
    prof.name = r.user.name;
    prof.base = { points: r.user.points, unlocked: r.user.unlocked, levels: r.user.levels || [] };
    if (!$("#a-mergel").hidden && $("#a-merge").checked) {
      prof.outbox.push(...guest.outbox);
      store.mergeBoards(prof, guest.boards);
      store.save({ owner: "guest", name: "Gast", base: { points: 0, unlocked: [], levels: [] }, outbox: [], boards: {} });
    }
    store.save(prof); store.setLast(owner);
    sess.ok = true; online = true;
    $("#a-pw").value = ""; $("#a-pw2").value = "";
    show("v-menu"); render(); trySync();
    flash("Angemeldet als " + prof.name + ".");
  } catch (e2) { err.textContent = "Keine Verbindung zum Server." }
}
async function authButton() {
  if (!sess.ok) {
    if (!online) return flash("Anmelden braucht eine Internetverbindung. Du kannst offline weiterspielen.");
    return showAuth("login");
  }
  try { await api.logout() } catch (e) {}
  sess.ok = false;
  prof = store.load("guest"); store.setLast("guest");
  try { await api.me() } catch (e) {}
  render(); flash("Abgemeldet. Du spielst jetzt als Gast.");
}

/* ---------- Start ---------- */
function bindAudio() {
  const P = audio.prefs, $s = id => document.getElementById(id);
  $s("s-sfx").checked = P.sfx; $s("s-sfxv").value = Math.round(P.sfxVol * 100);
  $s("s-mus").checked = P.music; $s("s-musv").value = Math.round(P.musVol * 100);
  $s("s-sfx").onchange = e => audio.setPref("sfx", e.target.checked);
  $s("s-mus").onchange = e => audio.setPref("music", e.target.checked);
  $s("s-sfxv").oninput = e => audio.setPref("sfxVol", e.target.value / 100);
  $s("s-sfxv").onchange = () => sfx("shoot_seele");
  $s("s-musv").oninput = e => audio.setPref("musVol", e.target.value / 100);
  $s("s-next").onclick = () => audio.nextTrack();
  audio.onTrack((name, count) => {
    $s("s-next").hidden = count < 2;
    $s("s-track").textContent = count ? (name ? "Läuft: " + name : count + (count === 1 ? " Musikstück" : " Musikstücke") + " gefunden") : "Keine Musikstücke vorhanden.";
  });
  // Browser erlauben Ton erst nach der ersten Berührung
  const first = () => { audio.unlock(); removeEventListener("pointerdown", first, true); removeEventListener("keydown", first, true) };
  addEventListener("pointerdown", first, true); addEventListener("keydown", first, true);
  audio.init();
}

function bind() {
  bindAudio();
  document.addEventListener("click", e => {
    if ((!$("#v-menu").hidden || !$("#v-auth").hidden) && e.target.closest("button,.tab")) sfx("click");
    const t = e.target.closest("[data-unlock],[data-unlock-level],[data-level],[data-bl],[data-bs]");
    if (!t || t.disabled) return;
    if (t.dataset.unlockLevel) unlockLevel(t.dataset.unlockLevel);
    else if (t.dataset.unlock) unlock(t.dataset.unlock);
    else if (t.dataset.level) play(t.dataset.level);
    else if (t.dataset.bl) { ui.boardLevel = t.dataset.bl; render() }
    else if (t.dataset.bs) { ui.boardScope = t.dataset.bs; render() }
  });
  $("#m-auth").onclick = authButton;
  $("#rothint-x").onclick = () => { $("#rothint").hidden = true; try { sessionStorage.setItem("somnia_rot", "1") } catch (e) {} };
  $("#a-form").addEventListener("submit", submitAuth);
  $("#a-switch").onclick = () => showAuth(authMode === "login" ? "register" : "login");
  $("#a-back").onclick = () => { show("v-menu"); render() };
  addEventListener("resize", measure);
  new ResizeObserver(measure).observe(document.querySelector("#v-game .top"));   // Kopfzeile kann nachträglich umbrechen
  addEventListener("orientationchange", () => setTimeout(measure, 200));
  addEventListener("online", () => { online = true; refreshSession() });
  addEventListener("offline", () => { online = false; render() });
  document.addEventListener("visibilitychange", () => { if (!document.hidden && online && !stop) refreshSession() });
}

async function boot() {
  try { cfg = await (await fetch("game-config.json")).json() }
  catch (e) { document.body.textContent = "Spieldaten konnten nicht geladen werden. Bitte einmal online öffnen."; return }
  prof = store.load(store.lastOwner());
  bind(); show("v-menu"); render();
  if (online) refreshSession();
  if ("serviceWorker" in navigator) {
    const had = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register("sw.js").catch(() => {});
    navigator.serviceWorker.addEventListener("controllerchange", () => { if (had && !stop) flash("Neue Version installiert – beim nächsten Start aktiv.") });
  }
}
boot();

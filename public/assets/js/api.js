// Dünner Client für /api/*. Wirft bei Netzwerkfehlern (= offline).
let csrf = "";

async function req(path, { method = "GET", body, retry = true } = {}) {
  const opt = { method, credentials: "same-origin", headers: {} };
  if (method === "POST") {
    if (!csrf) await me();
    opt.headers["Content-Type"] = "application/json";
    opt.headers["X-CSRF"] = csrf;
    opt.body = JSON.stringify(body || {});
  }
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 8000);
  opt.signal = ctl.signal;
  try {
    const r = await fetch("api/" + path, opt);
    const j = await r.json().catch(() => ({}));
    if (r.status === 403 && j.error === "csrf" && retry) { await me(); return req(path, { method, body, retry: false }); }
    return { status: r.status, ...j };
  } finally { clearTimeout(t); }
}

export async function me() {
  const r = await req("me.php");
  if (r.csrf) csrf = r.csrf;
  return r;
}
async function authed(path, body) {
  const r = await req(path, { method: "POST", body });
  if (r.csrf) csrf = r.csrf;
  return r;
}
export const login = (name, password) => authed("login.php", { name, password });
export const register = (name, password) => authed("register.php", { name, password });
export const logout = async () => { const r = await req("logout.php", { method: "POST" }); csrf = ""; return r; };
export const sync = events => req("sync.php", { method: "POST", body: { events } });
export const runStart = level => req("run-start.php", { method: "POST", body: { level } });
export const board = level => req("leaderboard.php?level=" + encodeURIComponent(level));
export const deleteAccount = (name, password) => req("delete.php", { method: "POST", body: { name, password } });

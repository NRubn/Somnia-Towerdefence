import * as api from "./api.js";
const f = document.getElementById("f"), msg = document.getElementById("msg");
f.addEventListener("submit", async e => {
  e.preventDefault();
  msg.textContent = "";
  const name = document.getElementById("n").value.trim(), pw = document.getElementById("p").value;
  try {
    const r = await api.deleteAccount(name, pw);
    if (r.ok) {
      try { localStorage.removeItem("somnia:p:u:" + name.toLowerCase()); } catch (err) {}
      f.hidden = true; msg.textContent = "Dein Konto und alle zugehörigen Daten wurden gelöscht.";
    } else msg.textContent = r.error || "Löschen fehlgeschlagen.";
  } catch (err) { msg.textContent = "Keine Verbindung zum Server."; }
});

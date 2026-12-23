// Lokaler Speicher (localStorage, mit In-Memory-Ersatz falls gesperrt)
const mem = {};
const get = k => { try { return localStorage.getItem(k) } catch (e) { return mem[k] ?? null } };
const set = (k, v) => { try { localStorage.setItem(k, v) } catch (e) { mem[k] = v } };
const del = k => { try { localStorage.removeItem(k) } catch (e) { delete mem[k] } };

export const lastOwner = () => get("somnia:last") || "guest";
export const setLast = o => set("somnia:last", o);

export function load(owner, name) {
  try {
    const p = JSON.parse(get("somnia:p:" + owner));
    if (p && p.owner === owner) return p;
  } catch (e) {}
  return { owner, name: name || "Gast", base: { points: 0, unlocked: [], levels: [] }, outbox: [], boards: {} };
}
export const save = p => set("somnia:p:" + p.owner, JSON.stringify(p));
export const remove = owner => del("somnia:p:" + owner);

const top10 = list => list.sort((a, b) => b.score - a.score).slice(0, 10);
export function addBoard(p, levelId, entry) {
  p.boards[levelId] = top10([...(p.boards[levelId] || []), entry]);
}
export function mergeBoards(into, from) {
  for (const id of Object.keys(from)) into.boards[id] = top10([...(into.boards[id] || []), ...from[id]]);
}

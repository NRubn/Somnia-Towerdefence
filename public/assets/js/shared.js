// Regeln für die Punkteabrechnung – muss mit app/rules.php übereinstimmen.
export function waveEff(lv, wave, secs) {
  return Math.max(1, Math.min(lv.waves, wave, Math.floor(Math.max(0, secs) / 3) + 1));
}
export function runResult(lv, wave, score, won, secs) {
  const w = waveEff(lv, wave, secs);
  const cap = Math.floor(1000 * Math.pow(w, 2.2) * lv.hpMul * (lv.countMul || 1));
  const s = Math.max(0, Math.min(cap, score));
  const win = !!won && w >= lv.waves;
  return { score: s, wave: w, earned: Math.floor(s / 10) + (win ? 500 : 0), won: win };
}
export const towerCost = (cfg, id) => (cfg.lockedTowers[id] && cfg.lockedTowers[id].cost) ?? cfg.unlockCost;
/** Stand = Basis (Server) + noch nicht gesendete Ereignisse. */
export function derive(base, outbox, cfg) {
  let points = base.points;
  const unlocked = new Set([...cfg.free, ...base.unlocked]);
  const levels = new Set([...Object.values(cfg.levels).filter(l => !l.unlockCost).map(l => l.id), ...(base.levels || [])]);
  for (const e of outbox) {
    if (e.type === "run") {
      const lv = cfg.levels[e.level];
      if (lv && levels.has(lv.id)) points += runResult(lv, e.wave, e.score, e.won, e.secs).earned;
    } else if (e.type === "unlock" && cfg.lockedTowers[e.tower] && !unlocked.has(e.tower) && points >= towerCost(cfg, e.tower)) {
      points -= towerCost(cfg, e.tower);
      unlocked.add(e.tower);
    } else if (e.type === "unlockLevel") {
      const lv = cfg.levels[e.level];
      if (lv && !levels.has(lv.id) && points >= lv.unlockCost) { points -= lv.unlockCost; levels.add(lv.id) }
    }
  }
  return { points, unlocked: [...unlocked], levels: [...levels] };
}
export function uid() {
  if (globalThis.crypto && crypto.randomUUID) return crypto.randomUUID();
  return "id-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
}

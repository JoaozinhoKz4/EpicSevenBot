// Cache local das estatísticas de PVE em data/pve/pve.json.
// Os números mudam devagar (semana a semana), então atualiza se tiver mais de 3 dias.
// Sem cache e sem rede, usa o retrato que vem junto com o código (snapshot.json).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DATA_DIR } from "../data.js";
import { scrapePve } from "./scrape.js";

const FILE = path.join(DATA_DIR, "pve", "pve.json");
const SNAPSHOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "snapshot.json");
const MAX_AGE_MS = 3 * 24 * 3600 * 1000;

let mem = null;
const job = { running: false, error: null, startedAt: null };

export function loadPve() {
  if (mem) return mem;
  for (const f of [FILE, SNAPSHOT]) {
    try {
      if (fs.existsSync(f)) return (mem = JSON.parse(fs.readFileSync(f, "utf8")));
    } catch (e) {
      console.warn(`Estatísticas de PVE ilegíveis em ${f}:`, e.message);
    }
  }
  return null;
}

export function pveStatus() {
  const d = loadPve();
  return {
    job: { ...job },
    fetchedAt: d?.fetchedAt || null,
    fromSnapshot: d?.source === "snapshot",
    stale: !d || d.source === "snapshot" || Date.now() - Date.parse(d.fetchedAt) > MAX_AGE_MS,
  };
}

/** Baixa de novo em segundo plano. Modo que falhar mantém o que já havia. */
export function startPveUpdate() {
  if (job.running) return false;
  Object.assign(job, { running: true, error: null, startedAt: new Date().toISOString() });
  scrapePve()
    .then((d) => {
      const old = loadPve();
      if (!Object.keys(d.modes).length) throw new Error(d.errors.join("; ") || "nada lido");
      const merged = { ...d, modes: { ...(old?.modes || {}), ...d.modes } };
      fs.mkdirSync(path.dirname(FILE), { recursive: true });
      fs.writeFileSync(FILE, JSON.stringify(merged));
      mem = merged;
      if (d.errors.length) console.warn("PVE com falhas:", d.errors.join("; "));
      Object.assign(job, { running: false, error: d.errors.length ? `${d.errors.length} modo(s) não atualizados` : null });
      console.log(`Estatísticas de PVE atualizadas (${Object.keys(d.modes).join(", ")}).`);
    })
    .catch((e) => {
      console.error("Falha ao baixar estatísticas de PVE:", e.message);
      Object.assign(job, { running: false, error: "não foi possível atualizar as estatísticas de PVE agora." });
    });
  return true;
}

export function autoUpdatePve() {
  if (pveStatus().stale) startPveUpdate();
}

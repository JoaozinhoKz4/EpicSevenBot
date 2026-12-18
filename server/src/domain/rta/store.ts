// Cache local dos dados de RTA em data/rta/<temporada>.json.
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "../data.js";
import { scrapeSeason } from "./scrape.js";

const RTA_DIR = path.join(DATA_DIR, "rta");
const MAX_AGE_MS = 24 * 3600 * 1000;

const mem = new Map<any, any>(); // season -> dados
const job: any = { running: false, season: null, done: 0, total: 0, current: "", error: null, startedAt: null };

const fileOf = (season) => path.join(RTA_DIR, `${season.replace(/[^\w-]/g, "_")}.json`);

function cachedSeasons() {
  if (!fs.existsSync(RTA_DIR)) return [];
  return fs
    .readdirSync(RTA_DIR)
    .filter((f) => f.endsWith(".json"))
    .map((f) => f.slice(0, -5));
}

/** Lê do cache. Sem temporada: a mais recente baixada. */
export function loadSeason(season) {
  if (!season) {
    const all = cachedSeasons()
      .map((s) => loadSeason(s))
      .filter(Boolean);
    all.sort((a, b) => String(b.fetchedAt).localeCompare(String(a.fetchedAt)));
    // Prefere a temporada atual do site (a primeira da lista de temporadas).
    const current = all[0]?.seasons?.[0]?.code;
    return all.find((d) => d.season === current) || all[0] || null;
  }
  if (mem.has(season)) return mem.get(season);
  const f = fileOf(season);
  if (!fs.existsSync(f)) return null;
  const d = JSON.parse(fs.readFileSync(f, "utf8"));
  mem.set(season, d);
  return d;
}

export function status() {
  const seasons = cachedSeasons().map((s) => {
    const d = loadSeason(s);
    return { code: d.season, name: d.seasonName, fetchedAt: d.fetchedAt, heroes: d.heroes.length, games: d.gamesCount };
  });
  const latest = loadSeason(null);
  return {
    job: { ...job },
    cached: seasons,
    siteSeasons: latest?.seasons || [],
    stale: latest ? Date.now() - Date.parse(latest.fetchedAt) > MAX_AGE_MS : true,
  };
}

/** Inicia o download em segundo plano (não bloqueia a API). */
export function startUpdate(season = null) {
  if (job.running) return false;
  Object.assign(job, { running: true, season, done: 0, total: 0, current: "", error: null, startedAt: new Date().toISOString() });
  scrapeSeason(season, {
    onProgress: (done, total, name) => Object.assign(job, { done, total, current: name }),
  })
    .then((d) => {
      if (d.errors.length) console.warn("Heróis sem detalhes:", d.errors.slice(0, 5).join("; "));
      if (d.heroes.length && d.errors.length > d.heroes.length / 2) throw new Error(`muitas falhas: ${d.errors.slice(0, 3).join("; ")}`);
      fs.mkdirSync(RTA_DIR, { recursive: true });
      fs.writeFileSync(fileOf(d.season), JSON.stringify(d));
      mem.set(d.season, d);
      Object.assign(job, { running: false, season: d.season, error: d.errors.length ? `${d.errors.length} herói(s) sem detalhes` : null });
      console.log(`Dados de RTA atualizados: ${d.seasonName} (${d.heroes.length} heróis).`);
    })
    .catch((e) => {
      console.error("Falha ao baixar dados de RTA:", e.message);
      // Detalhes (endereços etc.) só no console; a tela mostra uma mensagem genérica.
      Object.assign(job, { running: false, error: "não foi possível baixar as estatísticas agora. Tente de novo mais tarde." });
    });
  return true;
}

/** Na subida do servidor: baixa se não houver cache ou se o da temporada atual tiver mais de 24h. */
export function autoUpdate() {
  if (status().stale) startUpdate(null);
}

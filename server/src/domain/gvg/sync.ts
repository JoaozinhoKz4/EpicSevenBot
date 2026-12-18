// Sync da aba GvG: baixa o top 50 do E7GW (relatório do e7bot) com os ataques de cada defesa,
// e os relatos do EpicSevenBuilds. Salva em data/gvg/gvg.json; se falhar, fica a cópia anterior.
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR, loadHeroes, resetHeroes, updateData } from "../data.js";
import { E7GW_HERO, TAKINHA_HEROES, e7gwSlug, loadCatalog, parseE7gwStats, parseTakinhaHeroes, saveCatalog } from "../heroes.js";
import { extractKit } from "./kit.js";
import { parseCounters, parseDefenses, parseTakinha } from "./parse.js";

export const GVG_DIR = path.join(DATA_DIR, "gvg");
export const GVG_FILE = path.join(GVG_DIR, "gvg.json");
const LOOKUP_FILE = path.join(GVG_DIR, "consultas.json");
export const KITS_FILE = path.join(GVG_DIR, "kits.json");
const TAKINHA_HERO = "https://epicseven.takinhaflix.com/api/heroi/";
const E7GW = "https://e7gw.xyz";
const TAKINHA = "https://epicseven.takinhaflix.com/api/gvg/defesas";
const HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36",
  "Accept-Language": "en-US,en;q=0.9",
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export const countersUrl = (names) =>
  `${E7GW}/counters?` +
  [...names]
    .sort()
    .map((n, i) => `d${i + 1}=${encodeURIComponent(n)}`)
    .join("&");

async function get(url, as = "text", timeout = 40000) {
  const r = await fetch(url, {
    headers: { ...HEADERS, Accept: as === "json" ? "application/json" : "text/html" },
    signal: AbortSignal.timeout(timeout),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status} em ${new URL(url).host}`);
  return as === "json" ? r.json() : r.text();
}

const job = { running: false, step: "", done: 0, total: 0, error: null, warnings: [], heroes: null, startedAt: null, finishedAt: null };
export const syncStatus = () => ({ ...job, warnings: [...job.warnings] });

/**
 * Heróis e tipos: baixa de novo o herodata do Fribbels (e builds do Samuh/artefatos) e a lista do
 * EpicSevenBuilds, que já traz os heróis do dia com elemento e classe. Herói que o Fribbels ainda não
 * tem ganha os status base da página do E7GW. Nada aqui derruba o Sync: só vira aviso.
 * Devolve {warnings, added: [nomes novos], newHeroes: [nomes sem Fribbels], elements: [novos tipos]}.
 */
export async function syncHeroes({
  fetchJson = (u) => get(u, "json", 30000),
  fetchText = (u) => get(u, "text", 20000),
  refreshFribbels = updateData,
} = {}) {
  const warnings = [];
  job.step = "Heróis: dados do Fribbels";
  try {
    const r = await refreshFribbels();
    const bad = Object.entries(r || {})
      .filter(([, v]) => v !== "ok")
      .map(([k]) => k);
    if (bad.length) warnings.push(`não consegui baixar ${bad.join(", ")} (vale a cópia anterior)`);
  } catch (e) {
    warnings.push(`Fribbels: ${e.message}`);
  }
  resetHeroes();
  job.done++;

  job.step = "Heróis: lista do EpicSevenBuilds";
  const before = loadCatalog();
  const fribbels = loadHeroes();
  const inFribbels = (code) => Boolean(fribbels[code] && !fribbels[code].fromCatalog);
  const knownElements = new Set<any>(
    [...Object.values(fribbels).map((h) => h.attribute), ...Object.values(before.heroes).map((h) => h.element)].filter(Boolean),
  );
  let list;
  try {
    list = parseTakinhaHeroes(await fetchJson(TAKINHA_HEROES));
    if (list.length < 100) throw new Error(`a lista veio com só ${list.length} heróis`);
  } catch (e) {
    warnings.push(`lista de heróis: ${e.message}`);
    job.done++;
    return { warnings, added: [], newHeroes: [], elements: [] };
  }
  job.done++;

  const heroes: Record<string, any> = {};
  const added = [];
  for (const h of list) {
    const old = before.heroes[h.code];
    if (!old?.element && h.element && !inFribbels(h.code)) added.push(h.name);
    heroes[h.code] = { ...h, base: old?.base || null, baseSource: old?.baseSource || null, baseAt: old?.baseAt || null };
  }
  // Status base no E7GW para quem o Fribbels não tem (e ainda não tem status, ou tem há mais de 7 dias).
  const week = Date.now() - 7 * 864e5;
  const todo = Object.values(heroes).filter(
    (h) => h.element && h.cls && !inFribbels(h.code) && (!h.base || (h.baseAt && Date.parse(h.baseAt) < week)),
  );
  job.total += todo.length;
  let noStats = 0;
  for (const h of todo) {
    job.step = `Status base de ${h.name}`;
    try {
      const base = parseE7gwStats(await fetchText(E7GW_HERO + e7gwSlug(h.name)));
      if (!base) throw new Error("sem status");
      Object.assign(h, { base, baseSource: "e7gw", baseAt: new Date().toISOString() });
    } catch {
      if (!h.base) noStats++;
    }
    job.done++;
    await sleep(250);
  }
  if (noStats) warnings.push(`${noStats} herói(s) novo(s) ainda sem status base no E7GW`);
  const elements = [...new Set<any>(list.map((h) => h.element).filter((e) => e && !knownElements.has(e)))];
  saveCatalog({ collected: new Date().toISOString(), source: "sync", heroes });
  resetHeroes();
  const newHeroes = Object.values(heroes)
    .filter((h) => h.element && !inFribbels(h.code))
    .map((h) => h.name);
  return { warnings, added, newHeroes, elements };
}

/** Defesa a defesa, para mostrar o progresso. Uma página que falha não derruba o resto. */
async function runSync(onSaved) {
  job.total = 2;
  const hs = await syncHeroes();
  const warnings = [...hs.warnings];
  job.heroes = { added: hs.added, newHeroes: hs.newHeroes, elements: hs.elements };
  onSaved?.();
  job.step = "Lista de defesas do E7GW";
  const defs = parseDefenses(await get(`${E7GW}/defenses`));
  if (defs.top.length < 10) throw new Error("o E7GW respondeu, mas a lista de defesas veio vazia (o site pode ter mudado)");
  job.total += defs.top.length + 1;
  const defenses = [];
  let failed = 0;
  for (const d of defs.top) {
    job.step = `Ataques contra ${d.heroes.join(" / ")}`;
    try {
      const c = parseCounters(await get(countersUrl(d.heroes)));
      defenses.push({ ...d, captured: c.captured, counters: c.counters, community: c.community });
    } catch (e) {
      failed++;
      defenses.push({ ...d, counters: [], community: [], error: e.message });
    }
    job.done++;
    await sleep(350); // sem pressa: o site é de um fã
  }
  if (failed > defs.top.length / 2) throw new Error(`${failed} de ${defs.top.length} páginas de ataques falharam`);
  if (failed) warnings.push(`${failed} defesa(s) ficaram sem a lista de ataques`);

  job.step = "Relatos do EpicSevenBuilds";
  let takinha = [];
  try {
    takinha = parseTakinha(await get(TAKINHA, "json"));
  } catch (e) {
    warnings.push(`EpicSevenBuilds: ${e.message}`);
  }
  job.done++;

  // Kits dos heróis (para "quem countera quem"): só os que aparecem e ainda não temos.
  const names = new Set<any>();
  for (const d of defenses) {
    d.heroes.forEach((n) => names.add(n));
    for (const c of [...d.counters, ...d.community]) c.heroes.forEach((n) => names.add(n));
  }
  for (const t of takinha) {
    t.heroes.forEach((n) => names.add(n));
    for (const r of t.reports) r.heroes.forEach((n) => names.add(n));
  }
  for (const n of hs.newHeroes) names.add(n); // kit dos heróis novos também
  const kw = await syncKits([...names]);
  if (kw) warnings.push(kw);

  const data = {
    source: "sync",
    label: "Relatório de GvG do e7bot (top 50 defesas) via E7GW",
    report: defs.report,
    syncedAt: new Date().toISOString(),
    defenses,
    others: defs.others,
    takinha,
  };
  fs.mkdirSync(GVG_DIR, { recursive: true });
  fs.writeFileSync(GVG_FILE, JSON.stringify(data));
  onSaved?.();
  return warnings;
}

export function readKits() {
  try {
    return JSON.parse(fs.readFileSync(KITS_FILE, "utf8"));
  } catch {
    return { heroes: {} };
  }
}

/** Baixa a ficha de cada herói no EpicSevenBuilds. Guarda o que já tem; refaz se tiver mais de 14 dias. */
async function syncKits(names) {
  const kits = readKits();
  const old = Date.now() - 14 * 864e5;
  const todo = names.filter((n) => !kits.heroes[n] || Date.parse(kits.heroes[n].at || 0) < old);
  job.total += todo.length;
  let failed = 0;
  for (const n of todo) {
    job.step = `Kit de ${n}`;
    try {
      const j = await get(TAKINHA_HERO + encodeURIComponent(n), "json", 20000);
      const hab = j?.ficha?.habilidades || j?.habilidades;
      if (!Array.isArray(hab) || !hab.length) throw new Error("sem habilidades");
      const k = extractKit(hab);
      kits.heroes[n] = { at: new Date().toISOString(), tags: k.tags, skills: k.skills.map(({ text: _text, ...rest }) => rest) };
    } catch {
      failed++;
    }
    job.done++;
    if (failed >= 8 && failed === todo.indexOf(n) + 1) break; // nenhum deu certo: o site não responde
    await sleep(150);
  }
  if (todo.length > failed) {
    kits.collected = new Date().toISOString();
    fs.mkdirSync(GVG_DIR, { recursive: true });
    fs.writeFileSync(KITS_FILE, JSON.stringify(kits));
  }
  return failed ? `kits: ${failed} de ${todo.length} heróis sem ficha no EpicSevenBuilds (vale a cópia que vem com o bot)` : null;
}

export function startSync(onSaved) {
  if (job.running) return false;
  Object.assign(job, {
    running: true,
    step: "Começando",
    done: 0,
    total: 0,
    error: null,
    warnings: [],
    heroes: null,
    startedAt: new Date().toISOString(),
    finishedAt: null,
  });
  runSync(onSaved)
    .then((w) => Object.assign(job, { running: false, warnings: w, finishedAt: new Date().toISOString() }))
    .catch((e) => {
      console.error("Sync de GvG falhou:", e);
      const msg =
        e.name === "TimeoutError" || /fetch failed|ENOTFOUND|ECONN/i.test(`${e.message} ${e.cause?.code || ""}`)
          ? "não consegui falar com o E7GW (sem resposta). Tente de novo mais tarde; os dados anteriores continuam valendo."
          : `${e.message}. Os dados anteriores continuam valendo.`;
      Object.assign(job, { running: false, error: msg, finishedAt: new Date().toISOString() });
    });
  return true;
}

/**
 * Busca automática de heróis novos (Fase 2 do roadmap): ao subir e depois a cada hora, se o catálogo tiver
 * mais de HEROES_SYNC_HOURS (padrão 24 h), roda a parte "Heróis e tipos" do Sync sozinha. Assim, herói
 * lançado hoje ganha os status do E7GW sem ninguém apertar o ⟳ Sync. HEROES_AUTO_SYNC=false desliga.
 * Usa a mesma trava do Sync manual, então os dois nunca rodam juntos.
 */
export function autoSyncHeroes() {
  if (process.env.HEROES_AUTO_SYNC === "false") return;
  const every = Math.max(1, Number(process.env.HEROES_SYNC_HOURS) || 24) * 3600e3;
  const run = async () => {
    const cat = loadCatalog();
    const last = cat.source === "sync" ? Date.parse(cat.collected || "") || 0 : 0;
    if (job.running || Date.now() - last < every) return;
    Object.assign(job, {
      running: true,
      step: "Heróis (automático)",
      done: 0,
      total: 2,
      error: null,
      warnings: [],
      startedAt: new Date().toISOString(),
      finishedAt: null,
    });
    try {
      const r = await syncHeroes();
      if (r.added.length) console.log(`Heróis novos no catálogo: ${r.added.join(", ")}`);
      Object.assign(job, { warnings: r.warnings });
    } catch (e) {
      console.warn("Busca automática de heróis falhou:", e.message);
      Object.assign(job, { error: e.message });
    } finally {
      Object.assign(job, { running: false, finishedAt: new Date().toISOString() });
    }
  };
  setTimeout(run, 60e3).unref(); // um minuto depois de subir, para não atrasar a subida
  setInterval(run, 3600e3).unref();
}

// Consulta de uma defesa fora do top 50 (ou um trio digitado): baixa só aquela página e guarda.
function readLookups() {
  try {
    return JSON.parse(fs.readFileSync(LOOKUP_FILE, "utf8"));
  } catch {
    return {};
  }
}
export const lookupKey = (names) =>
  [...names]
    .map((n) => n.toLowerCase())
    .sort()
    .join("|");
export function cachedLookups() {
  return readLookups();
}
export async function lookupDefense(names) {
  const c = parseCounters(await get(countersUrl(names)));
  const all = readLookups();
  all[lookupKey(names)] = {
    heroes: names,
    captured: c.captured,
    counters: c.counters,
    community: c.community,
    fetchedAt: new Date().toISOString(),
  };
  fs.mkdirSync(GVG_DIR, { recursive: true });
  fs.writeFileSync(LOOKUP_FILE, JSON.stringify(all));
  return all[lookupKey(names)];
}

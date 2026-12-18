// Dados de heróis (Fribbels) e builds de referência (Samuh / takinhaflix).
import fs from "node:fs";
import path from "node:path";
import { normSet, normSlot, normStat, setNeed } from "./gear.js";
import { loadCatalog, resetCatalog } from "./heroes.js";

import { DATA_DIR } from "./paths.js";
import { resetSkills } from "./damage.js";
export { DATA_DIR };
const SOURCES = {
  "herodata.json": "http://e7-optimizer-game-data.s3-accelerate.amazonaws.com/herodata.json",
  "samuh-builds.json": "https://epicseven.takinhaflix.com/static/samuh-builds.json",
};
// Opcionais: se o download falhar, o bot segue com a cópia que vem junto.
const OPTIONAL = {
  "artifactdata.json": "https://e7-optimizer-game-data.s3-accelerate.amazonaws.com/artifactdata.json",
};
const STAT_KEYS = ["atk", "hp", "def", "spd", "chc", "chd", "eff", "efr"];

let heroesCache = null;
let samuhCache = null;

async function download(url, dest) {
  const r = await fetch(url, { headers: { "User-Agent": "e7-gear-bot/0.2" } });
  if (!r.ok) throw new Error(`${url} -> HTTP ${r.status}`);
  fs.writeFileSync(dest, Buffer.from(await r.arrayBuffer()));
}

/** Na primeira execução baixa os dados que faltarem. */
/**
 * Baixa para DATA_DIR os dados que faltam. Com bestEffort, uma falha nos obrigatórios vira só um aviso
 * (usado no CI: o site do Samuh recusa downloads vindos dos servidores do GitHub, com HTTP 403).
 */
export async function ensureData({ bestEffort = false } = {}) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  for (const [name, url] of Object.entries(SOURCES)) {
    const dest = path.join(DATA_DIR, name);
    if (!fs.existsSync(dest)) {
      console.log(`Baixando ${name}...`);
      await download(url, dest).catch((e) => {
        if (!bestEffort) throw e;
        console.warn(`Não baixei ${name}: ${e.message}`);
      });
    }
  }
  for (const [name, url] of Object.entries(OPTIONAL)) {
    const dest = path.join(DATA_DIR, name);
    if (!fs.existsSync(dest)) await download(url, dest).catch((e) => console.warn(`Não baixei ${name}: ${e.message}`));
  }
}

/** Baixa de novo heróis e builds do Samuh. */
export async function updateData() {
  const out: Record<string, any> = {};
  for (const [name, url] of Object.entries({ ...SOURCES, ...OPTIONAL })) {
    try {
      await download(url, path.join(DATA_DIR, name));
      out[name] = "ok";
    } catch (e) {
      out[name] = `erro: ${e.message}`;
    }
  }
  heroesCache = samuhCache = null;
  resetSkills(); // multiplicadores de dano vêm do mesmo herodata
  resetCatalog();
  return out;
}

export function resetHeroes() {
  heroesCache = samuhCache = null;
  resetSkills(); // multiplicadores de dano vêm do mesmo herodata
  resetCatalog();
}

const readJson = (name) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, name), "utf8"));

/** code -> {code, name, base, rarity, role, attribute, icon} */
export function loadHeroes() {
  if (heroesCache) return heroesCache;
  const raw = readJson("herodata.json");
  heroesCache = {};
  for (const [name, h] of Object.entries(raw)) {
    const st = h?.calculatedStatus?.lv60SixStarFullyAwakened;
    if (!st || !h.code) continue;
    heroesCache[h.code] = {
      code: h.code,
      name: h.name || name,
      base: {
        atk: st.atk,
        hp: st.hp,
        def: st.def,
        spd: st.spd,
        chc: Math.round(st.chc * 10000) / 100,
        chd: Math.round(st.chd * 10000) / 100,
        eff: Math.round(st.eff * 10000) / 100,
        efr: Math.round(st.efr * 10000) / 100,
      },
      rarity: h.rarity ?? null,
      role: h.role ?? null,
      attribute: h.attribute ?? null,
      icon: `/api/icon/${h.code}`, // servido pelo backend local (com cache)
      iconSrc: h.assets?.icon ?? null,
    };
  }
  // Heróis novos que o Fribbels ainda não tem, mas já têm status base (catálogo do Sync).
  // E o tipo do catálogo preenche o que faltar no Fribbels.
  for (const c of Object.values(loadCatalog().heroes)) {
    const h = heroesCache[c.code];
    if (h) {
      h.attribute ??= c.element || null;
      h.role ??= c.cls || null;
      continue;
    }
    if (!c.base) continue;
    heroesCache[c.code] = {
      code: c.code,
      name: c.name,
      base: { ...c.base },
      rarity: c.rarity ?? null,
      role: c.cls || null,
      attribute: c.element || null,
      icon: `/api/icon/${c.code}`,
      iconSrc: null,
      fromCatalog: true,
    };
  }
  return heroesCache;
}

export function loadSamuh() {
  if (samuhCache) return samuhCache;
  const file = path.join(DATA_DIR, "samuh-builds.json");
  samuhCache = fs.existsSync(file) ? readJson("samuh-builds.json").personagens || {} : {};
  return samuhCache;
}

/** Bônus que entram nos status de referência do Samuh (o bonus_catalogo não entra). */
export function sumBonus(copy) {
  const bonus: Record<string, any> = {};
  for (const key of ["bonus_artefato", "bonus_imprint", "bonus_exclusivo"]) {
    for (const [k, v] of Object.entries(copy[key] || {})) bonus[k] = (bonus[k] || 0) + Number(v);
  }
  return bonus;
}

/** Converte a build do Samuh num alvo: sets, mains, status de referência e bônus. */
export function referenceTarget(code) {
  const p = loadSamuh()[code];
  if (!p?.copias?.length) return null;
  const copies = [...p.copias].sort((a, b) => (b.completa ? 1 : 0) - (a.completa ? 1 : 0) || (a.copia || 0) - (b.copia || 0));
  const c = copies[0];
  const sets = [];
  for (const s of c.conjuntos || []) {
    if ((s.ativos || 0) < 1) continue;
    try {
      const key = normSet(s.chave);
      sets.push({ set: key, pieces: setNeed(key) * s.ativos });
    } catch {
      /* set desconhecido */
    }
  }
  const mains: Record<string, any> = {};
  for (const pc of c.pecas || []) {
    try {
      const slot = normSlot(pc.slot);
      if (["necklace", "ring", "boots"].includes(slot)) mains[slot] = [normStat(pc.main_stat.type)];
    } catch {
      /* ignora */
    }
  }
  return {
    complete: Boolean(c.completa),
    sets,
    mains,
    ref: c.atributos_referencia || null,
    base: c.atributos_base || null,
    bonus: sumBonus(c),
    artifact: c.artefatos?.[0]?.nome ?? null,
    // Imprint usado na build (grau, modo "proprio"/"time"/null e se já veio somado em bonus_imprint).
    imprint: c.imprint?.grau
      ? { grade: c.imprint.grau, mode: c.imprint.modo || null, counted: Boolean(c.imprint.contabilizado), bonus: c.bonus_imprint || {} }
      : null,
  };
}

export function heroList() {
  const heroes = loadHeroes();
  const samuh = loadSamuh();
  const out: any[] = Object.values(heroes).map((h) => ({
    code: h.code,
    name: h.name,
    rarity: h.rarity,
    role: h.role,
    attribute: h.attribute,
    icon: h.icon,
    hasRef: Boolean(samuh[h.code]),
    // Status base que veio do E7GW (o Fribbels ainda não tem o herói): a tela avisa que é provisório.
    ...(h.fromCatalog ? { baseFrom: "e7gw" } : {}),
  }));
  // Heróis que só existem no catálogo (sem status ainda) ou na base do Samuh (mais novos que os dados do Fribbels).
  const catalog = loadCatalog().heroes;
  const extra = new Set<any>([...Object.keys(catalog), ...Object.keys(samuh)].filter((code) => !heroes[code]));
  for (const code of extra) {
    const c = catalog[code];
    if (c && !c.element && !samuh[code]) continue; // ainda não anunciado
    out.push({
      code,
      name: c?.name || samuh[code]?.nome || code,
      rarity: c?.rarity ?? null,
      role: c?.cls || null,
      attribute: c?.element || null,
      icon: `/api/icon/${code}`,
      hasRef: Boolean(samuh[code]),
      // Sem status base em lugar nenhum (nem Fribbels, nem E7GW, nem Samuh): o otimizador não consegue montar build.
      ...(samuh[code] ? {} : { noData: true }),
    });
  }
  for (const h of out) if (catalog[h.code]?.isNew) h.isNew = true;
  return out.sort((a, b) => Number(b.hasRef) - Number(a.hasRef) || a.name.localeCompare(b.name));
}

/** Alvo inicial do herói: a build do Samuh se existir, senão um alvo manual para editar. */
export function defaultTarget(code) {
  const h = loadHeroes()[code];
  const ref = referenceTarget(code);
  let base = ref?.base || h?.base || null;
  if (base) base = Object.fromEntries(STAT_KEYS.map((k) => [k, Number(base[k] ?? 0)]));
  const name = h?.name || loadSamuh()[code]?.nome || code;
  const common = { code, name, icon: `/api/icon/${code}`, base, min: {}, max: {} };
  if (ref) {
    return {
      ...common,
      bonus: ref.bonus,
      sets: ref.sets,
      mains: ref.mains,
      ref: ref.ref,
      artifact: ref.artifact,
      imprint: ref.imprint,
      complete: ref.complete,
      source: "samuh",
      weights: null,
    };
  }
  return { ...common, bonus: {}, sets: [], mains: {}, ref: null, artifact: null, complete: false, source: "manual", weights: { spd: 1 } };
}

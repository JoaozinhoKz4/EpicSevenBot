// Dados de heróis (Fribbels) e builds de referência (Samuh / takinhaflix).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { normSet, normSlot, normStat, setNeed } from "./gear.js";

export const DATA_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../data");
const SOURCES = {
  "herodata.json": "http://e7-optimizer-game-data.s3-accelerate.amazonaws.com/herodata.json",
  "samuh-builds.json": "https://epicseven.takinhaflix.com/static/samuh-builds.json",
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
export async function ensureData() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  for (const [name, url] of Object.entries(SOURCES)) {
    const dest = path.join(DATA_DIR, name);
    if (!fs.existsSync(dest)) {
      console.log(`Baixando ${name}...`);
      await download(url, dest);
    }
  }
}

/** Baixa de novo heróis e builds do Samuh. */
export async function updateData() {
  const out = {};
  for (const [name, url] of Object.entries(SOURCES)) {
    try {
      await download(url, path.join(DATA_DIR, name));
      out[name] = "ok";
    } catch (e) {
      out[name] = `erro: ${e.message}`;
    }
  }
  heroesCache = samuhCache = null;
  return out;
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
        atk: st.atk, hp: st.hp, def: st.def, spd: st.spd,
        chc: Math.round(st.chc * 10000) / 100, chd: Math.round(st.chd * 10000) / 100,
        eff: Math.round(st.eff * 10000) / 100, efr: Math.round(st.efr * 10000) / 100,
      },
      rarity: h.rarity ?? null, role: h.role ?? null, attribute: h.attribute ?? null,
      icon: h.assets?.icon ?? null,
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
  const bonus = {};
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
    } catch { /* set desconhecido */ }
  }
  const mains = {};
  for (const pc of c.pecas || []) {
    try {
      const slot = normSlot(pc.slot);
      if (["necklace", "ring", "boots"].includes(slot)) mains[slot] = [normStat(pc.main_stat.type)];
    } catch { /* ignora */ }
  }
  return {
    complete: Boolean(c.completa),
    sets,
    mains,
    ref: c.atributos_referencia || null,
    base: c.atributos_base || null,
    bonus: sumBonus(c),
    artifact: c.artefatos?.[0]?.nome ?? null,
  };
}

export function heroList() {
  const heroes = loadHeroes();
  const samuh = loadSamuh();
  const out = Object.values(heroes).map((h) => ({
    code: h.code, name: h.name, rarity: h.rarity, role: h.role, attribute: h.attribute, icon: h.icon,
    hasRef: Boolean(samuh[h.code]),
  }));
  // Heróis que só existem na base do Samuh (mais novos que os dados do Fribbels).
  for (const [code, p] of Object.entries(samuh)) {
    if (!heroes[code]) out.push({ code, name: p.nome || code, rarity: null, role: null, attribute: null, icon: null, hasRef: true });
  }
  return out.sort((a, b) => (b.hasRef - a.hasRef) || a.name.localeCompare(b.name));
}

/** Alvo inicial do herói: a build do Samuh se existir, senão um alvo manual para editar. */
export function defaultTarget(code) {
  const h = loadHeroes()[code];
  const ref = referenceTarget(code);
  let base = ref?.base || h?.base || null;
  if (base) base = Object.fromEntries(STAT_KEYS.map((k) => [k, Number(base[k] ?? 0)]));
  const name = h?.name || loadSamuh()[code]?.nome || code;
  const common = { code, name, icon: h?.icon ?? null, base, min: {}, max: {} };
  if (ref) {
    return { ...common, bonus: ref.bonus, sets: ref.sets, mains: ref.mains, ref: ref.ref,
      artifact: ref.artifact, complete: ref.complete, source: "samuh", weights: null };
  }
  return { ...common, bonus: {}, sets: [], mains: {}, ref: null, artifact: null, complete: false,
    source: "manual", weights: { spd: 1 } };
}

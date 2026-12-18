// Artefato, imprint e EE de cada herói (mesmas contas do Fribbels).
// O gear.txt não traz nada disso, então a escolha fica salva em data/extras.json.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DATA_DIR } from "./data.js";
import { userData } from "./context.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SNAPSHOT = path.join(HERE, "extras/artifacts-snapshot.json");

export const MAX_ARTIFACT_LEVEL = 30;
export const IMPRINT_GRADES = ["SSS", "SS", "S", "A", "B", "C", "D"];
export const MANUAL_KEYS = ["atk", "atk_pct", "def", "def_pct", "hp", "hp_pct", "spd", "chc", "chd", "eff", "efr"];
export const FINAL_KEYS = ["atk", "def", "hp"];
export const STAR_OPTIONS = { 6: "lv60SixStarFullyAwakened", 5: "lv50FiveStarFullyAwakened" };

// Tipo do jogo -> chave de bônus usada em stats.js (e se o valor vem em fração).
const TYPE = {
  att_rate: ["atk_pct", true],
  max_hp_rate: ["hp_pct", true],
  def_rate: ["def_pct", true],
  att: ["atk", false],
  max_hp: ["hp", false],
  def: ["def", false],
  speed: ["spd", false],
  cri: ["chc", true],
  cri_dmg: ["chd", true],
  acc: ["eff", true],
  res: ["efr", true],
};
const round1 = (x) => Math.round(x * 10) / 10;

function convert(type, value) {
  const t = TYPE[type];
  if (!t) return null; // "coop" (ataque duplo) não entra nos status
  return { key: t[0], value: round1(t[1] ? value * 100 : value) };
}

let artifactsCache = null;
/** Lista de artefatos: data/artifactdata.json (baixado do Fribbels) ou a cópia que vem junto do bot. */
export function loadArtifacts() {
  if (artifactsCache) return artifactsCache;
  const local = path.join(DATA_DIR, "artifactdata.json");
  let raw = null;
  for (const file of [local, SNAPSHOT]) {
    try {
      raw = JSON.parse(fs.readFileSync(file, "utf8"));
      break;
    } catch {
      /* tenta o próximo */
    }
  }
  artifactsCache = Object.values(raw || {})
    .filter((a) => a?.name && a.stats)
    .map((a) => ({ code: a.code, name: a.name, rarity: a.rarity || 0, role: a.role || "", stats: a.stats }))
    .sort((a, b) => b.rarity - a.rarity || a.name.localeCompare(b.name));
  return artifactsCache;
}
export function resetArtifacts() {
  artifactsCache = null;
}

/** Ataque e vida do artefato no nível dado (0 a 30), como no Fribbels. */
export function artifactStats(name, level = MAX_ARTIFACT_LEVEL) {
  const a = loadArtifacts().find((x) => x.name === name);
  if (!a) return null;
  const lv = Math.max(0, Math.min(MAX_ARTIFACT_LEVEL, Number(level) || 0));
  const at = (base) => Math.round((base * 13 - base) * (lv / MAX_ARTIFACT_LEVEL) + base);
  return { atk: at(a.stats.attack || 0), hp: at(a.stats.health || 0), def: at(a.stats.defense || 0) };
}

let rawHeroes = null;
function heroRaw(code) {
  if (!rawHeroes) {
    rawHeroes = new Map<any, any>();
    try {
      const raw = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "herodata.json"), "utf8"));
      for (const h of Object.values(raw)) if (h?.code) rawHeroes.set(h.code, h);
    } catch {
      /* sem dados de heróis */
    }
  }
  return rawHeroes.get(code) || null;
}

/** Status base do herói nas estrelas escolhidas (6★ ou 5★, despertado), no formato de stats.js. */
export function heroBase(code, stars = 6) {
  const st = heroRaw(code)?.calculatedStatus?.[STAR_OPTIONS[stars] || STAR_OPTIONS[6]];
  if (!st) return null;
  const pct = (x) => Math.round((x || 0) * 10000) / 100;
  return { atk: st.atk, hp: st.hp, def: st.def, spd: st.spd, chc: pct(st.chc), chd: pct(st.chd), eff: pct(st.eff), efr: pct(st.efr) };
}

/** Opções de imprint e EE do herói. */
export function heroExtrasInfo(code) {
  const h = heroRaw(code);
  const imp = h?.self_devotion;
  const imprint = imp
    ? {
        type: imp.type,
        key: TYPE[imp.type]?.[0] || null,
        grades: IMPRINT_GRADES.filter((g) => imp.grades?.[g] != null).map((g) => ({
          grade: g,
          ...(convert(imp.type, imp.grades[g]) || { key: null, value: round1(imp.grades[g] * 100) }),
        })),
      }
    : null;
  const ee = h?.ex_equip?.[0]?.stat;
  const eeInfo =
    ee && convert(ee.type, ee.value)
      ? { key: convert(ee.type, ee.value).key, min: convert(ee.type, ee.value).value, max: convert(ee.type, ee.value * 2).value }
      : null;
  return { code, role: h?.role || null, imprint, ee: eeInfo };
}

/** Artefato/imprint/EE salvos pela conta atual, por código de herói. */
export function loadExtras() {
  return userData().extras || {};
}

/** Limpa e valida a escolha antes de salvar. */
function clean(code, sel) {
  const out: Record<string, any> = {};
  if (sel?.artifact && loadArtifacts().some((a) => a.name === sel.artifact)) {
    out.artifact = sel.artifact;
    const lv = Number(sel.artifactLevel);
    out.artifactLevel = Number.isFinite(lv) ? Math.max(0, Math.min(MAX_ARTIFACT_LEVEL, Math.round(lv))) : MAX_ARTIFACT_LEVEL;
  }
  const info = heroExtrasInfo(code);
  if (sel?.imprint && info.imprint?.grades.some((g) => g.grade === sel.imprint)) out.imprint = sel.imprint;
  const ee = Number(sel?.ee);
  if (info.ee && sel?.ee !== "" && sel?.ee != null && Number.isFinite(ee) && ee > 0) out.ee = round1(ee);
  if (Number(sel?.stars) === 5 && heroBase(code, 5)) out.stars = 5;
  const nums = (obj, keys) => {
    const o: Record<string, any> = {};
    for (const k of keys) {
      const v = Number(obj?.[k]);
      if (obj?.[k] !== "" && obj?.[k] != null && Number.isFinite(v) && v !== 0) o[k] = round1(v);
    }
    return Object.keys(o).length ? o : null;
  };
  const manual = nums(sel?.manual, MANUAL_KEYS);
  if (manual) out.manual = manual;
  const final = nums(sel?.final, FINAL_KEYS);
  if (final) out.final = final;
  return out;
}

export function saveExtras(code, sel) {
  const all = { ...loadExtras() };
  const c = clean(code, sel);
  if (Object.keys(c).length) all[code] = c;
  else delete all[code];
  userData().save("extras", all);
  return all[code] || null;
}

/** Soma de artefato + imprint + EE no formato de bônus de stats.js. Sem escolha salva: null. */
export function extrasBonus(code, sel = loadExtras()[code]) {
  if (!sel) return null;
  const bonus: Record<string, any> = {};
  const add = (k, v) => {
    if (k && v) bonus[k] = round1((bonus[k] || 0) + v);
  };
  if (sel.artifact) {
    const st = artifactStats(sel.artifact, sel.artifactLevel ?? MAX_ARTIFACT_LEVEL);
    if (st) {
      add("atk", st.atk);
      add("hp", st.hp);
      add("def", st.def);
    }
  }
  const info = heroExtrasInfo(code);
  const g = info.imprint?.grades.find((x) => x.grade === sel.imprint);
  if (g) add(g.key, g.value);
  if (sel.ee && info.ee) add(info.ee.key, sel.ee);
  for (const [k, v] of Object.entries(sel.manual || {})) add(k, v);
  for (const [k, v] of Object.entries(sel.final || {})) add(`final_${k}`, v);
  return bonus;
}

/** Texto curto: "Alexa's Basket +30 · imprint SSS · EE 14 · 5★ · bônus manual". */
export function extrasLabel(sel) {
  if (!sel) return "";
  return [
    sel.artifact && `${sel.artifact} +${sel.artifactLevel ?? MAX_ARTIFACT_LEVEL}`,
    sel.imprint && `imprint ${sel.imprint}`,
    sel.ee && `EE ${sel.ee}`,
    sel.stars === 5 && "5★",
    sel.manual && "bônus manual",
    sel.final && "multiplicador final",
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Resposta da API para o editor. */
export function extrasPayload(code) {
  const sel = loadExtras()[code] || null;
  return {
    ...heroExtrasInfo(code),
    selected: sel,
    bonus: extrasBonus(code, sel) || {},
    label: extrasLabel(sel),
    base: sel?.stars === 5 ? heroBase(code, 5) : null,
  };
}

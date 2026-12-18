// Catálogo de heróis e tipos (elementos/classes) além do herodata do Fribbels.
// O Fribbels demora para incluir heróis novos; o EpicSevenBuilds (takinhaflix /api/herois) lista
// todos no dia do lançamento, com código, elemento, classe e raridade, e o E7GW tem os status base.
// O Sync (aba GvG) baixa tudo de novo; sem Sync vale heroes-snapshot.json.
// Elemento ou classe que o bot não conhece não quebra nada: aparece com o nome cru e cor neutra.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DATA_DIR } from "./paths.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SNAPSHOT = path.join(HERE, "heroes-snapshot.json");

export const TAKINHA_HEROES = "https://epicseven.takinhaflix.com/api/herois";
export const E7GW_HERO = "https://e7gw.xyz/hero/";

/** Elementos conhecidos (ordem de exibição). Éter (aether) chegou em 10/12/2026 com Psyche. */
export const ELEMENTS = {
  fire: { pt: "Fogo", color: "#e5533d" },
  ice: { pt: "Gelo", color: "#4fa3e8" },
  wind: { pt: "Terra", color: "#5cb85c" },
  light: { pt: "Luz", color: "#e8c547" },
  dark: { pt: "Trevas", color: "#a25ad8" },
  aether: { pt: "Éter", color: "#4fd1c5" },
};
export const CLASSES = {
  warrior: "Guerreiro",
  knight: "Cavaleiro",
  assassin: "Assassino",
  ranger: "Arqueiro",
  mage: "Mago",
  manauser: "Espiritualista",
};

const cap = (s) =>
  String(s)
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());

/** Lista de elementos para filtros/legendas: os conhecidos + qualquer novo que apareça nos dados. */
export function elementList(seen = []) {
  const keys = [...Object.keys(ELEMENTS)];
  for (const e of seen) if (e && !keys.includes(e)) keys.push(e);
  return keys.map((key) => ({
    key,
    pt: ELEMENTS[key]?.pt || cap(key),
    color: ELEMENTS[key]?.color || "#9aa3b2",
    known: Boolean(ELEMENTS[key]),
  }));
}
export function classList(seen = []) {
  const keys = [...Object.keys(CLASSES)];
  for (const c of seen) if (c && !keys.includes(c)) keys.push(c);
  return keys.map((key) => ({ key, pt: CLASSES[key] || cap(key), known: Boolean(CLASSES[key]) }));
}

/** Slug do herói no E7GW ("Archdemon's Shadow" -> "archdemons-shadow"). */
export const e7gwSlug = (name) =>
  String(name || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/['’.]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

/** Lista do EpicSevenBuilds -> [{code, name, namePt, element, cls, rarity, isNew}] (só os já anunciados com tipo). */
export function parseTakinhaHeroes(list) {
  if (!Array.isArray(list)) throw new Error("a lista de heróis do EpicSevenBuilds veio num formato desconhecido");
  const out = [];
  for (const h of list) {
    const code = String(h?.codigo || "").trim();
    const name = String(h?.nome || "").trim();
    if (!/^[a-z]\d{3,5}$/i.test(code) || !name) continue;
    out.push({
      code,
      name,
      namePt: h.nome_pt && h.nome_pt !== name ? String(h.nome_pt) : null,
      element:
        String(h.elemento || "")
          .toLowerCase()
          .trim() || null,
      cls:
        String(h.classe || h.papel || "")
          .toLowerCase()
          .trim() || null,
      rarity: Number(h.raridade) || null,
      isNew: Boolean(h.novo),
    });
  }
  return out;
}

const num = (s) => Number(String(s).replace(/[^\d.]/g, ""));
const STAT_LABELS = {
  attack: "atk",
  health: "hp",
  defense: "def",
  speed: "spd",
  "crit chance": "chc",
  "crit damage": "chd",
  effectiveness: "eff",
  "effect resist": "efr",
  "effect resistance": "efr",
};
/** Página do herói no E7GW: status base (Lv.60 ★6 desperto) da seção data-base-stats. */
export function parseE7gwStats(html) {
  const i = html.indexOf("data-base-stats");
  if (i < 0) return null;
  const sec = html.slice(i, html.indexOf("</section>", i) + 1 || i + 4000);
  const base: Record<string, any> = {};
  const re = /<span[^>]*>\s*([^<]+?)\s*<\/span>\s*<b>\s*([^<]+?)\s*<\/b>/g;
  for (let m; (m = re.exec(sec));) {
    const k = STAT_LABELS[m[1].toLowerCase()];
    if (k) base[k] = num(m[2]);
  }
  return ["atk", "hp", "def", "spd"].every((k) => base[k] > 0) ? { eff: 0, efr: 0, chc: 15, chd: 150, ...base } : null;
}

// ---------- Leitura (snapshot + arquivo do Sync) ----------
let cache = null;
export const catalogFile = () => path.join(DATA_DIR, "heroes", "catalog.json");
export function resetCatalog() {
  cache = null;
}

function readJson(f) {
  try {
    return JSON.parse(fs.readFileSync(f, "utf8"));
  } catch {
    return null;
  }
}

/** {collected, source, heroes: {code: {code,name,namePt,element,cls,rarity,isNew,base?,baseSource?}}} */
export function loadCatalog() {
  if (cache) return cache;
  const snap = readJson(SNAPSHOT) || { heroes: [] };
  const synced = readJson(catalogFile());
  const heroes: Record<string, any> = {};
  for (const h of snap.heroes || []) heroes[h.code] = { ...h };
  // O Sync vale mais, mas não apaga status que só a cópia tem.
  for (const h of Object.values(synced?.heroes || {}))
    heroes[h.code] = { ...heroes[h.code], ...h, base: h.base || heroes[h.code]?.base || null };
  cache = { collected: synced?.collected || snap.collected || null, source: synced ? "sync" : "snapshot", heroes };
  return cache;
}

export function saveCatalog(cat) {
  fs.mkdirSync(path.dirname(catalogFile()), { recursive: true });
  fs.writeFileSync(catalogFile(), JSON.stringify(cat));
  cache = null;
}

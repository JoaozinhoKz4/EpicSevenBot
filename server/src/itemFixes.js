// Ajuste manual de peças do gear.txt: quando o Fribbels/scanner traz uma peça errada (nível 0,
// principal zerado, set novo, substatus trocado), você corrige a peça uma vez e o ajuste vale para
// sempre: fica em data/item-fixes.json pelo id da peça no jogo, que não muda entre exports.
// É aplicado em todo gear.txt lido (atual, novos envios e o histórico).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SLOTS } from "./gear.js";
import { DATA_DIR } from "./paths.js";
import { store } from "./storage.js";

const FILE = path.join(DATA_DIR, "item-fixes.json");
const SUB_KEYS = ["atk", "atk_pct", "hp", "hp_pct", "def", "def_pct", "spd", "chc", "chd", "eff", "efr"];
const MAINS = {
  weapon: ["atk"], helmet: ["hp"], armor: ["def"],
  necklace: ["atk", "atk_pct", "hp", "hp_pct", "def", "def_pct", "chc", "chd"],
  ring: ["atk", "atk_pct", "hp", "hp_pct", "def", "def_pct", "eff", "efr"],
  boots: ["atk", "atk_pct", "hp", "hp_pct", "def", "def_pct", "spd"],
};

let file = process.env.E7_ITEM_FIXES || FILE;
export function setFixesFile(f) {
  file = f;
}

export function loadFixes() {
  try {
    const j = JSON.parse(store.readFileSync(file, "utf8"));
    return j && typeof j === "object" ? j : {};
  } catch {
    return {};
  }
}
function writeFixes(data) {
  store.writeFileSync(file, JSON.stringify(data, null, 1));
}

const num = (v) => {
  const x = Number(String(v ?? "").replace(",", "."));
  return Number.isFinite(x) ? x : NaN;
};

/**
 * Valida o ajuste de uma peça. `item` é a peça como veio do gear.txt (para saber o slot).
 * body = { set?, level?, enhance?, main?: {type, value}, subs?: {chave: valor} }
 */
export function cleanFix(item, body = {}) {
  const fix = {};
  if (body.set) {
    if (!/^[a-z0-9_]{2,30}$/i.test(String(body.set))) throw new Error("Conjunto inválido.");
    fix.set = String(body.set);
  }
  if (body.level !== undefined && body.level !== "") {
    const l = Math.round(num(body.level));
    if (!(l >= 1 && l <= 100)) throw new Error("Nível precisa ser de 1 a 100.");
    fix.level = l;
  }
  if (body.enhance !== undefined && body.enhance !== "") {
    const e = Math.round(num(body.enhance));
    if (!(e >= 0 && e <= 15)) throw new Error("Aprimoramento precisa ser de +0 a +15.");
    fix.enhance = e;
  }
  if (body.main) {
    const type = String(body.main.type || item.main.type);
    if (!MAINS[item.slot]?.includes(type)) throw new Error("Status principal inválido para esse slot.");
    const value = num(body.main.value);
    if (!(value > 0)) throw new Error("Informe o valor do status principal.");
    fix.main = { type, value };
  }
  if (body.subs) {
    const subs = {};
    for (const [k, v] of Object.entries(body.subs)) {
      if (!SUB_KEYS.includes(k)) continue;
      const x = num(v);
      if (x > 0) subs[k] = x;
    }
    if (Object.keys(subs).length > 4) throw new Error("No máximo 4 substatus.");
    if (subs[(fix.main || item.main).type]) throw new Error("O substatus não pode repetir o status principal.");
    fix.subs = subs;
  }
  return fix;
}

export function saveFix(item, body) {
  if (!item || !SLOTS.includes(item.slot)) throw new Error("Peça não encontrada no gear.txt.");
  const fix = cleanFix(item, body);
  const data = loadFixes();
  if (!Object.keys(fix).length) delete data[item.id];
  else data[item.id] = { ...fix, updatedAt: new Date().toISOString() };
  writeFixes(data);
  return data[item.id] || null;
}

export function deleteFix(id) {
  const data = loadFixes();
  delete data[String(id)];
  writeFixes(data);
}

/** Aplica os ajustes ao gear lido. Não altera `parsed`; devolve uma cópia com as peças ajustadas marcadas. */
export function applyFixes(parsed, fixes = loadFixes()) {
  if (!Object.keys(fixes).length) return parsed;
  const items = parsed.items.map((it) => {
    const f = fixes[it.id];
    if (!f) return it;
    const { updatedAt, ...rest } = f;
    return { ...it, ...rest, main: rest.main ? { ...rest.main } : it.main, subs: rest.subs ? { ...rest.subs } : it.subs, fixed: true, fixedAt: updatedAt };
  });
  return { ...parsed, items };
}

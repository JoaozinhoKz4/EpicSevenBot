// Leitura do arquivo de gear (export do Fribbels / scanner) para um formato único.

export const STATS = ["atk", "hp", "def", "spd", "chc", "chd", "eff", "efr"];
export const STAT_IDX = Object.fromEntries(STATS.map((s, i) => [s, i]));
export const SLOTS = ["weapon", "helmet", "armor", "necklace", "ring", "boots"];

const SLOT_ALIASES = {
  weapon: "weapon", helmet: "helmet", helm: "helmet", armor: "armor",
  necklace: "necklace", neck: "necklace", ring: "ring", boots: "boots", boot: "boots",
};

// Nomes do Fribbels e nomes crus do jogo -> chave interna.
const STAT_ALIASES = {
  attack: "atk", att: "atk",
  attackpercent: "atk_pct", att_rate: "atk_pct",
  health: "hp", max_hp: "hp",
  healthpercent: "hp_pct", max_hp_rate: "hp_pct",
  defense: "def", def: "def",
  defensepercent: "def_pct", def_rate: "def_pct",
  speed: "spd",
  criticalhitchancepercent: "chc", cri: "chc",
  criticalhitdamagepercent: "chd", cri_dmg: "chd",
  effectivenesspercent: "eff", acc: "eff",
  effectresistancepercent: "efr", res: "efr",
};
const PERCENT_KEYS = new Set(["atk_pct", "hp_pct", "def_pct", "chc", "chd", "eff", "efr"]);

const SET_ALIASES = {
  healthset: "health", set_max_hp: "health",
  defenseset: "defense", set_def: "defense",
  attackset: "attack", set_att: "attack",
  speedset: "speed", set_speed: "speed",
  criticalset: "critical", set_cri: "critical",
  hitset: "hit", set_acc: "hit",
  destructionset: "destruction", set_cri_dmg: "destruction",
  lifestealset: "lifesteal", set_vampire: "lifesteal",
  counterset: "counter", set_counter: "counter",
  resistset: "resist", set_res: "resist",
  unityset: "unity", set_coop: "unity",
  rageset: "rage", set_rage: "rage",
  immunityset: "immunity", set_immune: "immunity",
  penetrationset: "penetration", set_penetrate: "penetration",
  revengeset: "revenge", set_revenge: "revenge",
  injuryset: "injury", set_scar: "injury",
  protectionset: "protection", set_shield: "protection",
  torrentset: "torrent", set_torrent: "torrent",
  reversalset: "reversal", set_revenant: "reversal",
  riposteset: "riposte", set_riposte: "riposte",
  warfareset: "warfare", set_warfare: "warfare", set_opener: "warfare",
  pursuitset: "pursuit", set_pursuit: "pursuit", set_chase: "pursuit",
  weakeningset: "weakening", set_weakening: "weakening",
  fervorset: "fervor", set_fervor: "fervor",
};

export const FOUR_PIECE = new Set(["attack", "speed", "destruction", "lifesteal", "counter", "rage", "revenge",
  "injury", "protection", "reversal", "riposte", "warfare", "weakening"]);

export const setNeed = (s) => (FOUR_PIECE.has(s) ? 4 : 2);

const lookup = (table, v) => {
  const r = table[String(v ?? "").trim().toLowerCase()];
  if (!r) throw new Error(`desconhecido: ${v}`);
  return r;
};
export const normSlot = (s) => lookup(SLOT_ALIASES, s);
export const normStat = (s) => lookup(STAT_ALIASES, s);
export const normSet = (s) => lookup(SET_ALIASES, s);

function normValue(key, value) {
  let v = Number(value) || 0;
  // Alguns exports trazem percentuais como fração (0.65 em vez de 65).
  if (PERCENT_KEYS.has(key) && v > 0 && v < 1) v *= 100;
  return v;
}

function equippedBy(raw, heroNames) {
  if (raw.equippedByName) return raw.equippedByName;
  const id = raw.ingameEquippedId ?? raw.equippedById;
  if (id == null || ["", "0", "undefined", "null"].includes(String(id))) return null;
  return heroNames[String(id)] || "outro herói";
}

function parseItem(raw, idx, heroNames) {
  try {
    const main = raw.main || raw.main_stat || raw.mainStat;
    const slot = normSlot(raw.gear || raw.slot || raw.type);
    const set = normSet(raw.set || raw.f);
    const mainType = normStat(main.type);
    const subs = {};
    for (const s of raw.substats || raw.subs || []) {
      let k;
      try { k = normStat(s.type); } catch { continue; }
      subs[k] = (subs[k] || 0) + normValue(k, s.value);
    }
    return {
      id: String(raw.id ?? raw.ingameId ?? `i${idx}`),
      slot, set,
      level: Number(raw.level) || 0,
      enhance: Number(raw.enhance) || 0,
      rank: String(raw.rank || raw.grade || ""),
      main: { type: mainType, value: normValue(mainType, main.value) },
      subs,
      equippedBy: equippedBy(raw, heroNames),
      locked: Boolean(raw.locked ?? raw.l ?? false),
    };
  } catch {
    return null;
  }
}

/** Soma de main + subs do item. */
export function itemStats(item) {
  const out = { ...item.subs };
  out[item.main.type] = (out[item.main.type] || 0) + item.main.value;
  return out;
}

/** Aceita o gear.txt do Fribbels/scanner, um save completo do Fribbels ou uma lista crua. */
export function parseGear(text) {
  if (Buffer.isBuffer(text)) text = text.toString("utf8");
  text = text.replace(/^﻿/, "");
  const data = JSON.parse(text);
  let raws = [];
  const heroNames = {};
  const owned = new Set();
  if (Array.isArray(data)) raws = data;
  else if (data && typeof data === "object") {
    raws = Array.isArray(data.items) ? [...data.items] : Array.isArray(data.equipamentos) ? [...data.equipamentos] : [];
    const seen = new Set(raws.map((r) => String(r.id)));
    for (const h of data.heroes || []) {
      if (h?.id != null && h.name) heroNames[String(h.id)] = h.name;
      if (h?.code) owned.add(h.code);
      // Save do Fribbels: itens equipados podem vir só dentro do herói.
      for (const it of Object.values(h?.equipment || {})) {
        if (it && typeof it === "object" && !seen.has(String(it.id))) raws.push({ equippedByName: h.name, ...it });
      }
    }
  }
  const items = [];
  const ids = new Set();
  raws.forEach((r, i) => {
    const it = parseItem(r, i, heroNames);
    if (!it) return;
    if (ids.has(it.id)) it.id = `${it.id}_${i}`;
    ids.add(it.id);
    items.push(it);
  });
  return { items, owned: [...owned].sort(), skipped: raws.length - items.length };
}

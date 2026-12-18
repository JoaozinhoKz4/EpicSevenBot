// Leitura do arquivo de gear (export do Fribbels / scanner) para um formato único.

export const STATS = ["atk", "hp", "def", "spd", "chc", "chd", "eff", "efr"];
export const STAT_IDX = Object.fromEntries(STATS.map((s, i) => [s, i]));
export const SLOTS = ["weapon", "helmet", "armor", "necklace", "ring", "boots"];

const SLOT_ALIASES = {
  weapon: "weapon",
  helmet: "helmet",
  helm: "helmet",
  armor: "armor",
  necklace: "necklace",
  neck: "necklace",
  ring: "ring",
  boots: "boots",
  boot: "boots",
};

// Nomes do Fribbels e nomes crus do jogo -> chave interna.
const STAT_ALIASES = {
  attack: "atk",
  att: "atk",
  attackpercent: "atk_pct",
  att_rate: "atk_pct",
  health: "hp",
  max_hp: "hp",
  healthpercent: "hp_pct",
  max_hp_rate: "hp_pct",
  defense: "def",
  def: "def",
  defensepercent: "def_pct",
  def_rate: "def_pct",
  speed: "spd",
  criticalhitchancepercent: "chc",
  cri: "chc",
  criticalhitdamagepercent: "chd",
  cri_dmg: "chd",
  effectivenesspercent: "eff",
  acc: "eff",
  effectresistancepercent: "efr",
  res: "efr",
};
const PERCENT_KEYS = new Set<any>(["atk_pct", "hp_pct", "def_pct", "chc", "chd", "eff", "efr"]);

const SET_ALIASES = {
  healthset: "health",
  set_max_hp: "health",
  defenseset: "defense",
  set_def: "defense",
  attackset: "attack",
  set_att: "attack",
  speedset: "speed",
  set_speed: "speed",
  criticalset: "critical",
  set_cri: "critical",
  hitset: "hit",
  set_acc: "hit",
  destructionset: "destruction",
  set_cri_dmg: "destruction",
  lifestealset: "lifesteal",
  set_vampire: "lifesteal",
  counterset: "counter",
  set_counter: "counter",
  resistset: "resist",
  set_res: "resist",
  unityset: "unity",
  set_coop: "unity",
  rageset: "rage",
  set_rage: "rage",
  immunityset: "immunity",
  set_immune: "immunity",
  penetrationset: "penetration",
  set_penetrate: "penetration",
  revengeset: "revenge",
  set_revenge: "revenge",
  injuryset: "injury",
  set_scar: "injury",
  protectionset: "protection",
  set_shield: "protection",
  torrentset: "torrent",
  set_torrent: "torrent",
  reversalset: "reversal",
  set_revenant: "reversal",
  riposteset: "riposte",
  set_riposte: "riposte",
  warfareset: "warfare",
  set_warfare: "warfare",
  set_opener: "warfare",
  pursuitset: "pursuit",
  set_pursuit: "pursuit",
  set_chase: "pursuit",
  weakeningset: "weakening",
  set_weakening: "weakening",
  fervorset: "fervor",
  set_fervor: "fervor",
};

export const FOUR_PIECE = new Set<any>([
  "attack",
  "speed",
  "destruction",
  "lifesteal",
  "counter",
  "rage",
  "revenge",
  "injury",
  "protection",
  "reversal",
  "riposte",
  "warfare",
  "weakening",
]);

export const setNeed = (s) => (FOUR_PIECE.has(s) ? 4 : 2);

const lookup = (table, v) => {
  const r =
    table[
      String(v ?? "")
        .trim()
        .toLowerCase()
    ];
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

// Peças novas (que o Fribbels ainda não conhece) vêm sem slot, com nível 0 e principal 0.
// O slot sai do código do item (último caractere: w/h/a/n/r/b, ignorando o "_u" de reforjada)
// e o principal sai do valor base em op[0] (no +15 o principal é 5x o base, como nas outras peças).
const CODE_SLOT = { w: "weapon", h: "helmet", a: "armor", n: "necklace", r: "ring", b: "boots" };
function slotFromCode(code) {
  const c = String(code || "").replace(/_u$/i, "");
  return CODE_SLOT[c.slice(-1).toLowerCase()] || null;
}
function mainFromOp(raw) {
  const op = Array.isArray(raw.op) ? raw.op[0] : null;
  if (!Array.isArray(op) || !Number(op[1])) return null;
  const type = normStat(op[0]);
  const base = Number(op[1]) < 1 && PERCENT_KEYS.has(type) ? Number(op[1]) * 100 : Number(op[1]);
  return { type, value: Math.round(base * 5) };
}

function parseItem(raw, idx, heroNames) {
  try {
    let main = raw.main || raw.main_stat || raw.mainStat;
    const fixes = [];
    let slot;
    try {
      slot = normSlot(raw.gear || raw.slot || raw.type);
    } catch {
      slot = slotFromCode(raw.code);
      if (!slot) throw new Error("slot desconhecido");
      fixes.push("slot");
    }
    if (!main?.type || !Number(main.value)) {
      const m = mainFromOp(raw);
      if (m) {
        main = m;
        fixes.push("main");
      }
    }
    let set;
    try {
      set = normSet(raw.set || raw.f);
    } catch {
      // Conjunto que o bot ainda não conhece (ex.: set_might): a peça entra, sem bônus de set.
      const m = /^set_([a-z0-9_]+)$/i.exec(String(raw.f || ""));
      if (!m) throw new Error(`conjunto desconhecido: ${raw.set || raw.f}`);
      set = m[1].toLowerCase();
      fixes.push("set");
    }
    const mainType = fixes.includes("main") ? main.type : normStat(main.type);
    const subs: Record<string, any> = {};
    // Rolls de cada sub, quando o export traz (o Fribbels às vezes traz): a reforja usa no lugar da estimativa.
    const rolls: Record<string, number> = {};
    for (const s of raw.substats || raw.subs || []) {
      let k;
      try {
        k = normStat(s.type);
      } catch {
        continue;
      }
      subs[k] = (subs[k] || 0) + normValue(k, s.value);
      if (Number(s.rolls) > 0) rolls[k] = (rolls[k] || 0) + Number(s.rolls);
    }
    return {
      id: String(raw.id ?? raw.ingameId ?? `i${idx}`),
      slot,
      set,
      level: Number(raw.level) || 0,
      enhance: Number(raw.enhance) || 0,
      rank: String(raw.rank || raw.grade || ""),
      main: { type: mainType, value: normValue(mainType, main.value) },
      subs,
      equippedBy: equippedBy(raw, heroNames),
      equippedId: (() => {
        const id = raw.ingameEquippedId ?? raw.equippedById;
        return id == null || ["", "0", "undefined", "null"].includes(String(id)) ? null : String(id);
      })(),
      locked: Boolean(raw.locked ?? raw.l ?? false),
      // Nome da peça (a reforja reconhece a arma da Gaveleet, que não pode ser reforjada) e rolls, se vierem.
      ...(raw.name ? { name: String(raw.name) } : {}),
      ...(Object.keys(rolls).length ? { rolls } : {}),
      // Corrigido na leitura (peça que o gear.txt trouxe incompleta): vale conferir no jogo.
      ...(fixes.length || !Number(raw.level) ? { autoFix: fixes, noLevel: !Number(raw.level) } : {}),
    };
  } catch (e) {
    if (process.env.E7_DEBUG) console.log("item ignorado", raw?.code, e.message);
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
  text = text.replace(/^\uFEFF/, "");
  const data = JSON.parse(text);
  let raws = [];
  const heroNames: Record<string, any> = {};
  const owned = new Set<any>();
  const codeById: Record<string, any> = {};
  if (Array.isArray(data)) raws = data;
  else if (data && typeof data === "object") {
    raws = Array.isArray(data.items) ? [...data.items] : Array.isArray(data.equipamentos) ? [...data.equipamentos] : [];
    const seen = new Set<any>(raws.map((r) => String(r.id)));
    for (const h of data.heroes || []) {
      if (h?.id != null && h.name) heroNames[String(h.id)] = h.name;
      if (h?.code) owned.add(h.code);
      if (h?.code && h?.id != null) codeById[String(h.id)] = h.code;
      // Save do Fribbels: itens equipados podem vir só dentro do herói.
      for (const it of Object.values(h?.equipment || {})) {
        if (it && typeof it === "object" && !seen.has(String(it.id))) raws.push({ equippedByName: h.name, ...it });
      }
    }
  }
  const items = [];
  const ids = new Set<any>();
  raws.forEach((r, i) => {
    const it = parseItem(r, i, heroNames);
    if (!it) return;
    if (ids.has(it.id)) it.id = `${it.id}_${i}`;
    ids.add(it.id);
    items.push(it);
  });
  // Quantos itens cada herói (código) tem equipados: mostra quem já está buildado.
  const geared: Record<string, any> = {};
  for (const r of raws) {
    const id = r?.ingameEquippedId ?? r?.equippedById;
    const code = id != null ? codeById[String(id)] : null;
    if (code) geared[code] = (geared[code] || 0) + 1;
  }
  return { items, owned: [...owned].sort(), geared, heroCodeById: codeById, skipped: raws.length - items.length };
}

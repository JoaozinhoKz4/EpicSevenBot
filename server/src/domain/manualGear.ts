// Gear manual: para heróis que o gear.txt do Fribbels ainda não traz (ex.: Psyche no dia do lançamento).
// Para cada herói você diz que ele está na conta e quais peças ele usa: uma peça do seu inventário
// (do gear.txt, pelo id) ou uma peça digitada na mão. Fica em data/manual-gear.json e é juntado ao
// gear.txt em todas as abas (Builds, Prioridades, GvG, Arena, Draft).
import { SLOTS, normSet, normStat } from "./gear.js";
import { clone, userData } from "./context.js";

export const MANUAL_PREFIX = "manual:";
const SUB_KEYS = ["atk", "atk_pct", "hp", "hp_pct", "def", "def_pct", "spd", "chc", "chd", "eff", "efr"];
const MAINS = {
  weapon: ["atk"],
  helmet: ["hp"],
  armor: ["def"],
  necklace: ["atk", "atk_pct", "hp", "hp_pct", "def", "def_pct", "chc", "chd"],
  ring: ["atk", "atk_pct", "hp", "hp_pct", "def", "def_pct", "eff", "efr"],
  boots: ["atk", "atk_pct", "hp", "hp_pct", "def", "def_pct", "spd"],
};
export const manualRules = () => ({ slots: SLOTS, mains: MAINS, subs: SUB_KEYS });

/** Gear manual da conta atual (cópia: as funções abaixo mexem nela e salvam). */
export function loadManual() {
  const j = clone(userData().manual);
  return j && typeof j.heroes === "object" ? j : { heroes: {} };
}
function writeManual(data) {
  userData().save("manual", data);
}

const n = (v) => {
  const x = Number(String(v ?? "").replace(",", "."));
  return Number.isFinite(x) ? x : 0;
};

/** Valida uma peça digitada. Lança erro com mensagem em português. */
function cleanPiece(p, slot) {
  let set;
  try {
    const key = String(p.set || "").trim();
    try {
      set = normSet(`${key}set`);
    } catch {
      set = normSet(key);
    }
  } catch {
    throw new Error(`${slot}: escolha o conjunto (set)`);
  }
  let mainType;
  try {
    mainType = SUB_KEYS.includes(p.main?.type) ? p.main.type : normStat(p.main?.type);
  } catch {
    throw new Error(`${slot}: escolha o status principal`);
  }
  if (!MAINS[slot].includes(mainType)) throw new Error(`${slot}: status principal inválido para esse slot`);
  const mainValue = n(p.main?.value);
  if (mainValue <= 0) throw new Error(`${slot}: informe o valor do status principal`);
  const subs: Record<string, any> = {};
  for (const [k, v] of Object.entries(p.subs || {})) {
    if (!SUB_KEYS.includes(k)) continue;
    const x = n(v);
    if (x > 0) subs[k] = x;
  }
  if (Object.keys(subs).length > 4) throw new Error(`${slot}: no máximo 4 substatus`);
  if (subs[mainType]) throw new Error(`${slot}: o substatus não pode repetir o status principal`);
  return {
    slot,
    set,
    level: Math.min(100, Math.max(0, Math.round(n(p.level) || 85))),
    enhance: Math.min(15, Math.max(0, Math.round(n(p.enhance)))),
    rank: ["Normal", "Good", "Rare", "Heroic", "Epic"].includes(p.rank) ? p.rank : "Epic",
    main: { type: mainType, value: mainValue },
    subs,
  };
}

/**
 * Salva o herói manual. body = { owned: true, items: { weapon: {ref: "id"} | {set, main, subs, ...} | null, ... } }
 * Peça com ref precisa existir no inventário atual (itemIds).
 */
export function saveManualHero(code, body, itemIds = new Set<any>()) {
  if (!/^[a-z0-9_]{2,20}$/i.test(code)) throw new Error("Herói inválido.");
  const items: Record<string, any> = {};
  for (const slot of SLOTS) {
    const p = body?.items?.[slot];
    if (!p) continue;
    if (p.ref != null && p.ref !== "") {
      const ref = String(p.ref);
      if (!itemIds.has(ref)) throw new Error(`${slot}: essa peça não está no gear.txt atual`);
      items[slot] = { ref };
    } else {
      items[slot] = cleanPiece(p, slot);
    }
  }
  const data = loadManual();
  data.heroes[code] = { owned: body?.owned !== false, items, updatedAt: new Date().toISOString() };
  writeManual(data);
  return data.heroes[code];
}

export function deleteManualHero(code) {
  const data = loadManual();
  delete data.heroes[code];
  writeManual(data);
}

/**
 * Junta o manual ao gear lido do arquivo. Não altera `parsed`; devolve uma cópia.
 * Peça do inventário passa a contar como equipada no herói manual (sai de quem estava, se estava).
 */
export function applyManual(parsed, manual = loadManual(), nameOf = (c) => c) {
  const items = parsed.items.map((it) => ({ ...it }));
  const byId = new Map<any, any>(items.map((it) => [it.id, it]));
  const owned = new Set<any>(parsed.owned || []);
  const geared = { ...(parsed.geared || {}) };
  const heroCodeById = { ...(parsed.heroCodeById || {}) };
  const manualCodes = [];
  for (const [code, h] of Object.entries(manual.heroes || {})) {
    if (!h) continue;
    if (h.owned !== false) owned.add(code);
    const slots = Object.entries(h.items || {});
    if (!slots.length) continue;
    const hid = MANUAL_PREFIX + code;
    // Se o gear.txt já conhece o herói, as peças manuais substituem as dele nesse slot.
    const fileIds = Object.entries(heroCodeById)
      .filter(([, c]) => c === code)
      .map(([id]) => id);
    heroCodeById[hid] = code;
    manualCodes.push(code);
    const name = nameOf(code);
    let count = 0;
    for (const [slot, p] of slots) {
      for (const it of items)
        if (it.slot === slot && fileIds.includes(it.equippedId)) Object.assign(it, { equippedId: null, equippedBy: null });
      let it;
      if (p.ref) {
        it = byId.get(p.ref);
        if (!it) continue; // a peça sumiu num gear.txt novo
        if (it.equippedId && heroCodeById[it.equippedId] && geared[heroCodeById[it.equippedId]]) geared[heroCodeById[it.equippedId]]--;
      } else {
        it = { id: `m_${code}_${slot}`, ...p, locked: false, manual: true };
        items.push(it);
        byId.set(it.id, it);
      }
      Object.assign(it, { equippedId: hid, equippedBy: name });
      count++;
    }
    geared[code] = count;
  }
  return { ...parsed, items, owned: [...owned].sort(), geared, heroCodeById, manualCodes };
}

/** Peças do herói manual já resolvidas (para o editor). */
export function manualPayload(code, state) {
  const h = loadManual().heroes[code] || null;
  const hid = MANUAL_PREFIX + code;
  const equipped: Record<string, any> = {};
  for (const it of state.items) if (it.equippedId === hid) equipped[it.slot] = it;
  const ids = new Set<any>(state.items.map((i) => i.id));
  const missing = h
    ? Object.entries(h.items || {})
        .filter(([, p]) => p.ref && !ids.has(p.ref))
        .map(([slot]) => slot)
    : [];
  return { code, saved: h, equipped, missing };
}

// ---------- Gear.txt novo: o que ele já traz sai do cadastro manual ----------
const sameStats = (a, b) => {
  const ka = Object.keys(a || {}).filter((k) => a[k]);
  const kb = Object.keys(b || {}).filter((k) => b[k]);
  return ka.length === kb.length && ka.every((k) => Math.abs(Number(a[k]) - Number(b[k] || 0)) < 0.6);
};
/** A peça digitada é igual a uma peça do gear.txt (slot, conjunto, principal e substatus)? */
export function findSameItem(piece, items) {
  return (
    items.find(
      (it) =>
        it.slot === piece.slot &&
        it.set === piece.set &&
        it.main.type === piece.main.type &&
        Math.abs(it.main.value - piece.main.value) < 0.6 &&
        sameStats(it.subs, piece.subs),
    ) || null
  );
}

/**
 * Chamado ao enviar um gear.txt novo. Herói que o arquivo já traz sai do cadastro; dos outros,
 * saem as peças do inventário e as digitadas que agora existem no arquivo. Sem peça sobrando, sai o herói.
 * Devolve {removed: [códigos], trimmed: {código: [slots que saíram]}}.
 */
export function pruneManual(parsed) {
  const data = loadManual();
  const inFile = new Set<any>([...(parsed.owned || []), ...Object.values(parsed.heroCodeById || {})]);
  const removed = [];
  const trimmed: Record<string, any> = {};
  for (const [code, h] of Object.entries(data.heroes)) {
    if (inFile.has(code)) {
      removed.push(code);
      delete data.heroes[code];
      continue;
    }
    const keep: Record<string, any> = {};
    for (const [slot, p] of Object.entries(h.items || {})) {
      if (p.ref || findSameItem({ ...p, slot }, parsed.items)) (trimmed[code] ||= []).push(slot);
      else keep[slot] = p;
    }
    if (!Object.keys(keep).length) {
      removed.push(code);
      delete data.heroes[code];
    } else h.items = keep;
  }
  if (removed.length || Object.keys(trimmed).length) writeManual(data);
  return { removed, trimmed };
}

// ---------- Código para exportar/importar ----------
export const CODE_PREFIX = "E7GEAR1:";
const SLOT_OF = Object.fromEntries(SLOTS.map((s, i) => [s, i]));

/** Código da build: herói + 6 peças completas (as do inventário viram peças digitadas). */
export function exportCode(code, name, equipped) {
  const p = SLOTS.filter((s) => equipped[s]).map((s) => {
    const it = equipped[s];
    return [SLOT_OF[s], it.set, it.enhance, it.main.type, it.main.value, it.subs || {}];
  });
  const json = JSON.stringify({ h: code, n: name, p });
  return CODE_PREFIX + Buffer.from(json, "utf8").toString("base64url");
}

/** Lê o código. Cada peça vira {ref} se existir igual no gear.txt, senão peça digitada. */
export function importCode(text, items = []) {
  const raw = String(text || "")
    .trim()
    .replace(/\s+/g, "");
  if (!raw.startsWith(CODE_PREFIX)) throw new Error(`Código inválido: deve começar com ${CODE_PREFIX}`);
  let j;
  try {
    j = JSON.parse(Buffer.from(raw.slice(CODE_PREFIX.length), "base64url").toString("utf8"));
  } catch {
    throw new Error("Código inválido ou incompleto (copie ele inteiro).");
  }
  if (!/^[a-z0-9_]{2,20}$/i.test(j?.h || "") || !Array.isArray(j.p)) throw new Error("Código inválido.");
  const pieces: Record<string, any> = {};
  for (const row of j.p) {
    const [si, set, enhance, mainType, mainValue, subs] = row;
    const slot = SLOTS[si];
    if (!slot) continue;
    const piece = cleanPiece({ set, enhance, main: { type: mainType, value: mainValue }, subs }, slot);
    const same = findSameItem(piece, items);
    pieces[slot] = same ? { ref: same.id, item: same } : piece;
  }
  return { code: j.h, name: j.n || j.h, pieces };
}

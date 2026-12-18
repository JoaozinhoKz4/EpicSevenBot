// Regras do histórico, sem I/O: transforma o gear.txt na "foto" guardada, compara builds e calcula os status.
// Quem lê e grava as fotos (e guarda o cache) é o history.ts.
import crypto from "node:crypto";
import { loadHeroes } from "./data.js";
import { extrasBonus, heroBase, loadExtras } from "./extras.js";
import { SLOTS, parseGear } from "./gear.js";
import { applyFixes, loadFixes } from "./itemFixes.js";
import { MANUAL_PREFIX, applyManual } from "./manualGear.js";
import { compute, derived } from "./stats.js";

export const SLOT_ORDER = Object.fromEntries(SLOTS.map((s, i) => [s, i]));
/** Heróis do arquivo (id do jogo -> código, nome, estrelas). */
export function heroInfo(text) {
  const out: Record<string, any> = {};
  try {
    const data = JSON.parse(String(text).replace(/^\uFEFF/, ""));
    for (const h of data?.heroes || []) {
      if (h?.id == null) continue;
      out[String(h.id)] = { code: h.code || null, name: h.name || h.code || "?", stars: h.stars ?? null, awaken: h.awaken ?? null };
    }
  } catch {
    /* lista crua de itens: sem heróis */
  }
  return out;
}

export const compactItem = (it) => ({
  id: it.id,
  slot: it.slot,
  set: it.set,
  rank: it.rank,
  level: it.level,
  enhance: it.enhance,
  main: it.main,
  subs: Object.fromEntries(Object.entries(it.subs).map(([k, v]) => [k, Math.round(v * 10) / 10])),
  ...(it.autoFix?.length ? { autoFix: it.autoFix } : {}),
  ...(it.noLevel ? { noLevel: true } : {}),
  ...(it.fixed ? { fixed: true } : {}),
  ...(it.manual ? { manual: true } : {}),
});

export const SNAP_VERSION = 2;
export const fixesStamp = (fixes = loadFixes()) => crypto.createHash("sha1").update(JSON.stringify(fixes)).digest("hex").slice(0, 12);
export const nameOfCode = (code) => loadHeroes()[code]?.name || code;

/**
 * Transforma o gear.txt (+ ajustes de peças + gear manual) na foto guardada no histórico.
 * manual: conteúdo de data/manual-gear.json naquele momento (ou null).
 */
export function buildSnapshot(raw, { manual = null, fixes = loadFixes() } = {}) {
  const text = Buffer.isBuffer(raw) ? raw.toString("utf8") : String(raw);
  let parsed = applyFixes(parseGear(text), fixes);
  const info = heroInfo(text);
  if (manual && Object.keys(manual.heroes || {}).length) parsed = applyManual(parsed, manual, nameOfCode);
  const { items, heroCodeById } = parsed;
  // Herói do gear manual usa o id do herói no gear.txt (a cópia com mais estrelas), para a linha do tempo não se dividir.
  const realId: Record<string, any> = {};
  for (const [id, code] of Object.entries(heroCodeById || {})) {
    if (!id.startsWith(MANUAL_PREFIX)) continue;
    const copies = Object.entries(info)
      .filter(([, h]) => h.code === code)
      .sort((a, b) => (b[1].stars || 0) - (a[1].stars || 0) || (b[1].awaken || 0) - (a[1].awaken || 0));
    realId[id] = copies[0]?.[0] || id;
  }
  const heroes: Record<string, any> = {};
  for (const [id, h] of Object.entries(info)) heroes[id] = { ...h, items: [] };
  for (const [id, code] of Object.entries(heroCodeById || {})) {
    const hid = realId[id] || id;
    heroes[hid] ||= { code, name: nameOfCode(code), items: [] };
    if (realId[id] || id.startsWith(MANUAL_PREFIX)) heroes[hid].manual = true;
  }
  const owners: Record<string, any> = {};
  for (const it of items) {
    if (!it.equippedId) continue;
    const hid = realId[it.equippedId] || it.equippedId;
    owners[it.id] = hid;
    const h = (heroes[hid] ||= { code: heroCodeById?.[it.equippedId] || null, name: it.equippedBy || "?", items: [] });
    h.items.push(compactItem(it));
  }
  // Com gear manual, a peça manual substitui a do arquivo no mesmo slot: fica só uma por slot.
  for (const h of Object.values(heroes)) {
    const bySlot = new Map<any, any>();
    for (const it of h.items) if (!bySlot.has(it.slot) || it.manual) bySlot.set(it.slot, it);
    h.items = [...bySlot.values()].sort((a, b) => SLOT_ORDER[a.slot] - SLOT_ORDER[b.slot]);
  }
  return {
    v: SNAP_VERSION,
    fixes: fixesStamp(fixes),
    manual: manual && Object.keys(manual.heroes || {}).length ? manual : null,
    heroes,
    owners,
    itemIds: items.map((it) => it.id),
    itemCount: items.length,
  };
}

export const snapHash = (snap) =>
  crypto
    .createHash("sha1")
    .update(JSON.stringify([snap.heroes, snap.owners]))
    .digest("hex");
// Peça digitada no gear manual tem id fixo por slot: muda de build quando muda de status.
export const buildKey = (items) =>
  items
    .map((it) => (it.manual ? `${it.id}:${it.set}:${it.main.value}:${JSON.stringify(it.subs)}` : it.id))
    .sort()
    .join(",");

export function statsFor(code, items) {
  const catalog = loadHeroes();
  const sel = loadExtras()[code] || null;
  const base = (sel?.stars === 5 && heroBase(code, 5)) || catalog[code]?.base;
  if (!base || !items.length) return null;
  const st = compute(base, items, extrasBonus(code, sel) || {});
  const d = derived(st);
  return {
    ...Object.fromEntries(Object.entries(st).map(([k, v]) => [k, Math.round(v)])),
    ehp: Math.round(d.ehp),
    dmg: Math.round(d.dmg),
  };
}

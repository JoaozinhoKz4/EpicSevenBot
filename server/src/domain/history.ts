// Histórico de gear.txt por usuário: cada envio vira uma "foto" datada da conta.
// Com as fotos dá para ver a build de cada herói ao longo do tempo e remontar uma build antiga no jogo.
//
// data/history/<usuario>/index.json      lista das fotos (data, arquivo, contagens)
// data/history/<usuario>/<id>.json        builds de cada herói + dono de cada item naquela data
// data/history/<usuario>/<id>.txt.gz      o gear.txt original, compactado (para reprocessar no futuro)
//
// Cada foto é o gear.txt + ajustes de peças (data/item-fixes.json) + gear manual daquele momento.
// Ajustes de peça valem para o passado também: se mudarem, as fotos são refeitas a partir do .txt.gz.
import crypto from "node:crypto";
import zlib from "node:zlib";
import { loadHeroes } from "./data.js";
import { extrasLabel, loadExtras } from "./extras.js";
import { SLOTS } from "./gear.js";
import { userData } from "./context.js";
import { SNAP_VERSION, buildKey, buildSnapshot, fixesStamp, snapHash, statsFor } from "./historySnapshot.js";

export { buildSnapshot };

// As fotos ficam no banco, por conta: userData().history (list, getSnap, getRaw, saveSnap, add, remove).
const repo = () => userData().history;

// `user` fica nas assinaturas só para separar os caches; os dados vêm da conta da requisição.
export const listSnapshots = (_user) => repo().list();

const snapCache = new Map<any, any>(); // `${user}/${id}` -> snapshot
function loadSnapshot(user, id) {
  const k = `${user}/${id}`;
  if (!snapCache.has(k)) snapCache.set(k, repo().getSnap(id));
  return snapCache.get(k);
}

/** Foto refeita a partir do .txt.gz quando é de versão antiga ou os ajustes de peças mudaram. */
function freshSnapshot(user, id) {
  const snap = loadSnapshot(user, id);
  if (snap && snap.v === SNAP_VERSION && snap.fixes === fixesStamp()) return snap;
  const gz = repo().getRaw(id);
  if (!gz) return snap;
  try {
    const rebuilt = buildSnapshot(zlib.gunzipSync(gz), { manual: snap?.manual || null });
    repo().saveSnap(id, rebuilt);
    snapCache.set(`${user}/${id}`, rebuilt);
    return rebuilt;
  } catch {
    return snap;
  }
}

/**
 * Guarda uma foto no histórico.
 * kind "upload": gear.txt enviado agora (com o gear manual atual); "manual": você ajustou peças ou o gear manual;
 * "import": gear.txt antigo com a data escolhida (sem gear manual, que é de agora).
 * Não duplica: igual à foto mais recente (ou, no import, arquivo já guardado) não entra.
 */
export function recordUpload(user, raw, { file = "gear.txt", date = Date.now(), kind = "upload", manual = null, note = "" } = {}) {
  const buf = Buffer.isBuffer(raw) ? raw : Buffer.from(String(raw));
  const hash = crypto.createHash("sha1").update(buf).digest("hex");
  const list = listSnapshots(user);
  if (kind === "import") {
    const same = list.find((s) => s.hash === hash);
    if (same) return { saved: false, duplicate: true, entry: same };
  }
  const snap = buildSnapshot(buf, { manual: kind === "import" ? null : manual });
  const sh = snapHash(snap);
  const latest = list[list.length - 1];
  if (kind !== "import" && latest && (latest.snap === sh || (!latest.snap && latest.hash === hash && !snap.manual))) {
    return { saved: false, duplicate: true, entry: latest };
  }
  const id = `${new Date(date).toISOString().replace(/[:.]/g, "-")}_${(kind === "manual" ? sh : hash).slice(0, 6)}`;
  snapCache.set(`${user}/${id}`, snap);
  const entry = {
    id,
    date: new Date(date).toISOString(),
    file,
    hash,
    snap: sh,
    kind,
    ...(note ? { note } : {}),
    items: snap.itemCount,
    heroes: Object.keys(snap.heroes).length,
    geared: Object.values(snap.heroes).filter((h) => h.items.length).length,
    uploadedAt: new Date().toISOString(),
  };
  repo().add(entry, snap, zlib.gzipSync(buf));
  heroCache.delete(user);
  return { saved: true, duplicate: false, entry };
}

export function deleteSnapshot(user, id) {
  const list = listSnapshots(user);
  const i = list.findIndex((s) => s.id === id);
  if (i < 0) return false;
  repo().remove(id);
  snapCache.delete(`${user}/${id}`);
  heroCache.delete(user);
  return true;
}

/** Linha do tempo de cada herói: períodos em que a build (conjunto de itens) ficou igual. */
const heroCache = new Map<any, any>(); // user -> { stamp, timelines }
function timelines(user) {
  const list = listSnapshots(user);
  const stamp = list.map((s) => s.id).join("|") + fixesStamp();
  const hit = heroCache.get(user);
  if (hit?.stamp === stamp) return hit.timelines;
  const out: Record<string, any> = {}; // heroId -> { code, name, stars, periods: [{key, from, to, snaps, items}] }
  for (const s of list) {
    const snap = freshSnapshot(user, s.id);
    if (!snap) continue;
    for (const [hid, h] of Object.entries(snap.heroes)) {
      const t = (out[hid] ||= { id: hid, code: h.code, name: h.name, periods: [] });
      Object.assign(t, {
        code: h.code || t.code,
        name: h.name || t.name,
        stars: h.stars ?? t.stars,
        awaken: h.awaken ?? t.awaken,
        lastSeen: s.date,
        manual: Boolean(h.manual),
      });
      const key = buildKey(h.items);
      const last = t.periods[t.periods.length - 1];
      if (last && last.key === key) {
        Object.assign(last, { to: s.date, toId: s.id, items: h.items });
        last.snaps += 1;
      } else {
        t.periods.push({ key, from: s.date, fromId: s.id, to: s.date, toId: s.id, snaps: 1, items: h.items });
      }
    }
  }
  heroCache.set(user, { stamp, timelines: out });
  return out;
}

/** Menu de heróis: todos que aparecem no histórico, com quantas builds diferentes tiveram. */
export function heroMenu(user) {
  const list = listSnapshots(user);
  const latestId = list[list.length - 1]?.id;
  const catalog = loadHeroes();
  return Object.values(timelines(user))
    .map((t) => {
      const withGear = t.periods.filter((p) => p.items.length);
      const last = t.periods[t.periods.length - 1];
      return {
        id: t.id,
        code: t.code,
        name: catalog[t.code]?.name || t.name,
        stars: t.stars,
        icon: t.code ? `/api/icon/${t.code}` : null,
        builds: withGear.length,
        current: last?.items.length || 0,
        inLatest: last?.toId === latestId,
        lastChange: (withGear[withGear.length - 1] || last)?.from || null,
        manual: Boolean(t.manual),
        // Peças da build atual que vieram incompletas do gear.txt e ainda não foram conferidas.
        toCheck: (last?.items || []).filter((it) => (it.noLevel || it.autoFix?.length) && !it.fixed).length,
      };
    })
    .sort((a, b) => b.builds - a.builds || (b.lastChange || "").localeCompare(a.lastChange || "") || a.name.localeCompare(b.name));
}

/**
 * Builds de um herói ao longo do tempo (mais nova primeiro), com o estado de cada item na foto mais recente:
 * "here" (ainda está nele), "other" (está em outro herói), "free" (solto no inventário) ou "gone" (não existe mais).
 */
export function heroHistory(user, heroId) {
  const t = timelines(user)[heroId];
  if (!t) return null;
  const list = listSnapshots(user);
  const latest = list.length ? freshSnapshot(user, list[list.length - 1].id) : null;
  const latestIds = new Set<any>(latest?.itemIds || []);
  const latestItems = new Map<any, any>();
  for (const h of Object.values(latest?.heroes || {})) for (const it of h.items) latestItems.set(it.id, it);
  const nameOf = (hid) => {
    const h = latest?.heroes?.[hid];
    return h ? loadHeroes()[h.code]?.name || h.name : "outro herói";
  };
  const sel = loadExtras()[t.code] || null;
  const currentPeriod = t.periods[t.periods.length - 1];
  const currentBySlot = Object.fromEntries((currentPeriod?.items || []).map((it) => [it.slot, it.id]));

  const periods = t.periods.map((p, i) => {
    const prev = t.periods[i - 1];
    const prevIds = new Set<any>((prev?.items || []).map((it) => it.id));
    const items = p.items.map((it) => {
      const owner = latest?.owners?.[it.id];
      const status = !latestIds.has(it.id) ? "gone" : owner === heroId ? "here" : owner ? "other" : "free";
      const now = latestItems.get(it.id);
      return {
        ...it,
        status,
        owner: status === "other" ? nameOf(owner) : null,
        changed: i > 0 && !prevIds.has(it.id), // trocou em relação à build anterior
        sameAsNow: currentBySlot[it.slot] === it.id,
        nowEnhance: now && now.enhance !== it.enhance ? now.enhance : null,
      };
    });
    return {
      from: p.from,
      to: p.to,
      snaps: p.snaps,
      current: i === t.periods.length - 1,
      manual: p.items.some((it) => it.fixed || it.manual),
      items,
      stats: statsFor(t.code, p.items),
      missing: SLOTS.filter((s) => !p.items.some((it) => it.slot === s)),
    };
  });
  return {
    hero: {
      id: t.id,
      code: t.code,
      name: loadHeroes()[t.code]?.name || t.name,
      stars: t.stars,
      icon: t.code ? `/api/icon/${t.code}` : null,
    },
    extrasLabel: extrasLabel(sel),
    latestDate: list[list.length - 1]?.date || null,
    periods: periods.reverse(),
  };
}

/** Gear mais recente da conta: código do herói -> nº de peças equipadas (para as métricas de admin). */
export function latestHeroPieces(user) {
  const list = listSnapshots(user);
  const last = list[list.length - 1];
  if (!last) return null;
  const snap = loadSnapshot(user, last.id);
  const out: Record<string, any> = {};
  for (const h of Object.values(snap?.heroes || {})) {
    if (!h?.code) continue;
    out[h.code] = Math.max(out[h.code] || 0, h.items?.length || 0);
  }
  return out;
}

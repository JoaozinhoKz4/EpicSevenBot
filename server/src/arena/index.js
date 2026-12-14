// Aba Arena: defesas de Arena (4 heróis contra a IA) e os ataques que vencem cada uma.
// Não existe fonte pública com esses dados: o "Guia de Estratégia" do jogo (atualização de 19/02/2026)
// vem direto dos servidores da Smilegate para o cliente. Por isso a aba junta:
//  - o que você copia do Guia de Estratégia do jogo (time, % de vitória e nº de lutas);
//  - o resultado das suas lutas;
//  - os dados de GvG do E7GW para cada trio que está dentro da defesa (a GvG também é contra a IA);
//  - a leitura dos kits ("quem countera quem"), feita no navegador com o mesmo código da GvG.
// Tudo fica em data/arena/arena.json.
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "../data.js";
import { loadGvg, teamKey } from "../gvg/index.js";
import { store } from "../storage.js";

export const ARENA_DIR = path.join(DATA_DIR, "arena");
const ARENA_FILE = path.join(ARENA_DIR, "arena.json");
const MAX_DEF = 4;

const okCode = (c) => /^[a-z0-9_]{2,20}$/i.test(String(c));
const newId = (p) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

function read() {
  try {
    const raw = JSON.parse(store.readFileSync(ARENA_FILE, "utf8"));
    return { defenses: raw.defenses || [], records: raw.records || [] };
  } catch {
    return { defenses: [], records: [] };
  }
}
function write(db) {
  store.writeFileSync(ARENA_FILE, JSON.stringify(db, null, 1));
}

/** Lista de códigos de herói, sem repetir, com no mínimo `min` e no máximo `max`. */
export function cleanTeam(list, min, max) {
  const codes = [...new Set((Array.isArray(list) ? list : []).map(String).filter(okCode))];
  if (codes.length < min || codes.length > max) return null;
  return codes;
}

/** Todos os trios de uma defesa (4 heróis = 4 trios). */
export function triosOf(codes) {
  if (codes.length <= 3) return [codes];
  const out = [];
  for (let skip = 0; skip < codes.length; skip++) out.push(codes.filter((_, i) => i !== skip));
  return out;
}

/**
 * Ideias vindas da GvG: para cada trio da defesa que existe nos dados do E7GW, os times que mais o derrubam.
 * `left` = o herói da defesa que fica fora do trio (o ataque ainda precisa lidar com ele).
 */
export function gvgIdeas(codes, gvg, perTrio = 6) {
  if (!gvg) return [];
  const byId = new Map(gvg.defenses.map((d) => [d.id, d]));
  const out = [];
  for (const trio of triosOf(codes)) {
    const d = byId.get(teamKey(trio));
    if (!d) continue;
    const left = codes.filter((c) => !trio.includes(c));
    out.push({
      defId: d.id,
      trio,
      left,
      rank: d.rank,
      battles: d.battles,
      holdRate: d.holdRate,
      counters: d.counters
        .filter((c) => c.heroes.every((h) => h.code))
        .slice(0, perTrio)
        .map((c) => ({ heroes: c.heroes, key: c.key, w: c.w, l: c.l, battles: c.battles, rate: c.rate })),
      community: d.community.length,
    });
  }
  return out;
}

export function arenaPayload() {
  const db = read();
  let gvg = null;
  try {
    gvg = loadGvg();
  } catch { /* sem dados de GvG */ }
  const defenses = db.defenses.map((d) => ({ ...d, gvg: gvgIdeas(d.heroes, gvg) }));
  return {
    defenses,
    records: db.records,
    kits: gvg?.kits || {},
    artifacts: gvg?.artifacts || {},
    gvgReport: gvg ? { report: gvg.report, syncedAt: gvg.syncedAt, fromSync: gvg.fromSync } : null,
  };
}

/** Cria a defesa (ou devolve a que já existe com os mesmos heróis). */
export function addDefense({ heroes, label }) {
  const codes = cleanTeam(heroes, 2, MAX_DEF);
  if (!codes) throw new Error("Escolha os heróis da defesa (até 4).");
  const db = read();
  const id = teamKey(codes);
  let def = db.defenses.find((d) => d.id === id);
  if (!def) {
    def = { id, heroes: codes, label: String(label || "").trim().slice(0, 60) || null, at: new Date().toISOString() };
    db.defenses.push(def);
    write(db);
  }
  return def;
}

export function deleteDefense(id) {
  const db = read();
  const next = db.defenses.filter((d) => d.id !== id);
  if (next.length === db.defenses.length) return false;
  write({ defenses: next, records: db.records.filter((r) => r.defId !== id) });
  return true;
}

/**
 * Registro de ataque:
 *  - kind "guia": copiado do Guia de Estratégia do jogo (rate 0-100 ou 0-1, battles = nº de lutas).
 *    Um novo registro do mesmo time substitui o anterior (é sempre a foto mais nova do jogo).
 *  - kind "luta": uma luta sua (result win/loss).
 */
export function addRecord({ defId, attack, kind, rate, battles, result, text }) {
  const db = read();
  const def = db.defenses.find((d) => d.id === String(defId || ""));
  if (!def) throw new Error("Defesa não encontrada.");
  const team = cleanTeam(attack, 1, 4);
  if (!team) throw new Error("Escolha os heróis do ataque (até 4).");
  const note = String(text || "").trim().slice(0, 1000);
  const rec = { id: newId("r"), defId: def.id, attack: team, key: teamKey(team), kind: kind === "guia" ? "guia" : "luta", text: note || null, at: new Date().toISOString() };
  if (rec.kind === "guia") {
    let r = Number(String(rate ?? "").replace(",", "."));
    if (!Number.isFinite(r) || r < 0) throw new Error("Informe a % de vitória que o jogo mostra.");
    if (r > 1) r /= 100;
    if (r > 1) throw new Error("A % de vitória vai de 0 a 100.");
    const n = Math.round(Number(battles));
    rec.rate = r;
    rec.battles = Number.isFinite(n) && n > 0 ? n : null;
    db.records = db.records.filter((x) => !(x.kind === "guia" && x.defId === def.id && x.key === rec.key));
  } else {
    if (result !== "win" && result !== "loss") throw new Error("Marque se venceu ou perdeu.");
    rec.result = result;
  }
  db.records.push(rec);
  write(db);
  return rec;
}

export function deleteRecord(id) {
  const db = read();
  const next = db.records.filter((r) => r.id !== id);
  if (next.length === db.records.length) return false;
  write({ ...db, records: next });
  return true;
}

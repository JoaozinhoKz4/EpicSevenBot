// Aba GvG: defesas mais comuns da Guerra de Guildas e os times que as derrubam.
// Fontes: relatório "top 50 defesas" do e7bot (bot do Discord) publicado no E7GW (e7gw.xyz),
// e os relatos do EpicSevenBuilds (takinhaflix). O botão Sync baixa tudo de novo (sync.js);
// sem Sync, vale a cópia que vem com o bot (snapshot.json).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadHeroes, loadSamuh } from "../data.js";
import { loadCatalog } from "../heroes.js";
import { loadArtifacts, loadExtras } from "../extras.js";
import { GVG_DIR, GVG_FILE, cachedLookups, countersUrl, lookupKey, readKits } from "./sync.js";
import { clone, userData } from "../context.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SNAPSHOT = path.join(HERE, "snapshot.json");
const KITS_SNAPSHOT = path.join(HERE, "kits-snapshot.json");
const TAKINHA_GVG = "https://epicseven.takinhaflix.com/gvg";

const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "");
export const teamKey = (codes) => [...codes].sort().join("+");

let cache = null;
export function resetGvg() {
  cache = null;
}

function readRaw() {
  for (const f of [GVG_FILE, SNAPSHOT]) {
    try {
      return { raw: JSON.parse(fs.readFileSync(f, "utf8")), file: f };
    } catch { /* tenta a próxima */ }
  }
  throw new Error("Sem dados de GvG. Clique em Sync.");
}

function heroResolver() {
  const heroes = loadHeroes();
  const byName = new Map<any, any>(Object.values(heroes).map((h) => [norm(h.name), h]));
  for (const [code, p] of Object.entries(loadSamuh())) if (p?.nome && !byName.has(norm(p.nome))) byName.set(norm(p.nome), { code, name: p.nome });
  for (const c of Object.values(loadCatalog().heroes)) if (c?.name && !byName.has(norm(c.name))) byName.set(norm(c.name), { code: c.code, name: c.name });
  const missing = new Set<any>();
  const toHero = (name) => {
    const h = byName.get(norm(name));
    if (!h) missing.add(name);
    return { code: h?.code || null, name: h?.name || name };
  };
  return { toHero, missing };
}

/** Artefatos usados por herói: soluções do E7GW (GvG), builds do Samuh e o que você escolheu no editor. */
function artifactOptions(defenses, heroCodes) {
  const byName = new Map<any, any>(loadArtifacts().map((a) => [norm(a.name), a]));
  const opts = new Map<any, any>(); // code -> Map(artefato -> opção)
  const add = (hero, name, src, extra: any = {}) => {
    if (!hero || !name) return;
    const art = byName.get(norm(name));
    const m = opts.get(hero) || new Map<any, any>();
    const k = norm(name);
    const o = m.get(k) || { name: art?.name || name, code: art?.code || extra.code || null, gvg: 0, samuh: 0, mine: false, pt: null, examples: [] };
    if (src === "gvg") {
      o.gvg++;
      const ex = { level: extra.level ?? null, spd: extra.spd ?? null, sets: extra.sets || [] };
      if (o.examples.length < 3 && !o.examples.some((e) => JSON.stringify(e) === JSON.stringify(ex))) o.examples.push(ex);
    }
    if (src === "samuh") o.samuh++;
    if (src === "mine") o.mine = true;
    if (extra.pt) o.pt = extra.pt;
    if (!o.code && extra.code) o.code = extra.code;
    m.set(k, o);
    opts.set(hero, m);
  };
  for (const d of defenses) {
    for (const c of d.community) {
      for (const l of c.loadout) if (l.code && l.artifact) add(l.code, l.artifact.name, "gvg", { code: l.artifact.code, level: l.artifact.level, spd: l.spd, sets: l.sets });
    }
  }
  const samuh = loadSamuh();
  for (const code of heroCodes) {
    for (const cp of samuh[code]?.copias || []) for (const a of cp.artefatos || []) add(code, a.nome, "samuh", { pt: a.nome_pt });
  }
  const out: Record<string, any> = {};
  for (const [code, m] of opts) {
    out[code] = [...m.values()]
      .sort((a, b) => b.gvg * 3 + b.samuh - (a.gvg * 3 + a.samuh) || Number(b.mine) - Number(a.mine))
      .slice(0, 6);
  }
  return out;
}

/** Kits por código de herói: o que o Sync baixou; senão a cópia que vem com o bot (só os marcadores). */
function heroKits(toHero) {
  const out: Record<string, any> = {};
  let snap = { heroes: {} };
  try {
    snap = JSON.parse(fs.readFileSync(KITS_SNAPSHOT, "utf8"));
  } catch { /* sem cópia */ }
  for (const [name, t] of Object.entries(snap.heroes || {})) {
    const code = toHero(name).code;
    if (!code) continue;
    const tags: Record<string, any> = {};
    for (const [tag, idx] of Object.entries(t)) tags[tag] = String(idx).split("").map(Number);
    out[code] = { tags, skills: null };
  }
  for (const [name, k] of Object.entries(readKits().heroes || {})) {
    const code = toHero(name).code;
    if (code && k?.tags) out[code] = { tags: k.tags, skills: (k.skills || []).map((s) => ({ i: s.i, name: s.name, cd: s.cd, passive: s.passive })) };
  }
  return out;
}

/** Monta o payload da aba: nomes trocados pelos códigos do herodata. */
export function loadGvg() {
  if (cache) return cache;
  const { raw, file } = readRaw();
  const { toHero, missing } = heroResolver();
  const team = (names) => names.map(toHero);
  const idOf = (names) => teamKey(team(names).map((h) => h.code || h.name));
  const counter = (c) => {
    const heroes = team(c.heroes);
    return { heroes, key: teamKey(heroes.map((h) => h.code || h.name)), w: c.w, l: c.l, battles: c.w + c.l, rate: c.w / Math.max(1, c.w + c.l) };
  };
  const community = (c) => {
    const heroes = team(c.heroes);
    return { ...c, heroes, key: teamKey(heroes.map((h) => h.code || h.name)), loadout: (c.loadout || []).map((l) => ({ ...l, code: toHero(l.name).code })) };
  };
  const lookups = cachedLookups();
  const byId = new Map<any, any>();
  const defenses = [];
  const addDefense = (d) => {
    const hs = team(d.heroes);
    const id = teamKey(hs.map((h) => h.code || h.name));
    if (byId.has(id)) return byId.get(id);
    const lk = lookups[lookupKey(d.heroes)];
    const own = d.counters?.length || d.community?.length;
    const src = own ? d : lk || d;
    const def = {
      id,
      rank: d.rank ?? null,
      heroes: hs,
      battles: d.battles ?? null,
      holds: d.holds ?? null,
      holdRate: d.battles ? d.holds / d.battles : null,
      teams: d.teams ?? null,
      bestRate: d.bestRate ?? null,
      captured: src.captured || null,
      fetched: Boolean(own || lk),
      fetchedAt: own ? null : lk?.fetchedAt || null,
      counters: (src.counters || []).map(counter).sort((a, b) => b.battles - a.battles),
      community: (src.community || []).map(community),
      reports: [],
      url: countersUrl(d.heroes),
    };
    byId.set(id, def);
    defenses.push(def);
    return def;
  };
  for (const d of raw.defenses || []) addDefense(d);
  for (const d of raw.others || []) if (!byId.has(idOf(d.heroes))) addDefense(d);
  // Consultas feitas na hora (trios fora das listas).
  for (const lk of Object.values(lookups)) if (!byId.has(idOf(lk.heroes))) addDefense({ heroes: lk.heroes });
  // Relatos do EpicSevenBuilds: entram na defesa igual, ou criam uma nova.
  for (const t of raw.takinha || []) {
    const def = byId.get(idOf(t.heroes)) || addDefense({ heroes: t.heroes });
    def.reports = t.reports.map((r) => ({ ...counter(r), notes: r.notes || "" }));
  }

  const codes = new Set<any>();
  for (const d of defenses) for (const h of d.heroes) if (h.code) codes.add(h.code);
  for (const d of defenses) for (const c of [...d.counters, ...d.community, ...d.reports]) for (const h of c.heroes) if (h.code) codes.add(h.code);
  if (missing.size) console.warn(`GvG: heróis sem código no herodata: ${[...missing].join(", ")}`);
  cache = {
    label: raw.label,
    report: raw.report,
    syncedAt: raw.syncedAt || null,
    fromSync: file === GVG_FILE,
    sources: [
      { name: "E7GW — defesas mais comuns", url: "https://e7gw.xyz/defenses" },
      { name: "E7GW — busca de soluções", url: "https://e7gw.xyz/counters" },
      { name: "e7bot (bot do Discord que gera o relatório)", url: "https://www.e7bot.top/" },
      { name: "EpicSevenBuilds — GvG (relatos da comunidade)", url: TAKINHA_GVG },
    ],
    defenses,
    artifacts: artifactOptions(defenses, codes),
    kits: heroKits(toHero),
    missing: [...missing],
  };
  return cache;
}

/** Payload completo: dados + seus ataques e o artefato que você escolheu para cada herói (por conta). */
export function gvgPayload() {
  const base = loadGvg();
  return { ...base, artifacts: withMyArtifacts(base.artifacts), notes: loadNotes() };
}

/** Marca nas opções de artefato o que a conta atual escolheu no editor de bônus. */
function withMyArtifacts(options) {
  const extras = loadExtras();
  const out = { ...options };
  for (const [code, sel] of Object.entries(extras)) {
    if (!sel?.artifact || !out[code]) continue;
    const list = out[code].map((o) => ({ ...o }));
    const hit = list.find((o) => o.name === sel.artifact);
    if (hit) hit.mine = true;
    else list.push({ name: sel.artifact, code: null, gvg: 0, samuh: 0, mine: true, pt: null, examples: [] });
    out[code] = list.slice(0, 7);
  }
  return out;
}

// ---------- Seus ataques de GvG (por conta, no banco) ----------
export function loadNotes() {
  try {
    return clone(userData().notes) || [];
  } catch {
    return [];
  }
}
function saveNotes(list) {
  userData().save("notes", list);
}

const okCode = (c) => /^[a-z0-9_]{2,20}$/i.test(String(c));

/** Nota num ataque: `attack` = chave do time listado, ou `heroes` = seu próprio time (3 códigos). */
export function addNote({ defId, attack, heroes, text, result, artifacts }: Record<string, any>) {
  const t = String(text || "").trim().slice(0, 2000);
  const def = String(defId || "").slice(0, 80);
  if (!def) throw new Error("Defesa não informada.");
  const own = Array.isArray(heroes) ? heroes.map(String).filter(okCode).slice(0, 3) : [];
  const key = own.length === 3 ? teamKey(own) : String(attack || "").slice(0, 80);
  if (!key) throw new Error("Escolha os 3 heróis do ataque.");
  if (!t && !result) throw new Error("Escreva a nota ou marque se venceu.");
  const arts: Record<string, any> = {};
  for (const [code, name] of Object.entries(artifacts || {})) if (okCode(code) && name) arts[code] = String(name).slice(0, 60);
  const note = {
    id: `n${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    defId: def,
    attack: key,
    heroes: own.length === 3 ? own : null,
    text: t,
    result: result === "win" || result === "loss" ? result : null,
    artifacts: Object.keys(arts).length ? arts : null,
    at: new Date().toISOString(),
  };
  saveNotes([...loadNotes(), note]);
  return note;
}

export function deleteNote(id) {
  const list = loadNotes();
  const next = list.filter((n) => n.id !== id);
  if (next.length === list.length) return false;
  saveNotes(next);
  return true;
}

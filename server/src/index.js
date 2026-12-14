// API local do bot de builds.  npm start  ->  http://localhost:8777
import express from "express";
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defaultTarget, ensureData, heroList, loadHeroes, updateData } from "./data.js";
import { parseGear } from "./gear.js";
import { describeEquipped, optimizeMany } from "./optimizer.js";
import { iconSources, spineFile, spineManifest } from "./spine.js";
import { compute, derived } from "./stats.js";
import { autoUpdate, loadSeason, startUpdate, status as rtaStatus } from "./rta/store.js";
import { buildModel, heroCatalog, recommend } from "./rta/model.js";
import { autoUpdatePve, loadPve, pveStatus, startPveUpdate } from "./pve/store.js";
import { MODES as PVE_MODES } from "./pve/scrape.js";
import { FOCUS, TIERS, buildPriority } from "./priority.js";
import { CONSTELLATION } from "./pve/constellation.js";
import { addNote, deleteNote, gvgPayload, loadGvg, resetGvg } from "./gvg/index.js";
import { lookupDefense, startSync, syncStatus } from "./gvg/sync.js";
import { addDefense as addArenaDefense, addRecord as addArenaRecord, arenaPayload, deleteDefense as deleteArenaDefense, deleteRecord as deleteArenaRecord } from "./arena/index.js";
import { clearSessionCookie, ensureAdmin, hasUsers, listUsers, login, logout, register, requireAdmin, requireUser, revokeSessions, sessionUser, setSessionCookie, updateUser } from "./auth.js";
import { metricsReport, track, trackDraft } from "./metrics.js";
import { deleteSnapshot, heroHistory, heroMenu, latestHeroPieces, listSnapshots, recordUpload } from "./history.js";
import { applyFixes, deleteFix, loadFixes, saveFix } from "./itemFixes.js";
import { classList, elementList, loadCatalog } from "./heroes.js";
import { MANUAL_PREFIX, applyManual, deleteManualHero, exportCode, importCode, loadManual, manualPayload, manualRules, pruneManual, saveManualHero } from "./manualGear.js";
import { extrasBonus, extrasLabel, extrasPayload, heroBase, heroExtrasInfo, loadArtifacts, loadExtras, resetArtifacts, saveExtras } from "./extras.js";
import { DATA_DIR } from "./paths.js";
import { closeStorage, initStorage, store, usingDatabase } from "./storage.js";

const PORT = Number(process.env.PORT || 8777);
// No Docker o backend precisa escutar em 0.0.0.0; no uso local fica só na própria máquina.
const HOST = process.env.HOST || "127.0.0.1";
const CLIENT_DIST = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../client/dist");
const state = { items: [], owned: [], geared: {}, heroCodeById: {}, manualCodes: [], file: null, skipped: 0 };
// raw = o gear.txt como veio; state = gear.txt + gear manual (heróis/peças que o Fribbels ainda não traz).
let rawGear = { items: [], owned: [], geared: {}, heroCodeById: {}, skipped: 0 };
function heroName(code) {
  return loadHeroes()[code]?.name || heroList().find((h) => h.code === code)?.name || code;
}
// gear.txt como foi lido, antes dos ajustes de peças (para desfazer um ajuste).
let parsedGear = rawGear;
function setGear(parsed) {
  if (parsed !== rawGear) parsedGear = parsed;
  // Ajustes manuais de peças (data/item-fixes.json) valem antes do gear manual.
  parsed = applyFixes(parsedGear);
  rawGear = parsed;
  const { items, owned, geared, heroCodeById, manualCodes, skipped } = applyManual(parsed, loadManual(), heroName);
  Object.assign(state, { items, owned, geared, heroCodeById, manualCodes, skipped });
}
// O último gear enviado fica salvo em disco para sobreviver a reinícios do servidor.
const GEAR_FILE = path.join(DATA_DIR, "gear-atual.txt");
const GEAR_NAME_FILE = `${GEAR_FILE}.nome`;
function loadSavedGear() {
  try {
    if (!store.existsSync(GEAR_FILE)) return setGear(rawGear); // sem gear.txt, ainda vale o gear manual
    const parsed = parseGear(store.readFileSync(GEAR_FILE));
    const file = store.existsSync(GEAR_NAME_FILE) ? store.readFileSync(GEAR_NAME_FILE, "utf8") : "gear.txt";
    setGear(parsed);
    state.file = file;
    console.log(`Gear salvo carregado: ${file} (${parsed.items.length} itens, ${parsed.owned.length} heróis).`);
  } catch (e) {
    console.error("Não consegui ler o gear salvo:", e.message);
  }
}

// Herói "montado": tem pelo menos 4 peças equipadas no gear atual (gear.txt + gear manual).
const BUILT_MIN_PIECES = 4;
const builtCodes = () => Object.entries(state.geared || {}).filter(([, n]) => n >= BUILT_MIN_PIECES).map(([c]) => c).sort();

function summary() {
  const count = (key) => state.items.reduce((acc, it) => ((acc[it[key]] = (acc[it[key]] || 0) + 1), acc), {});
  return {
    file: state.file,
    total: state.items.length,
    plus15: state.items.filter((i) => i.enhance >= 15).length,
    equipped: state.items.filter((i) => i.equippedBy).length,
    manual: state.manualCodes.map((code) => ({ code, name: heroName(code) })),
    skipped: state.skipped,
    bySlot: count("slot"),
    bySet: count("set"),
    owned: state.owned,
    built: builtCodes(),
  };
}

const app = express();
app.use(["/api/gear", "/api/history/import"], express.raw({ type: "*/*", limit: "50mb" }));
app.use(express.json({ limit: "10mb" }));

app.get("/api/heroes", (_req, res) => res.json(heroList()));
// Tipos (elementos e classes) que o app mostra: os conhecidos + qualquer um novo que veio nos dados.
app.get("/api/meta", (_req, res) => {
  const list = heroList();
  const cat = loadCatalog();
  res.json({
    elements: elementList(list.map((h) => h.attribute)),
    classes: classList(list.map((h) => h.role)),
    catalog: { source: cat.source, collected: cat.collected, newHeroes: list.filter((h) => h.isNew).map((h) => h.name) },
  });
});
// Ícone do elemento (do EpicSevenBuilds), com cache em data/icons/elements.
app.get("/api/element-icon/:el", async (req, res) => {
  const el = String(req.params.el).toLowerCase();
  if (!/^[a-z]{2,16}$/.test(el)) return res.status(400).end();
  const dir = path.join(ICON_DIR, "elements");
  try {
    let file = path.join(dir, `${el}.webp`);
    if (!fs.existsSync(file)) {
      file = null;
      for (const url of [`https://epicseven.takinhaflix.com/assets/icons/img_cm_icon_prom${el}.webp`, `https://epicseven.takinhaflix.com/static/jogo/img_cm_icon_prom${el}.webp`]) {
        const r = await fetch(url, { signal: AbortSignal.timeout(15000) }).catch(() => null);
        if (!r?.ok || !/image/.test(r.headers.get("content-type") || "")) continue;
        fs.mkdirSync(dir, { recursive: true });
        file = path.join(dir, `${el}.webp`);
        fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()));
        break;
      }
    }
    if (!file) return res.status(404).end();
    res.set("Cache-Control", "public, max-age=604800").sendFile(file);
  } catch {
    res.status(404).end();
  }
});
// Alvo inicial; se você já salvou artefato/imprint/EE do herói, o bônus vem deles.
app.get("/api/target/:code", (req, res) => {
  const t = defaultTarget(req.params.code);
  const sel = loadExtras()[t.code];
  if (sel) Object.assign(t, { bonus: extrasBonus(t.code, sel), extras: sel, ...(sel.stars === 5 && heroBase(t.code, 5) ? { base: heroBase(t.code, 5) } : {}) });
  res.json(t);
});

// ---------- Artefato, imprint e EE ----------
app.get("/api/artifacts", (_req, res) => {
  res.set("Cache-Control", "public, max-age=3600").json(loadArtifacts().map(({ name, rarity, role, stats }) => ({ name, rarity, role, stats })));
});
app.get("/api/extras/:code", (req, res) => {
  res.json(extrasPayload(String(req.params.code)));
});
app.put("/api/extras/:code", (req, res) => {
  const code = String(req.params.code);
  if (!/^[a-z0-9_]{2,20}$/i.test(code)) return res.status(400).json({ error: "Herói inválido." });
  saveExtras(code, req.body || {});
  resetGvg(); // o artefato escolhido aparece nas opções da aba GvG
  res.json(extrasPayload(code));
});
app.get("/api/gear", (_req, res) => res.json(summary()));

// ---------- Gear manual (heróis/peças que o gear.txt ainda não traz) ----------
app.get("/api/manual-gear", (_req, res) => {
  const m = loadManual();
  res.json({
    rules: manualRules(),
    hasFile: rawGear.items.length > 0,
    heroes: Object.keys(m.heroes).map((code) => ({ code, name: heroName(code), ...manualPayload(code, state) })),
  });
});
app.get("/api/manual-gear/:code", (req, res) => res.json({ rules: manualRules(), name: heroName(String(req.params.code)), ...manualPayload(String(req.params.code), state) }));
// Inventário do gear.txt para escolher peças: por slot, com quem usa hoje.
app.get("/api/manual-gear-inventory/:slot", (req, res) => {
  const slot = String(req.params.slot);
  const set = String(req.query.set || "");
  const main = String(req.query.main || "");
  const list = rawGear.items
    .filter((it) => it.slot === slot && (!set || it.set === set) && (!main || it.main.type === main))
    .map((it) => {
      const now = state.items.find((x) => x.id === it.id);
      return { id: it.id, slot: it.slot, set: it.set, level: it.level, enhance: it.enhance, rank: it.rank, main: it.main, subs: it.subs, equippedBy: now?.equippedBy || null };
    })
    .sort((a, b) => (b.enhance - a.enhance) || ((b.subs.spd || 0) - (a.subs.spd || 0)));
  res.json({ total: list.length, items: list.slice(0, 300) });
});
app.put("/api/manual-gear/:code", (req, res) => {
  try {
    const code = String(req.params.code);
    saveManualHero(code, req.body || {}, new Set(rawGear.items.map((i) => i.id)));
    setGear(rawGear);
    resetGvg();
    recordManualChange(req, `Gear manual: ${heroName(code)}`);
    res.json({ ...manualPayload(code, state), name: heroName(code), gear: summary() });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});
// Código para levar a build para outro lugar (ou guardar): E7GEAR1:...
app.get("/api/manual-gear/:code/export", (req, res) => {
  const code = String(req.params.code);
  const { equipped } = manualPayload(code, state);
  if (!Object.keys(equipped).length) return res.status(400).json({ error: "Esse herói não tem peças salvas no gear manual." });
  res.json({ text: exportCode(code, heroName(code), equipped) });
});
// Lê um código: não salva, só devolve as peças para o editor (peça igual no gear.txt vira "do inventário").
app.post("/api/manual-gear-import", (req, res) => {
  try {
    const r = importCode(req.body?.text, rawGear.items);
    res.json({ ...r, name: heroName(r.code) });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});
app.delete("/api/manual-gear/:code", (req, res) => {
  deleteManualHero(String(req.params.code));
  setGear(rawGear);
  resetGvg();
  recordManualChange(req, `Gear manual removido: ${heroName(String(req.params.code))}`);
  res.json({ gear: summary() });
});

app.post("/api/gear", (req, res) => {
  try {
    const parsed = parseGear(req.body);
    // O que o arquivo novo já traz sai do gear manual (herói reconhecido ou peça que agora existe nele).
    const pruned = pruneManual(parsed);
    setGear(parsed);
    state.file = decodeURIComponent(req.get("X-File-Name") || "gear.txt");
    state.lastPrune = { removed: pruned.removed.map(heroName), trimmed: Object.keys(pruned.trimmed).map(heroName) };
    try {
      store.writeFileSync(GEAR_FILE, req.body);
      store.writeFileSync(GEAR_NAME_FILE, state.file);
    } catch (e) {
      console.error("Não consegui salvar o gear:", e.message);
    }
    // Logado: cada envio vira uma foto datada no histórico de builds.
    const user = sessionUser(req);
    let history = null;
    if (user) {
      try {
        history = recordUpload(user.key, req.body, { file: state.file, manual: loadManual() });
      } catch (e) {
        console.error("Não consegui guardar no histórico:", e.message);
      }
    }
    res.json({ ...summary(), history, manualPruned: state.lastPrune });
  } catch (e) {
    res.status(400).json({ error: `Não consegui ler o arquivo: ${e.message}` });
  }
});

/**
 * Imprint do herói: o da build do Samuh (grau e modo) e o que você salvou no editor, com o valor
 * em status. Modo "time" (equipe) não entra nos status do herói; sem modo informado, conta como foco no herói.
 */
function imprintInfo(t, sel) {
  const info = heroExtrasInfo(t.code);
  const grade = (g) => info.imprint?.grades.find((x) => x.grade === g) || null;
  const s = t.source === "samuh" ? t.imprint : null;
  let samuh = null;
  if (s?.grade) {
    const g = grade(s.grade);
    const self = s.mode !== "time";
    samuh = { grade: s.grade, mode: s.mode, counted: s.counted, bonus: s.bonus, self, key: self ? g?.key || null : null, value: self ? g?.value || 0 : 0 };
  }
  const mine = sel?.imprint ? { grade: sel.imprint, key: grade(sel.imprint)?.key || null, value: grade(sel.imprint)?.value || 0 } : null;
  if (!samuh && !mine) return null;
  return { samuh, mine, usingMine: Boolean(sel) };
}

/** Itens que estão em cada herói agora, por código (com cópias repetidas, a que tem mais itens). */
function equippedByCode() {
  const byId = new Map();
  for (const it of state.items) {
    if (!it.equippedId) continue;
    if (!byId.has(it.equippedId)) byId.set(it.equippedId, []);
    byId.get(it.equippedId).push(it);
  }
  const out = {};
  for (const [id, items] of byId) {
    const code = state.heroCodeById?.[id];
    if (code && (id.startsWith(MANUAL_PREFIX) || !(out[code] && out[code].length >= items.length))) out[code] = items;
  }
  return out;
}

app.post("/api/optimize", (req, res) => {
  if (!state.items.length) return res.status(400).json({ error: "Envie um arquivo de gear primeiro." });
  const { targets = [], options = {} } = req.body || {};
  track(sessionUser(req)?.key, "build", targets.map((t) => t?.code));
  // Artefato/imprint/EE salvos valem mais que o bônus digitado no alvo.
  const saved = loadExtras();
  const prepared = targets.map((t) => {
    if (!t?.code) return { on: t, off: null, imp: null };
    const sel = saved[t.code];
    const base5 = sel?.stars === 5 ? heroBase(t.code, 5) : null;
    const imp = imprintInfo(t, sel);
    const make = (noImprint) => {
      let bonus;
      if (sel) bonus = extrasBonus(t.code, noImprint ? { ...sel, imprint: null } : sel);
      else {
        // Bônus do Samuh sem o imprint, e o imprint (foco no herói) somado de novo se estiver ligado.
        bonus = { ...(t.bonus || {}) };
        if (imp?.samuh?.counted) for (const [k, v] of Object.entries(imp.samuh.bonus || {})) bonus[k] = (Number(bonus[k]) || 0) - Number(v);
        if (!noImprint && imp?.samuh?.self && imp.samuh.key) bonus[imp.samuh.key] = (Number(bonus[imp.samuh.key]) || 0) + imp.samuh.value;
      }
      // Sem imprint, a referência também perde o imprint que o Samuh tinha no herói.
      let ref = t.ref;
      if (noImprint && ref && imp?.samuh?.self && imp.samuh.key) {
        const [stat, pct] = imp.samuh.key.endsWith("_pct") ? [imp.samuh.key.slice(0, -4), true] : [imp.samuh.key, false];
        const delta = pct ? (Number(t.base?.[stat]) || 0) * imp.samuh.value / 100 : imp.samuh.value;
        if (ref[stat] != null) ref = { ...ref, [stat]: Math.round((Number(ref[stat]) - delta) * 10) / 10 };
      }
      return { ...t, bonus, ref, ...(base5 ? { base: base5 } : {}) };
    };
    // Só faz sentido a versão sem imprint se algum imprint entra nos status do herói.
    const applies = Boolean((imp?.samuh?.self && imp.samuh.key) || (imp?.usingMine && imp.mine?.key));
    return { on: make(false), off: applies ? make(true) : null, imp };
  });
  const byCode = Object.fromEntries(prepared.filter((p) => p.on?.code).map((p) => [p.on.code, p]));
  const results = optimizeMany(prepared.map((p) => p.on), state.items, { ...options, equipped: equippedByCode() }).map((r) => {
    const p = byCode[r.code];
    if (!p?.imp) return { ...r, imprint: null };
    // Mesmas peças, recalculadas sem o imprint (para o botão na build, sem rodar o otimizador de novo).
    const off = p.off && {
      ref: p.off.ref,
      builds: (r.builds || []).map((b) => describeEquipped(p.off, b.items)),
      equipped: r.equipped ? describeEquipped(p.off, r.equipped.items) : null,
    };
    return { ...r, imprint: { ...p.imp, applies: Boolean(p.off) }, noImprint: off || null };
  });
  res.json({ results });
});

app.post("/api/update-data", async (_req, res) => {
  const out = await updateData();
  resetArtifacts();
  resetGvg();
  res.json(out);
});

// ---------- Simulador de draft de RTA ----------
const models = new Map(); // temporada -> { fetchedAt, model }
function rtaModel(season) {
  const data = loadSeason(season || null);
  if (!data) return null;
  const hit = models.get(data.season);
  if (hit?.fetchedAt === data.fetchedAt) return hit.model;
  const model = buildModel(data);
  models.set(data.season, { fetchedAt: data.fetchedAt, model });
  return model;
}
const noData = (res) => res.status(409).json({ error: "Ainda não há dados de RTA. Clique em Atualizar dados e aguarde o download.", status: rtaStatus() });

// Ícone de herói (rosto): baixa uma vez e guarda em data/icons.
const ICON_DIR = path.join(DATA_DIR, "icons");
app.get("/api/icon/:code", async (req, res) => {
  const code = String(req.params.code);
  if (!/^[a-z0-9_]{2,20}$/i.test(code)) return res.status(400).end();
  try {
    let file = ["webp", "png"].map((e) => path.join(ICON_DIR, `${code}.${e}`)).find((f) => fs.existsSync(f));
    if (!file) {
      const sources = [...iconSources(code), loadHeroes()[code]?.iconSrc].filter(Boolean);
      for (const url of sources) {
        const r = await fetch(url).catch(() => null);
        if (!r?.ok) continue;
        const ext = /webp/.test(r.headers.get("content-type") || url) ? "webp" : "png";
        fs.mkdirSync(ICON_DIR, { recursive: true });
        file = path.join(ICON_DIR, `${code}.${ext}`);
        fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()));
        break;
      }
    }
    if (!file) return res.status(404).end();
    res.set("Cache-Control", "public, max-age=604800").sendFile(file);
  } catch {
    res.status(404).end();
  }
});

// Animações Spine dos personagens (arquivos espelhados com cache em data/spine).
app.get("/api/spine/manifest", async (_req, res) => {
  try {
    res.set("Cache-Control", "public, max-age=3600").json(await spineManifest());
  } catch (e) {
    console.warn("Animações indisponíveis:", e.message);
    res.json({});
  }
});
app.get("/api/spine/rig/:rig/:file", async (req, res) => {
  try {
    const file = await spineFile(req.params.rig, req.params.file);
    if (!file) return res.status(400).end();
    res.set("Cache-Control", "public, max-age=2592000").sendFile(file);
  } catch {
    res.status(404).end();
  }
});

app.get("/api/rta/status", (_req, res) => res.json(rtaStatus()));
app.post("/api/rta/update", (req, res) => res.json({ started: startUpdate(req.body?.season || null), status: rtaStatus() }));
app.get("/api/rta/heroes", (req, res) => {
  const m = rtaModel(req.query.season);
  if (!m) return noData(res);
  res.json({ season: m.data.season, seasonName: m.data.seasonName, fetchedAt: m.data.fetchedAt, gamesCount: m.data.gamesCount, heroes: heroCatalog(m) });
});
app.post("/api/rta/recommend", (req, res) => {
  const { season, state: draft, onlyOwned, onlyBuilt } = req.body || {};
  const m = rtaModel(season);
  if (!m) return noData(res);
  // Montados filtram mais que "da conta": se os dois estiverem ligados, vale o de montados.
  const pool = onlyBuilt ? new Set(builtCodes()) : new Set(state.owned || []);
  const rec = recommend(m, draft, { owned: pool, onlyOwned: Boolean(onlyOwned || onlyBuilt) });
  trackDraft(sessionUser(req)?.key || null, rec);
  res.json(rec);
});

// ---------- Prioridade de build (RTA + PVE) ----------
/**
 * Status atuais de cada herói com o equipamento que está nele no gear salvo
 * (base + itens + sets + artefato/imprint/EE salvos por você; o gear.txt não traz esses três).
 * Com cópias repetidas do mesmo herói, vale a que tem mais itens.
 */
function currentBuilds(catalog) {
  const byId = new Map();
  for (const it of state.items) {
    if (!it.equippedId) continue;
    if (!byId.has(it.equippedId)) byId.set(it.equippedId, []);
    byId.get(it.equippedId).push(it);
  }
  const out = {};
  const extras = loadExtras();
  for (const [id, items] of byId) {
    const code = state.heroCodeById?.[id];
    const base = (extras[code]?.stars === 5 && heroBase(code, 5)) || catalog[code]?.base;
    if (!code || !base || (out[code] && out[code].items.length >= items.length && !id.startsWith(MANUAL_PREFIX))) continue;
    const sel = extras[code] || null;
    const stats = compute(base, items, extrasBonus(code, sel) || {});
    const d = derived(stats);
    out[code] = {
      extras: sel,
      extrasLabel: extrasLabel(sel),
      stats: Object.fromEntries(Object.entries(stats).map(([k, v]) => [k, Math.round(v)])),
      ehp: Math.round(d.ehp),
      dmg: Math.round(d.dmg),
      items: items.map((it) => ({ slot: it.slot, set: it.set, enhance: it.enhance })),
    };
  }
  return out;
}

app.get("/api/priority", (_req, res) => {
  const rta = loadSeason(null);
  const pve = loadPve();
  const catalog = loadHeroes();
  let gvg = null;
  try { gvg = loadGvg(); } catch { /* sem dados de GvG */ }
  const heroes = buildPriority({ owned: state.owned, geared: state.geared, catalog, rta, pve, gvg });
  const builds = currentBuilds(catalog);
  for (const h of heroes) h.build = builds[h.code] || null;
  res.json({
    tiers: TIERS,
    focus: FOCUS,
    heroes,
    gvg: gvg ? { label: gvg.label, report: gvg.report, syncedAt: gvg.syncedAt, defenses: gvg.defenses.length } : null,
    rta: rta ? { seasonName: rta.seasonName, fetchedAt: rta.fetchedAt, games: rta.gamesCount } : null,
    pve: {
      ...pveStatus(),
      modes: Object.fromEntries(
        Object.entries(PVE_MODES).map(([k, m]) => {
          const d = pve?.modes?.[k];
          return [k, { label: m.label, stages: d?.stages || 0, from: d?.from || null, to: d?.to || null }];
        }),
      ),
      constellation: { label: CONSTELLATION.label, bosses: CONSTELLATION.bosses.length, updated: CONSTELLATION.updated },
    },
    rtaJob: rtaStatus().job,
  });
});
app.post("/api/pve/update", (_req, res) => res.json({ started: startPveUpdate(), status: pveStatus() }));

// GvG: defesas mais comuns e os ataques que as derrubam (cópia do relatório do e7bot via E7GW).
app.get("/api/gvg", (_req, res) => res.json({ ...gvgPayload(), sync: syncStatus() }));
app.get("/api/gvg/sync", (_req, res) => res.json(syncStatus()));
app.post("/api/gvg/sync", (_req, res) => res.json({ started: startSync(resetGvg), status: syncStatus() }));
// Busca no E7GW os ataques de uma defesa fora do top 50 (ou de um trio digitado).
app.post("/api/gvg/lookup", async (req, res) => {
  const names = Array.isArray(req.body?.names) ? req.body.names.map(String).filter(Boolean).slice(0, 3) : [];
  if (names.length !== 3) return res.status(400).json({ error: "Informe os 3 heróis da defesa." });
  try {
    await lookupDefense(names);
    resetGvg();
    const id = loadGvg().defenses.find((d) => d.heroes.map((h) => h.name.toLowerCase()).sort().join("|") === names.map((n) => n.toLowerCase()).sort().join("|"))?.id;
    res.json({ ...gvgPayload(), sync: syncStatus(), id });
  } catch (e) {
    console.error("Consulta ao E7GW falhou:", e);
    res.status(502).json({ error: "Não consegui buscar essa defesa no E7GW agora. Tente de novo mais tarde." });
  }
});
app.post("/api/gvg/notes", (req, res) => {
  try {
    const note = addNote(req.body || {});
    track(sessionUser(req)?.key, "team", note.heroes || []);
    res.json({ note, notes: gvgPayload().notes });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});
app.delete("/api/gvg/notes/:id", (req, res) => {
  deleteNote(String(req.params.id));
  res.json({ notes: gvgPayload().notes });
});

// Arena: suas defesas de Arena e os ataques (Guia de Estratégia do jogo, suas lutas e ideias da GvG).
const arenaRoute = (fn) => (req, res) => {
  try {
    const out = fn(req);
    res.json({ ...arenaPayload(), ...out });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
};
app.get("/api/arena", (_req, res) => res.json(arenaPayload()));
app.post("/api/arena/defenses", arenaRoute((req) => ({ id: addArenaDefense(req.body || {}).id })));
app.delete("/api/arena/defenses/:id", arenaRoute((req) => ({ deleted: deleteArenaDefense(String(req.params.id)) })));
app.post("/api/arena/records", arenaRoute((req) => {
  const record = addArenaRecord(req.body || {});
  if (record.kind === "luta") track(sessionUser(req)?.key, "team", record.attack);
  return { record };
}));
app.delete("/api/arena/records/:id", arenaRoute((req) => ({ deleted: deleteArenaRecord(String(req.params.id)) })));

// Ícone de artefato: baixa uma vez e guarda em data/icons/artifacts.
const ART_ICON_DIR = path.join(ICON_DIR, "artifacts");
app.get("/api/artifact-icon/:code", async (req, res) => {
  const code = String(req.params.code);
  if (!/^[a-z0-9_]{2,20}$/i.test(code)) return res.status(400).end();
  try {
    let file = ["webp", "png"].map((e) => path.join(ART_ICON_DIR, `${code}.${e}`)).find((f) => fs.existsSync(f));
    if (!file) {
      const sources = [`https://epicseven.takinhaflix.com/assets/icons/artifact_${code}_ico.webp`, `https://e7gw.xyz/img/artifacts/${code}.png`];
      for (const url of sources) {
        const r = await fetch(url, { signal: AbortSignal.timeout(15000) }).catch(() => null);
        const type = r?.headers.get("content-type") || "";
        if (!r?.ok || !/image/.test(type)) continue;
        fs.mkdirSync(ART_ICON_DIR, { recursive: true });
        file = path.join(ART_ICON_DIR, `${code}.${/webp/.test(type) ? "webp" : "png"}`);
        fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()));
        break;
      }
    }
    if (!file) return res.status(404).end();
    res.set("Cache-Control", "public, max-age=604800").sendFile(file);
  } catch {
    res.status(404).end();
  }
});

// ---------- Login local e histórico de builds ----------
// Ao entrar pela primeira vez, o gear que já estava salvo vira a primeira foto do histórico.
function seedHistory(user) {
  try {
    if (listSnapshots(user.key).length || !store.existsSync(GEAR_FILE)) return;
    recordUpload(user.key, store.readFileSync(GEAR_FILE), { file: state.file || "gear.txt", date: store.mtimeMs(GEAR_FILE), manual: loadManual() });
  } catch (e) {
    console.error("Não consegui importar o gear salvo para o histórico:", e.message);
  }
}
const authRoute = (fn) => (req, res) => {
  try {
    const { token, user } = fn(req.body?.name, req.body?.password);
    setSessionCookie(res, token);
    seedHistory(user);
    res.json({ user: { name: user.name, role: user.role } });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
};
app.get("/api/auth/me", (req, res) => {
  const u = sessionUser(req);
  res.json({ user: u ? { name: u.name, role: u.role } : null, hasUsers: hasUsers() });
});
app.post("/api/auth/register", authRoute(register));
app.post("/api/auth/login", authRoute(login));
app.post("/api/auth/logout", (req, res) => {
  logout(sessionUser(req)?.token);
  clearSessionCookie(res);
  res.json({ ok: true });
});
// Ajuste manual (de peça ou do gear manual) também entra no histórico, com a data de agora.
function recordManualChange(req, note) {
  const user = sessionUser(req);
  if (!user || !store.existsSync(GEAR_FILE)) return null;
  try {
    return recordUpload(user.key, store.readFileSync(GEAR_FILE), { file: state.file || "gear.txt", kind: "manual", manual: loadManual(), note });
  } catch (e) {
    console.error("Não consegui guardar o ajuste no histórico:", e.message);
    return null;
  }
}

// ---------- Ajuste de peças que o gear.txt traz erradas (nível 0, principal zerado, set novo) ----------
const pieceView = (it) => it && ({ id: it.id, slot: it.slot, set: it.set, level: it.level, enhance: it.enhance, rank: it.rank, main: it.main, subs: it.subs, autoFix: it.autoFix || [], noLevel: Boolean(it.noLevel) });
app.get("/api/item-fix/:id", (req, res) => {
  const id = String(req.params.id);
  const orig = parsedGear.items.find((it) => it.id === id);
  if (!orig) return res.status(404).json({ error: "Essa peça não está no gear.txt atual." });
  const now = state.items.find((it) => it.id === id);
  res.json({ original: pieceView(orig), current: pieceView(now), fix: loadFixes()[id] || null, equippedBy: now?.equippedBy || null });
});
app.put("/api/item-fix/:id", (req, res) => {
  try {
    const id = String(req.params.id);
    const fix = saveFix(parsedGear.items.find((it) => it.id === id), req.body || {});
    setGear(parsedGear);
    resetGvg();
    const history = recordManualChange(req, "Ajuste de peça");
    res.json({ fix, current: pieceView(state.items.find((it) => it.id === id)), gear: summary(), history });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});
app.delete("/api/item-fix/:id", (req, res) => {
  deleteFix(String(req.params.id));
  setGear(parsedGear);
  resetGvg();
  const history = recordManualChange(req, "Ajuste de peça desfeito");
  res.json({ gear: summary(), history });
});

app.get("/api/history", requireUser, (req, res) => res.json({ snapshots: listSnapshots(req.user.key).slice().reverse(), heroes: heroMenu(req.user.key) }));
app.get("/api/history/hero/:id", requireUser, (req, res) => {
  const h = heroHistory(req.user.key, String(req.params.id));
  if (!h) return res.status(404).json({ error: "Esse herói não aparece no seu histórico." });
  res.json(h);
});
// Gear.txt antigo: entra no histórico com a data informada, sem trocar o gear atual.
app.post("/api/history/import", requireUser, (req, res) => {
  try {
    const date = Number(req.get("X-File-Date")) || Date.now();
    const out = recordUpload(req.user.key, req.body, { file: decodeURIComponent(req.get("X-File-Name") || "gear.txt"), date, kind: "import" });
    res.json(out);
  } catch (e) {
    res.status(400).json({ error: `Não consegui ler o arquivo: ${e.message}` });
  }
});
app.delete("/api/history/:id", requireUser, (req, res) => {
  deleteSnapshot(req.user.key, String(req.params.id));
  res.json({ ok: true });
});

// ---------- Admin: contas e métricas da plataforma ----------
app.get("/api/admin/users", requireAdmin, (_req, res) => res.json({ users: listUsers(), database: usingDatabase() }));
app.patch("/api/admin/users/:key", requireAdmin, (req, res) => {
  try {
    const { role, disabled } = req.body || {};
    res.json({ user: updateUser(String(req.params.key), { role, disabled }, req.user.key) });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});
app.post("/api/admin/users/:key/logout", requireAdmin, (req, res) => res.json({ revoked: revokeSessions(String(req.params.key)) }));
app.get("/api/admin/metrics", requireAdmin, async (req, res) => {
  const days = Math.max(0, Math.min(3650, Number(req.query.days ?? 30) || 0));
  const accounts = listUsers()
    .map((u) => ({ key: u.key, heroes: latestHeroPieces(u.key) }))
    .filter((a) => a.heroes);
  res.json(await metricsReport({ days, accounts, nameOf: heroName, builtMin: BUILT_MIN_PIECES }));
});

// Em produção o próprio backend serve o build do React.
if (fs.existsSync(CLIENT_DIST)) {
  app.use(express.static(CLIENT_DIST));
  app.get(/^\/(?!api\/).*/, (_req, res) => res.sendFile(path.join(CLIENT_DIST, "index.html")));
}

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: err.message });
});

await initStorage();
ensureAdmin();
await ensureData();
loadSavedGear();
autoUpdate(); // dados de RTA em segundo plano (não atrasa a subida)
autoUpdatePve(); // idem para as estatísticas de PVE
// Se uma versão antiga do bot ainda estiver aberta na mesma porta, ela seguiria servindo a API velha
// com a interface nova (dava "Not Found"). No Windows, encerramos o node.exe antigo e tentamos de novo.
function stopOldServer() {
  if (process.platform !== "win32") return false;
  try {
    const out = execSync("netstat -ano -p tcp", { encoding: "utf8" });
    const pids = new Set();
    for (const line of out.split(/\r?\n/)) {
      const m = line.trim().split(/\s+/);
      // O nome do estado muda com o idioma do Windows (LISTENING/ESCUTANDO); quem escuta tem endereço remoto ":0".
      if (m.length >= 5 && m[1].endsWith(`:${PORT}`) && /:0$/.test(m[2]) && Number(m[4]) !== process.pid) pids.add(m[4]);
    }
    let killed = false;
    for (const pid of pids) {
      const info = execSync(`tasklist /FI "PID eq ${pid}" /FO CSV /NH`, { encoding: "utf8" });
      if (!/node\.exe/i.test(info)) continue; // só encerra outro Node (o próprio bot), nunca outro programa
      execSync(`taskkill /PID ${pid} /F`);
      killed = true;
    }
    return killed;
  } catch {
    return false;
  }
}

function listen(retry = true) {
  // No Express 5 o callback também é chamado com o erro; o tratamento fica no evento "error".
  const server = app.listen(PORT, HOST, (err) => { if (!err) console.log(`Bot de builds rodando em http://localhost:${PORT}`); });
  server.on("error", (e) => {
    if (e.code === "EADDRINUSE" && retry && stopOldServer()) {
      console.log("Encerrei uma versão antiga do bot que ainda estava aberta. Subindo de novo...");
      setTimeout(() => listen(false), 800);
      return;
    }
    if (e.code === "EADDRINUSE") {
      console.error(`A porta ${PORT} já está em uso (provavelmente o bot já está aberto em outra janela).`);
      console.error("Feche a outra janela do bot e rode o iniciar.bat de novo.");
      process.exit(1);
    }
    throw e;
  });
}
listen();

// Ao parar (Ctrl+C ou docker stop), espera as gravações pendentes chegarem ao banco.
for (const sig of ["SIGINT", "SIGTERM"]) {
  process.once(sig, async () => {
    try {
      await closeStorage();
    } finally {
      process.exit(0);
    }
  });
}

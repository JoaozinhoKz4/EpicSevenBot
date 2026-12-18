// Leva os dados da versão anterior para as tabelas novas (uma conta por usuário).
//   npm run legacy:import -w server                      lê a tabela app_files do banco
//   npm run legacy:import -w server -- --dir ../data     lê uma pasta data/ antiga
//   ... -- --owner "Nome"                                 conta que recebe o gear, bônus, gear manual, ajustes,
//                                                         notas de GvG e Arena (antes eram de todos); padrão: o admin
// Pode rodar mais de uma vez: o que já existe não é duplicado nem sobrescrito.
import "reflect-metadata";
import fs from "node:fs";
import path from "node:path";

import { createDataSource } from "../database/data-source.js";
import {
  ArenaDefense,
  ArenaRecord,
  GearFile,
  GvgAttack,
  HeroExtras,
  HistorySnapshot,
  ItemFix,
  ManualHero,
  UsageEvent,
  User,
  UserHero,
} from "../database/entities.js";
import { userKey } from "../domain/accounts.js";
import { heroList, loadHeroes } from "../domain/data.js";
import { parseGear } from "../domain/gear.js";
import { applyFixes } from "../domain/itemFixes.js";
import { applyManual } from "../domain/manualGear.js";

const args = process.argv.slice(2);
const opt = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : null;
};

const ds = createDataSource();
await ds.initialize();
await ds.runMigrations();

// ---------- Fonte: app_files ou pasta ----------
const files = new Map<string, Buffer>();
const dir = opt("dir");
if (dir) {
  const walk = (d: string, base = "") => {
    if (!fs.existsSync(d)) return;
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const rel = base ? `${base}/${e.name}` : e.name;
      if (e.isDirectory()) walk(path.join(d, e.name), rel);
      else files.set(rel, fs.readFileSync(path.join(d, e.name)));
    }
  };
  walk(path.resolve(dir));
} else {
  const has = await ds.query(`SELECT 1 FROM information_schema.tables WHERE table_schema = current_schema() AND table_name = 'app_files'`);
  if (!has.length) {
    console.log("Não achei a tabela app_files. Use --dir <pasta data antiga>.");
    process.exit(0);
  }
  for (const r of await ds.query(`SELECT key, doc::text AS doc, content FROM app_files`)) {
    files.set(r.key, r.doc != null ? Buffer.from(r.doc, "utf8") : Buffer.from(r.content || []));
  }
}
const json = (key: string, fallback: any = null) => {
  const b = files.get(key);
  if (!b) return fallback;
  try {
    return JSON.parse(b.toString("utf8"));
  } catch {
    return fallback;
  }
};
console.log(`${files.size} arquivos da versão anterior encontrados.`);

// ---------- Contas ----------
const usersRepo = ds.getRepository(User);
const legacyUsers = json("users.json", { users: {} }).users || {};
let createdUsers = 0;
for (const [key, u] of Object.entries<any>(legacyUsers)) {
  if (await usersRepo.exist({ where: { key } })) continue;
  await usersRepo.insert({
    key,
    name: String(u.name || key).slice(0, 40),
    salt: u.salt,
    hash: u.hash,
    role: u.role === "admin" ? "admin" : "user",
    disabled: !!u.disabled,
    createdAt: new Date(u.createdAt || Date.now()),
    lastLoginAt: u.lastLoginAt ? new Date(u.lastLoginAt) : null,
  });
  createdUsers++;
}
const allUsers = await usersRepo.find({ order: { createdAt: "ASC" } });
const byKey = new Map(allUsers.map((u) => [u.key, u]));
console.log(`Contas: ${createdUsers} criadas (${allUsers.length} no total).`);

// ---------- Histórico (já era por conta) ----------
const snapRepo = ds.getRepository(HistorySnapshot);
let snaps = 0;
for (const u of allUsers) {
  const index = json(`history/${u.key}/index.json`, []);
  if (!index.length) continue;
  const have = new Set((await snapRepo.find({ where: { userId: u.id }, select: { snapId: true } })).map((s) => s.snapId));
  for (const entry of index) {
    if (have.has(entry.id)) continue;
    const snapshot = json(`history/${u.key}/${entry.id}.json`);
    if (!snapshot) continue;
    await snapRepo.insert({
      userId: u.id,
      snapId: entry.id,
      date: new Date(entry.date),
      entry,
      snapshot,
      raw: files.get(`history/${u.key}/${entry.id}.txt.gz`) || null,
    });
    snaps++;
  }
}
console.log(`Histórico: ${snaps} fotos importadas.`);

// ---------- Dados que eram de todos: vão para uma conta ----------
const ownerName = opt("owner");
const owner = ownerName ? byKey.get(userKey(ownerName)) : allUsers.find((u) => u.role === "admin") || allUsers[0];
if (!owner) {
  console.log("Nenhuma conta para receber o gear e as notas: crie uma conta e rode de novo.");
} else {
  const uid = owner.id;
  const extras = json("extras.json", {});
  const manual = json("manual-gear.json", { heroes: {} });
  const fixes = json("item-fixes.json", {});
  const notes = json("gvg/notas.json", []);
  const arena = json("arena/arena.json", { defenses: [], records: [] });
  const ins = async (entity: any, rows: any[]) => {
    if (!rows.length) return 0;
    const r = await ds.createQueryBuilder().insert().into(entity).values(rows).orIgnore().execute();
    return r.identifiers.filter(Boolean).length;
  };
  const n = {
    extras: await ins(
      HeroExtras,
      Object.entries(extras).map(([heroCode, data]) => ({ userId: uid, heroCode, data })),
    ),
    manual: await ins(
      ManualHero,
      Object.entries(manual.heroes || {}).map(([heroCode, data]) => ({ userId: uid, heroCode, data })),
    ),
    fixes: await ins(
      ItemFix,
      Object.entries(fixes).map(([itemId, data]) => ({ userId: uid, itemId, data })),
    ),
    notes: await ins(
      GvgAttack,
      notes.map((x: any) => ({
        id: x.id,
        userId: uid,
        defenseId: x.defId,
        attackKey: x.attack,
        heroes: x.heroes || null,
        artifacts: x.artifacts || null,
        result: x.result || null,
        text: x.text || "",
        at: new Date(x.at || Date.now()),
      })),
    ),
    arenaDefs: await ins(
      ArenaDefense,
      (arena.defenses || []).map((d: any) => ({
        userId: uid,
        defId: d.id,
        heroes: d.heroes,
        label: d.label || null,
        at: new Date(d.at || Date.now()),
      })),
    ),
    arenaRecs: await ins(
      ArenaRecord,
      (arena.records || []).map((r: any) => {
        const { id, defId, at, ...data } = r;
        return { id, userId: uid, defId, at: new Date(at || Date.now()), data };
      }),
    ),
    gear: 0,
  };
  const gear = files.get("gear-atual.txt");
  if (gear && !(await ds.getRepository(GearFile).exist({ where: { userId: uid } }))) {
    const fileName = files.get("gear-atual.txt.nome")?.toString("utf8") || "gear.txt";
    await ds.getRepository(GearFile).insert({ userId: uid, fileName, content: gear });
    n.gear = 1;
    // Heróis da conta, a partir do gear.
    const heroes = loadHeroes();
    const nameOf = (c: string) => heroes[c]?.name || heroList().find((h: any) => h.code === c)?.name || c;
    const st = applyManual(applyFixes(parseGear(gear), fixes), manual, nameOf);
    const codes = new Set<string>([...st.owned, ...Object.keys(st.geared || {})]);
    const rows = [...codes].map((code) => {
      const pieces = Number(st.geared?.[code] || 0);
      return {
        userId: uid,
        code,
        name: nameOf(code).slice(0, 80),
        pieces,
        built: pieces >= 4,
        manual: (st.manualCodes || []).includes(code),
      };
    });
    for (let i = 0; i < rows.length; i += 500) await ds.getRepository(UserHero).upsert(rows.slice(i, i + 500), ["userId", "code"]);
  }
  console.log(
    `Conta "${owner.name}" recebeu: gear ${n.gear}, bônus ${n.extras}, gear manual ${n.manual}, ajustes ${n.fixes}, ataques GvG ${n.notes}, defesas Arena ${n.arenaDefs}, ataques Arena ${n.arenaRecs}.`,
  );
}

// ---------- Eventos de uso antigos ----------
const legacyEvents = await ds.query(
  `SELECT 1 FROM information_schema.tables WHERE table_schema = current_schema() AND table_name = 'legacy_usage_events'`,
);
if (legacyEvents.length) {
  const rows = await ds.query(`SELECT user_key, kind, hero, created_at FROM legacy_usage_events`);
  if (rows.length) {
    await ds
      .getRepository(UsageEvent)
      .insert(rows.map((r: any) => ({ userId: byKey.get(r.user_key)?.id || null, kind: r.kind, hero: r.hero, createdAt: r.created_at })));
  }
  await ds.query(`DROP TABLE legacy_usage_events`);
  console.log(`Métricas: ${rows.length} eventos antigos importados.`);
}
await ds.destroy();
console.log("Importação concluída. A tabela app_files pode ser apagada quando você conferir os dados.");

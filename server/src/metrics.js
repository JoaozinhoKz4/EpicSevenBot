// Métricas de uso da plataforma (só para admin): heróis mais usados, mais pickados e mais buildados.
//
// Eventos gravados:
//   build  herói que teve build gerada no otimizador (aba Builds)
//   pick   herói escolhido do seu lado num draft concluído (aba Draft RTA)
//   team   herói num ataque registrado (lutas de Arena e notas de GvG)
// Além dos eventos, "contas com build" conta, no gear mais recente de cada conta do histórico,
// quem tem 4 ou mais peças equipadas.
// Com PostgreSQL os eventos vão para a tabela usage_events; sem banco, para data/usage-events.jsonl.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "./paths.js";
import { dbPool } from "./storage.js";

export const KINDS = ["build", "pick", "team"];
const FILE = path.join(DATA_DIR, "usage-events.jsonl");
const okCode = (c) => typeof c === "string" && /^[a-z0-9_]{2,20}$/i.test(c);

/** Registra o uso de heróis. Não bloqueia a resposta: erros só vão para o log. */
export function track(userKey, kind, heroes) {
  if (!KINDS.includes(kind)) return;
  const list = [...new Set((heroes || []).filter(okCode))];
  if (!list.length) return;
  const pool = dbPool();
  if (pool) {
    const values = list.map((_, i) => `($1, $2, $${i + 3})`).join(", ");
    pool.query(`INSERT INTO usage_events (user_key, kind, hero) VALUES ${values}`, [userKey || null, kind, ...list])
      .catch((e) => console.error("Não consegui gravar a métrica:", e.message));
    return;
  }
  try {
    const at = new Date().toISOString();
    fs.mkdirSync(path.dirname(FILE), { recursive: true });
    fs.appendFileSync(FILE, list.map((hero) => JSON.stringify({ user: userKey || null, kind, hero, at })).join("\n") + "\n");
  } catch (e) {
    console.error("Não consegui gravar a métrica:", e.message);
  }
}

// O simulador de draft pede sugestões a cada passo; o draft concluído só conta uma vez.
const seenDrafts = new Map(); // hash -> quando
export function trackDraft(userKey, rec) {
  if (rec?.phase !== "result") return;
  const picks = rec.state?.picks?.me || [];
  const h = crypto.createHash("sha1").update(JSON.stringify([userKey, rec.state])).digest("hex");
  const now = Date.now();
  for (const [k, t] of seenDrafts) if (now - t > 6 * 3600e3) seenDrafts.delete(k);
  if (seenDrafts.has(h)) return;
  seenDrafts.set(h, now);
  track(userKey, "pick", picks);
}

async function eventCounts(sinceMs) {
  const since = sinceMs ? new Date(sinceMs) : null;
  const pool = dbPool();
  if (pool) {
    const r = await pool.query(
      `SELECT hero, kind, count(*)::int AS n, count(DISTINCT user_key)::int AS users
         FROM usage_events WHERE ($1::timestamptz IS NULL OR created_at >= $1) GROUP BY hero, kind`,
      [since],
    );
    const t = await pool.query(
      `SELECT count(*)::int AS events, count(DISTINCT user_key)::int AS users FROM usage_events WHERE ($1::timestamptz IS NULL OR created_at >= $1)`,
      [since],
    );
    return { rows: r.rows, totals: t.rows[0] };
  }
  const agg = new Map();
  const users = new Set();
  let events = 0;
  if (fs.existsSync(FILE)) {
    for (const line of fs.readFileSync(FILE, "utf8").split("\n")) {
      if (!line.trim()) continue;
      let e;
      try { e = JSON.parse(line); } catch { continue; }
      if (since && new Date(e.at) < since) continue;
      events++;
      if (e.user) users.add(e.user);
      const k = `${e.hero}\u0000${e.kind}`;
      const a = agg.get(k) || { hero: e.hero, kind: e.kind, n: 0, set: new Set() };
      a.n++;
      if (e.user) a.set.add(e.user);
      agg.set(k, a);
    }
  }
  return { rows: [...agg.values()].map((a) => ({ hero: a.hero, kind: a.kind, n: a.n, users: a.set.size })), totals: { events, users: users.size } };
}

/**
 * Painel de métricas.
 * @param accounts lista de { key, heroes } com o gear mais recente de cada conta (heroes = { code: nº de peças }).
 * @param nameOf código -> nome do herói.
 */
export async function metricsReport({ days = 30, accounts = [], nameOf = (c) => c, builtMin = 4 } = {}) {
  const sinceMs = days > 0 ? Date.now() - days * 864e5 : null;
  const { rows, totals } = await eventCounts(sinceMs);
  const heroes = new Map();
  const get = (code) => {
    if (!heroes.has(code)) heroes.set(code, { code, name: nameOf(code), build: 0, pick: 0, team: 0, accountsBuilt: 0, accountsOwned: 0, users: 0 });
    return heroes.get(code);
  };
  const usersByHero = new Map();
  for (const r of rows) {
    const h = get(r.hero);
    h[r.kind] = (h[r.kind] || 0) + r.n;
    usersByHero.set(r.hero, Math.max(usersByHero.get(r.hero) || 0, r.users));
  }
  for (const acc of accounts) {
    for (const [code, pieces] of Object.entries(acc.heroes || {})) {
      if (!okCode(code)) continue;
      const h = get(code);
      h.accountsOwned++;
      if (pieces >= builtMin) h.accountsBuilt++;
    }
  }
  const list = [...heroes.values()].map((h) => ({
    ...h,
    users: usersByHero.get(h.code) || 0,
    uses: h.build + h.pick + h.team,
  }));
  const top = (key) => list.filter((h) => h[key] > 0).sort((a, b) => b[key] - a[key] || a.name.localeCompare(b.name)).slice(0, 15);
  return {
    days,
    since: sinceMs ? new Date(sinceMs).toISOString() : null,
    totals: { ...totals, accounts: accounts.length, heroes: list.length },
    top: { uses: top("uses"), pick: top("pick"), build: top("build"), accountsBuilt: top("accountsBuilt") },
    heroes: list.sort((a, b) => b.uses - a.uses || b.accountsBuilt - a.accountsBuilt || a.name.localeCompare(b.name)),
  };
}

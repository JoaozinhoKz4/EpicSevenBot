// Armazenamento dos dados do usuário (contas, histórico, gear atual, ajustes, notas).
//
// Com DATABASE_URL definido, esses dados ficam no PostgreSQL (tabela app_files). Sem ele (testes e uso
// local sem Docker), continuam como arquivos em data/. A interface imita a do fs síncrono: na subida,
// initStorage() carrega tudo do banco para a memória; leituras saem da memória e cada gravação atualiza
// a memória na hora e é enviada ao banco em segundo plano, na ordem (flushStorage() espera a fila).
//
// Caches baixados da internet (herodata, builds do Samuh, RTA, PVE, ícones, Spine, GvG) continuam em
// arquivos: são refeitos sozinhos e não precisam de backup.
import fs from "node:fs";
import path from "node:path";
import pg from "pg";
import { DATA_DIR } from "./paths.js";

// Caminhos (relativos a data/) que vão para o banco.
const PERSISTENT = /^(users\.json|extras\.json|manual-gear\.json|item-fixes\.json|gear-atual\.txt(\.nome)?|gvg\/notas\.json|arena\/arena\.json|history\/.+)$/;
const isJson = (key) => key.endsWith(".json");

let pool = null;
const mem = new Map(); // chave -> { buf: Buffer, mtime: number }
let queue = Promise.resolve();
let failures = 0;

export const usingDatabase = () => !!pool;
export const dbPool = () => pool;

/** Chave no banco para um caminho de arquivo, ou null se o arquivo fica no disco. */
function keyOf(file) {
  if (!pool) return null;
  const rel = path.relative(DATA_DIR, path.resolve(file)).split(path.sep).join("/");
  if (rel.startsWith("..") || path.isAbsolute(rel)) return null;
  return PERSISTENT.test(rel) ? rel : null;
}

const notFound = (file) => Object.assign(new Error(`ENOENT: no such file '${file}'`), { code: "ENOENT" });

function enqueue(fn) {
  queue = queue.then(fn).catch((e) => {
    failures++;
    console.error("Falha ao gravar no PostgreSQL:", e.message);
  });
  return queue;
}

export const store = {
  readFileSync(file, enc) {
    const key = keyOf(file);
    if (!key) return fs.readFileSync(file, enc);
    const row = mem.get(key);
    if (!row) throw notFound(file);
    return enc ? row.buf.toString(enc) : Buffer.from(row.buf);
  },
  writeFileSync(file, data) {
    const key = keyOf(file);
    if (!key) {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      return fs.writeFileSync(file, data);
    }
    const buf = Buffer.isBuffer(data) ? Buffer.from(data) : Buffer.from(String(data));
    const mtime = Date.now();
    mem.set(key, { buf, mtime });
    const json = isJson(key) ? buf.toString("utf8") : null;
    enqueue(() =>
      pool.query(
        `INSERT INTO app_files (key, doc, content, updated_at) VALUES ($1, $2, $3, to_timestamp($4 / 1000.0))
         ON CONFLICT (key) DO UPDATE SET doc = EXCLUDED.doc, content = EXCLUDED.content, updated_at = EXCLUDED.updated_at`,
        [key, json, json == null ? buf : null, mtime],
      ),
    );
  },
  existsSync(file) {
    const key = keyOf(file);
    return key ? mem.has(key) : fs.existsSync(file);
  },
  rmSync(file) {
    const key = keyOf(file);
    if (!key) return fs.rmSync(file, { force: true });
    mem.delete(key);
    enqueue(() => pool.query("DELETE FROM app_files WHERE key = $1", [key]));
  },
  mtimeMs(file) {
    const key = keyOf(file);
    if (!key) return fs.statSync(file).mtimeMs;
    const row = mem.get(key);
    if (!row) throw notFound(file);
    return row.mtime;
  },
};

const SCHEMA = `
CREATE TABLE IF NOT EXISTS app_files (
  key        text PRIMARY KEY,
  doc        json,
  content    bytea,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS usage_events (
  id         bigserial PRIMARY KEY,
  user_key   text,
  kind       text NOT NULL,
  hero       text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS usage_events_kind_hero ON usage_events (kind, hero);
CREATE INDEX IF NOT EXISTS usage_events_created ON usage_events (created_at);
`;

/** Arquivos de data/ que iriam para o banco (para a importação inicial). */
function localFiles(dir = DATA_DIR, base = "") {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = base ? `${base}/${e.name}` : e.name;
    if (e.isDirectory()) out.push(...localFiles(path.join(dir, e.name), rel));
    else if (PERSISTENT.test(rel)) out.push(rel);
  }
  return out;
}

/** Copia os arquivos de uma pasta data/ para o banco (não apaga nada do disco). */
export async function importFolder(dir = DATA_DIR, { overwrite = false } = {}) {
  let n = 0;
  for (const rel of localFiles(dir)) {
    const file = path.join(dir, ...rel.split("/"));
    const buf = fs.readFileSync(file);
    const json = isJson(rel) ? buf.toString("utf8") : null;
    if (json != null) {
      try {
        JSON.parse(json);
      } catch {
        console.warn(`Pulei ${rel}: JSON inválido.`);
        continue;
      }
    }
    const conflict = overwrite
      ? "ON CONFLICT (key) DO UPDATE SET doc = EXCLUDED.doc, content = EXCLUDED.content, updated_at = EXCLUDED.updated_at"
      : "ON CONFLICT (key) DO NOTHING";
    const r = await pool.query(
      `INSERT INTO app_files (key, doc, content, updated_at) VALUES ($1, $2, $3, to_timestamp($4 / 1000.0)) ${conflict}`,
      [rel, json, json == null ? buf : null, fs.statSync(file).mtimeMs],
    );
    n += r.rowCount;
  }
  return n;
}

async function loadAll() {
  mem.clear();
  const r = await pool.query("SELECT key, doc::text AS doc, content, extract(epoch FROM updated_at) * 1000 AS mtime FROM app_files");
  for (const row of r.rows) {
    const buf = row.doc != null ? Buffer.from(row.doc, "utf8") : Buffer.from(row.content || []);
    mem.set(row.key, { buf, mtime: Number(row.mtime) });
  }
  return r.rowCount;
}

/** Conecta ao PostgreSQL (se DATABASE_URL existir), cria as tabelas e carrega os dados. */
export async function initStorage({ url = process.env.DATABASE_URL, retries = 30 } = {}) {
  if (!url) {
    console.log("Sem DATABASE_URL: dados do usuário ficam em arquivos (data/).");
    return false;
  }
  pool = new pg.Pool({ connectionString: url, max: Number(process.env.DATABASE_POOL_MAX || 5), ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: false } : undefined });
  for (let i = 1; ; i++) {
    try {
      await pool.query(SCHEMA);
      break;
    } catch (e) {
      if (i >= retries) throw e;
      console.log(`Esperando o PostgreSQL (${e.code || e.message})...`);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  const { rows } = await pool.query("SELECT count(*)::int AS n FROM app_files");
  if (!rows[0].n) {
    const n = await importFolder();
    if (n) console.log(`Importei ${n} arquivos de data/ para o PostgreSQL.`);
  }
  const loaded = await loadAll();
  console.log(`PostgreSQL conectado (${loaded} registros carregados).`);
  return true;
}

/** Espera as gravações pendentes chegarem ao banco. */
export async function flushStorage() {
  await queue;
  return failures;
}

export async function closeStorage() {
  if (!pool) return;
  await flushStorage();
  await pool.end();
  pool = null;
}

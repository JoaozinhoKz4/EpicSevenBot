// Testes de ponta a ponta da API de contas, com um PostgreSQL de verdade.
// Rodam só com TEST_DATABASE_URL definida (o CI sobe um Postgres para isso). O banco é APAGADO a cada execução:
// nunca aponte para o banco de produção.
//   docker run -d --name e7bot-test-db -e POSTGRES_PASSWORD=test -p 55432:5432 postgres:17-alpine
//   npm run build -w server
//   TEST_DATABASE_URL=postgres://postgres:test@localhost:55432/postgres npm test
// Sobe o backend COMPILADO (server/dist): o tsx (esbuild) não gera os metadados de decorators que a injeção de
// dependências do Nest usa, então rodar direto do .ts quebraria. Por isso o build vem antes (o CI faz assim).
import assert from "node:assert/strict";
import fs from "node:fs";
import { after, before, describe, test } from "node:test";

const DB = process.env.TEST_DATABASE_URL;
const DIST = new URL("../dist/", import.meta.url);
const skip = !DB ? "sem TEST_DATABASE_URL" : !fs.existsSync(new URL("app.module.js", DIST)) && "sem server/dist (rode npm run build)";
/** Importa um módulo do backend compilado. */
const fromDist = (file: string): Promise<any> => import(new URL(file, DIST).href);

describe("API de contas (Postgres)", { skip }, () => {
  let base = "";
  let app: any;
  /** E-mails "enviados" (o envio real é trocado por esta lista). */
  const outbox: { to: string; text: string }[] = [];
  const linkToken = (param: string) => {
    const m = outbox.at(-1)!.text.match(new RegExp(`[?&]${param}=([0-9a-f]+)`));
    assert.ok(m, `link com ${param} no e-mail`);
    return m![1];
  };

  /** Cliente HTTP simples que guarda o cookie de sessão, como um navegador. */
  const client = () => {
    let cookie = "";
    return async (path: string, body?: unknown) => {
      const res = await fetch(base + path, {
        method: body === undefined ? "GET" : "POST",
        headers: { "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const set = res.headers.get("set-cookie");
      if (set) cookie = set.split(";")[0];
      const data: any = await res.json().catch(() => ({}));
      return { status: res.status, data };
    };
  };

  before(async () => {
    process.env.DATABASE_URL = DB;
    process.env.PASSWORD_MIN = "8";
    process.env.PUBLIC_URL = "http://e7.test";
    // Banco limpo: apaga tudo e deixa as migrations recriarem na subida.
    const { default: pg } = await import("pg");
    const c = new pg.Client({ connectionString: DB });
    await c.connect();
    await c.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
    await c.end();

    const { setMailTransport } = await fromDist("common/mailer.js");
    setMailTransport(async (m: { to: string; text: string }) => {
      outbox.push({ to: m.to, text: m.text });
    });
    const { NestFactory } = await import("@nestjs/core");
    const { default: express } = await import("express");
    const { AppModule } = await fromDist("app.module.js");
    app = await NestFactory.create(AppModule, { bodyParser: false, logger: ["error"], abortOnError: false });
    app.use(express.json());
    await app.listen(0, "127.0.0.1");
    base = `http://127.0.0.1:${app.getHttpServer().address().port}`;
  });

  after(async () => {
    await app?.close();
  });

  test("cadastro, login e senha mínima", async () => {
    const a = client();
    assert.equal((await a("/api/auth/register", { name: "Curta", password: "1234" })).status, 400);
    assert.equal((await a("/api/auth/register", { name: "Ana Lú", password: "senha-forte-1" })).status, 400);
    const r = await a("/api/auth/register", { name: "Alice", password: "senha-forte-1" });
    assert.equal(r.status, 201);
    assert.equal(r.data.user.role, "user"); // nem a primeira conta vira admin sozinha
    assert.equal((await a("/api/admin/users")).status, 403);
    const me = await a("/api/auth/me");
    assert.equal(me.data.user.name, "Alice");
    assert.equal(me.data.passwordMin, 8);

    const b = client();
    assert.equal((await b("/api/auth/login", { name: "alice", password: "errada" })).status, 400);
    // Corpo com tipo errado: barrado pelo DTO, no formato único de erro da API.
    const bad = await b("/api/auth/login", { name: 123, password: ["x"] });
    assert.equal(bad.status, 400);
    assert.deepEqual(bad.data, { error: "Preencha os campos com texto." });
    assert.equal((await b("/api/auth/login", { name: "alice", password: "senha-forte-1" })).status, 201);
  });

  test("e-mail com confirmação e recuperação de senha por e-mail", async () => {
    const a = client();
    await a("/api/auth/login", { name: "alice", password: "senha-forte-1" });
    assert.equal((await a("/api/auth/email", { email: "Alice@Exemplo.com", password: "errada" })).status, 400);
    const set = await a("/api/auth/email", { email: "Alice@Exemplo.com", password: "senha-forte-1" });
    assert.equal(set.status, 201);
    assert.equal(outbox.at(-1)!.to, "alice@exemplo.com");
    assert.equal((await a("/api/auth/account")).data.email, null); // ainda não confirmado

    const confirmed = await client()("/api/auth/email/confirm", { token: linkToken("confirm-email") });
    assert.equal(confirmed.status, 201);
    assert.equal((await a("/api/auth/account")).data.email, "alice@exemplo.com");

    // Resposta igual para conta que existe e conta que não existe.
    const anon = client();
    const sentBefore = outbox.length;
    const ghost = await anon("/api/auth/recover/email", { login: "ninguem" });
    const real = await anon("/api/auth/recover/email", { login: "ALICE@exemplo.com" });
    assert.equal(ghost.status, 201);
    assert.deepEqual(ghost.data, real.data);
    assert.equal(outbox.length, sentBefore + 1); // só a conta real recebeu

    const token = linkToken("reset");
    assert.equal((await anon("/api/auth/reset", { token, password: "curta" })).status, 400);
    const reset = await anon("/api/auth/reset", { token, password: "senha-nova-22" });
    assert.equal(reset.status, 201);
    assert.equal((await anon("/api/auth/reset", { token, password: "senha-nova-33" })).status, 400); // uso único
    assert.equal((await a("/api/auth/me")).data.user, null); // sessões antigas encerradas
    assert.equal((await client()("/api/auth/login", { name: "alice", password: "senha-nova-22" })).status, 201);
  });

  test("build compartilhada: link público, só de leitura, e apagar", async () => {
    const a = client();
    await a("/api/auth/login", { name: "alice", password: "senha-nova-22" });
    const build = {
      hero: { code: "c1144", name: "Herói" },
      stats: { atk: 3000 },
      sets: [],
      damage: {},
      items: [{ slot: "weapon", set: "speed", level: 90, enhance: 15, main: { type: "atk", value: 525 }, subs: { spd: 4 } }],
    };
    assert.equal((await client()("/api/share", build)).status, 401); // criar exige login
    const made = await a("/api/share", build);
    assert.equal(made.status, 201);
    const anon = client();
    const seen = await anon(`/api/share/${made.data.id}`);
    assert.equal(seen.status, 200);
    assert.equal(seen.data.hero.name, "Herói");
    assert.equal(seen.data.by, "Alice");
    assert.equal(seen.data.views, 1);
    const del = await fetch(`${base}/api/share/${made.data.id}`, { method: "DELETE" });
    assert.equal(del.status, 401); // apagar exige login (e ser o dono)
    assert.equal((await anon("/api/share/AAAAAAAAAAAAAAAA")).status, 404);
  });

  test("perguntas do gear não revelam se a conta existe", async () => {
    const anon = client();
    const ghost = await anon("/api/auth/recover/start", { name: "ninguem" });
    const noGear = await anon("/api/auth/recover/start", { name: "alice" });
    assert.equal(ghost.status, 400);
    assert.equal(ghost.data.message ?? ghost.data.error, noGear.data.message ?? noGear.data.error);
  });

  test("limite de tentativas por IP fica no banco", async () => {
    const anon = client();
    let last = 0;
    for (let i = 0; i < 12; i++) last = (await anon("/api/auth/recover/email", { login: `x${i}` })).status;
    assert.equal(last, 429);
    const { DataSource } = await import("typeorm");
    const hits = await app.get(DataSource).query(`SELECT count(*)::int AS n FROM rate_hits WHERE bucket LIKE 'recover-ip:%'`);
    assert.ok(hits[0].n >= 10);
  });
});

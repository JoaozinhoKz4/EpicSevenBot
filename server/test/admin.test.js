import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "e7admin-"));
delete process.env.DATABASE_URL;
delete process.env.ADMIN_USERS;
const auth = await import("../src/auth.js");
const { metricsReport, track, trackDraft } = await import("../src/metrics.js");
test.after(() => fs.rmSync(process.env.DATA_DIR, { recursive: true, force: true }));

test("primeira conta vira admin e as outras são usuário", () => {
  const a = auth.register("Admin Um", "1234");
  const b = auth.register("Jogador", "1234");
  assert.equal(a.user.role, "admin");
  assert.equal(b.user.role, "user");
});

test("admin não pode tirar o próprio acesso e precisa sobrar um admin", () => {
  assert.throws(() => auth.updateUser("admin_um", { role: "user" }, "admin_um"), /próprio/);
  assert.throws(() => auth.updateUser("admin_um", { role: "user" }, "jogador"), /pelo menos um admin/);
  const u = auth.updateUser("jogador", { role: "admin" }, "admin_um");
  assert.equal(u.role, "admin");
  auth.updateUser("jogador", { role: "user" }, "admin_um");
});

test("conta bloqueada não entra e perde as sessões", () => {
  auth.updateUser("jogador", { disabled: true }, "admin_um");
  assert.throws(() => auth.login("Jogador", "1234"), /bloqueada/);
  assert.equal(auth.listUsers().find((u) => u.key === "jogador").sessions, 0);
  auth.updateUser("jogador", { disabled: false }, "admin_um");
  assert.equal(auth.login("Jogador", "1234").user.role, "user");
});

test("métricas somam builds, picks de draft concluído (uma vez) e contas com build", async () => {
  track("jogador", "build", ["c1001", "c1002", "c1001"]);
  track("admin_um", "build", ["c1001"]);
  const rec = { phase: "result", state: { picks: { me: ["c1001", "c1003"], opp: ["c2001"] } } };
  trackDraft("jogador", rec);
  trackDraft("jogador", rec); // mesmo draft: não conta de novo
  trackDraft("jogador", { phase: "pick", state: { picks: { me: ["c1009"] } } });
  const r = await metricsReport({ days: 0, accounts: [{ key: "jogador", heroes: { c1001: 4, c1004: 2 } }] });
  const h = Object.fromEntries(r.heroes.map((x) => [x.code, x]));
  assert.equal(h.c1001.build, 2);
  assert.equal(h.c1001.pick, 1);
  assert.equal(h.c1001.accountsBuilt, 1);
  assert.equal(h.c1004.accountsBuilt, 0);
  assert.equal(h.c1004.accountsOwned, 1);
  assert.equal(h.c1009, undefined);
  assert.equal(r.top.uses[0].code, "c1001");
});

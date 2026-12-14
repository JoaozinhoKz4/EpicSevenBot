import assert from "node:assert/strict";
import test from "node:test";
import { checkInput, checkPassword, envAdmins, hashPassword, newSalt } from "../src/domain/accounts.js";
import { draftKey, draftSummary } from "../src/domain/rta/drafts.js";

test("senha com scrypt confere só com a senha certa", () => {
  const salt = newSalt();
  const hash = hashPassword("1234", salt);
  assert.ok(checkPassword("1234", salt, hash));
  assert.ok(!checkPassword("12345", salt, hash));
});

test("validação do cadastro", () => {
  assert.equal(checkInput("  João  ", "1234"), "João");
  assert.throws(() => checkInput("a", "1234"), /2 a 30/);
  assert.throws(() => checkInput("João", "12"), /4 caracteres/);
});

test("ADMIN_USERS vira chaves de usuário", () => {
  process.env.ADMIN_USERS = "João Lima, Ana";
  assert.deepEqual([...envAdmins()], ["joao_lima", "ana"]);
  delete process.env.ADMIN_USERS;
});

test("draft concluído: resumo e chave iguais para o mesmo draft", () => {
  const rec = {
    phase: "result",
    winProb: 0.62,
    state: { first: "me", prebans: { me: ["c1"], opp: ["c2"] }, picks: { me: ["c10", "c11", "c12", "c13", "c14"], opp: ["c20", "c21", "c22", "c23", "c24"] }, postban: { me: "c20", opp: "c10" } },
  };
  const s = draftSummary(rec, "s1");
  assert.equal(s.season, "s1");
  assert.deepEqual(s.myFinal, ["c11", "c12", "c13", "c14"]);
  assert.deepEqual(s.oppFinal, ["c21", "c22", "c23", "c24"]);
  assert.equal(draftKey(rec.state), draftKey(structuredClone(rec.state)));
  assert.equal(draftSummary({ ...rec, phase: "pick" }, "s1"), null);
});

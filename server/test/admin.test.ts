import assert from "node:assert/strict";
import test from "node:test";
import { checkInput, checkPassword, hashPassword, newSalt, normalizeEmail } from "../src/domain/accounts.js";
import { draftKey, draftStats, draftSummary, manualDraft } from "../src/domain/rta/drafts.js";

test("senha com scrypt confere só com a senha certa", () => {
  const salt = newSalt();
  const hash = hashPassword("1234", salt);
  assert.ok(checkPassword("1234", salt, hash));
  assert.ok(!checkPassword("12345", salt, hash));
});

test("validação do cadastro", () => {
  assert.equal(checkInput("  Joao123  ", "12345678"), "Joao123");
  assert.throws(() => checkInput("a", "12345678"), /2 a 30/);
  // Nome novo: só letras sem acento e números (contas antigas, como "Joãozinho", não passam por aqui).
  for (const bad of ["João", "Jo ao", "jo.ao", "jo_ao", "jo-ao", "joao!"]) assert.throws(() => checkInput(bad, "12345678"), /sem acento/);
  // Senha nova: mínimo PASSWORD_MIN (padrão 8).
  assert.throws(() => checkInput("Joao", "1234"), /8 caracteres/);
});

test("e-mail: normaliza e recusa formato inválido", () => {
  assert.equal(normalizeEmail("  Ana@Exemplo.COM "), "ana@exemplo.com");
  for (const bad of ["", "ana", "ana@", "ana@exemplo", "a b@exemplo.com", "@exemplo.com"])
    assert.throws(() => normalizeEmail(bad), /inválido/);
});

test("draft concluído: resumo e chave iguais para o mesmo draft", () => {
  const rec = {
    phase: "result",
    winProb: 0.62,
    state: {
      first: "me",
      prebans: { me: ["c1"], opp: ["c2"] },
      picks: { me: ["c10", "c11", "c12", "c13", "c14"], opp: ["c20", "c21", "c22", "c23", "c24"] },
      postban: { me: "c20", opp: "c10" },
    },
  };
  const s = draftSummary(rec, "s1");
  assert.equal(s.season, "s1");
  assert.deepEqual(s.myFinal, ["c11", "c12", "c13", "c14"]);
  assert.deepEqual(s.oppFinal, ["c21", "c22", "c23", "c24"]);
  assert.equal(draftKey(rec.state), draftKey(structuredClone(rec.state)));
  assert.equal(draftSummary({ ...rec, phase: "pick" }, "s1"), null);
});

test("partida registrada à mão e win rate por herói", () => {
  assert.throws(() => manualDraft({ picks: { me: ["a"], opp: [] } }), /dois times/);
  const d1 = manualDraft({ picks: { me: ["a", "b", "c"], opp: ["x", "y", "z"] }, postban: { me: "x", opp: "b" }, result: "win" });
  assert.deepEqual(d1.myFinal, ["a", "c"]);
  assert.deepEqual(d1.oppFinal, ["y", "z"]);
  const d2 = manualDraft({ picks: { me: ["a", "c"], opp: ["x", "y"] }, result: "loss" });
  const d3 = manualDraft({ picks: { me: ["a"], opp: ["y"] } });
  const st = draftStats([{ ...d1, winProb: 60 }, { ...d2, winProb: 40 }, d3]);
  assert.equal(st.total, 3);
  assert.equal(st.pending, 1);
  assert.equal(st.winRate, 0.5);
  const a = st.heroes.find((h) => h.code === "a");
  assert.deepEqual([a.games, a.wins, a.losses, a.pending, a.winRate], [3, 1, 1, 1, 0.5]);
  const b = st.heroes.find((h) => h.code === "b");
  assert.deepEqual([b.games, b.postbanned, b.winRate], [0, 1, null]);
  const x = st.against.find((h) => h.code === "x");
  assert.deepEqual([x.games, x.losses], [1, 1]);
  assert.equal(st.calibration.predicted, 0.5);
  assert.equal(st.calibration.actual, 0.5);
});

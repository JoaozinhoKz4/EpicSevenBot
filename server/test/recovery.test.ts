import assert from "node:assert/strict";
import test from "node:test";
import { buildRecoveryQuiz, checkRecoveryAnswers } from "../src/domain/recovery.js";

let seed = 7;
const rng = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;

const item = (id: string, slot: string, hero: string | null, main: string, value: number, set = "speed", sub = id.length) => ({
  id,
  slot,
  set,
  enhance: 15,
  main: { type: main, value },
  subs: { chc: sub, spd: 4 },
  equippedBy: hero,
});

const items = [
  item("b1", "boots", "Arby", "spd", 45),
  item("b2", "boots", "Luna", "spd", 45, "attack", 9),
  item("b3", "boots", null, "spd", 45, "speed", 3),
  item("b4", "boots", null, "hp_pct", 65),
  item("b5", "boots", null, "atk_pct", 65, "hit"),
  item("n1", "necklace", "Arby", "chd", 70),
];

test("perguntas de recuperação: uma por herói, alternativa certa entre outras do mesmo slot", () => {
  const quiz = buildRecoveryQuiz(items, rng);
  assert.ok(quiz);
  assert.equal(quiz.questions.length, 2);
  assert.deepEqual(new Set(quiz.questions.map((q) => q.hero)), new Set(["Arby", "Luna"]));
  quiz.questions.forEach((q, i) => {
    assert.equal(q.slot, "boots");
    assert.equal(q.options.length, 4);
    assert.ok(q.options.every((o) => o.slot === "boots"));
    const right = items.find((it) => it.equippedBy === q.hero && it.slot === "boots")!;
    assert.equal(q.options[quiz.answers[i]].set, right.set);
    assert.deepEqual(q.options[quiz.answers[i]].subs, right.subs);
    // Nada de id ou de dono nas alternativas.
    assert.ok(q.options.every((o: any) => !("id" in o) && !("equippedBy" in o)));
  });
  assert.ok(checkRecoveryAnswers(quiz.answers, [...quiz.answers]));
  assert.ok(
    !checkRecoveryAnswers(
      quiz.answers,
      quiz.answers.map((a) => (a + 1) % 4),
    ),
  );
  assert.ok(!checkRecoveryAnswers(quiz.answers, [quiz.answers[0]]));
  assert.ok(!checkRecoveryAnswers(quiz.answers, "0,1"));
});

test("sem gear suficiente não há perguntas", () => {
  assert.equal(buildRecoveryQuiz([], rng), null);
  // Só um herói equipado: faltam perguntas.
  assert.equal(
    buildRecoveryQuiz(
      items.map((it) => (it.equippedBy === "Luna" ? { ...it, equippedBy: null } : it)),
      rng,
    ),
    null,
  );
  // Poucas peças no slot: faltam alternativas.
  assert.equal(
    buildRecoveryQuiz(
      items.filter((it) => ["b1", "b2", "n1"].includes(it.id)),
      rng,
    ),
    null,
  );
});

import assert from "node:assert/strict";
import test from "node:test";
import { artifactStats, extrasBonus, heroBase, heroExtrasInfo } from "../src/domain/extras.js";
import { loadHeroes } from "../src/domain/data.js";
import { compute } from "../src/domain/stats.js";

const code = (name) => Object.values(loadHeroes()).find((h) => h.name === name).code;

test("artefato sobe do nível 0 ao 30 como no Fribbels", () => {
  assert.deepEqual(artifactStats("Alexa's Basket", 30), { atk: 273, hp: 416, def: 0 });
  assert.deepEqual(artifactStats("Alexa's Basket", 0), { atk: 21, hp: 32, def: 0 });
  assert.equal(artifactStats("Alexa's Basket", 15).atk, 147);
});

test("imprint e EE vêm do herodata, convertidos para as chaves de status", () => {
  const info = heroExtrasInfo(code("Abigail"));
  assert.equal(info.imprint.key, "chc");
  assert.deepEqual(info.imprint.grades[0], { grade: "SSS", key: "chc", value: 18 });
  assert.deepEqual(info.ee, { key: "eff", min: 8, max: 16 });
});

test("soma artefato + imprint + EE + bônus manual + multiplicador final", () => {
  const c = code("Abigail");
  const bonus = extrasBonus(c, {
    artifact: "Alexa's Basket",
    artifactLevel: 30,
    imprint: "SSS",
    ee: 14,
    manual: { spd: 5, atk: 10 },
    final: { atk: 10 },
  });
  assert.deepEqual(bonus, { atk: 283, hp: 416, chc: 18, eff: 14, spd: 5, final_atk: 10 });
  const base = heroBase(c, 6);
  const st = compute(base, [], bonus);
  assert.equal(Math.round(st.atk), Math.round((base.atk + 283) * 1.1));
  assert.equal(st.spd, base.spd + 5);
  assert.ok(heroBase(c, 5).atk < base.atk);
});

// Dano por skill: fórmula (Fribbels/e7calc), dados dos heróis mais usados no RTA e ordenação de builds por dano.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { damageSkills, loadSkills, skillDamage } from "../src/domain/damage.js";
import { DATA_DIR } from "../src/domain/paths.js";

const stats = { atk: 3000, hp: 15000, def: 1000, spd: 200, chc: 100, chd: 250 };

test("dano: conta feita à mão (alvo com 1500 de defesa)", () => {
  // 3000 x 1,871 = 5613; defesa 1500 -> divide por 6 = 935,5; crítico de 250% = 2338,75.
  const d = skillDamage({ rate: 1, pow: 1, targets: 1 }, stats);
  assert.deepEqual(d, { normal: 936, crit: 2339, expected: 2339, targets: 1 });
  // Metade de chance de crítico: média entre normal e crítico.
  assert.equal(skillDamage({ rate: 1, pow: 1 }, { ...stats, chc: 50 }).expected, Math.round((935.5 + 2338.75) / 2));
  // Dano crítico passa de 350%? Conta como 350%.
  assert.equal(skillDamage({ rate: 1, pow: 1 }, { ...stats, chd: 400 }).crit, Math.round(935.5 * 3.5));
});

test("dano: escala com vida igual ao Fribbels (ex.: S1 da Psyche)", () => {
  // (2000 x 0,8 + 20000 x 0,12) x 1,871 x 0,9 x 2,5 / 6 = 2806,5 (o Fribbels trunca para 2806).
  const d = skillDamage(
    { rate: 0.8, pow: 0.9, selfHpScaling: 0.12, targets: 1 },
    { atk: 2000, hp: 20000, def: 0, spd: 0, chc: 100, chd: 250 },
  );
  assert.equal(d.crit, 2807);
});

test("dano: penetração, set de Penetração e set de Fúria", () => {
  const base = skillDamage({ rate: 1, pow: 1, targets: 1 }, stats).normal;
  // 30% de penetração: defesa 1050 -> divide por 4,5.
  assert.equal(skillDamage({ rate: 1, pow: 1, penetration: 0.3 }, stats).normal, Math.round(5613 / 4.5));
  // Set de Penetração só vale em skill de alvo único.
  assert.ok(skillDamage({ rate: 1, pow: 1, targets: 1 }, stats, [{ set: "penetration", count: 1 }]).normal > base);
  assert.equal(skillDamage({ rate: 1, pow: 1, targets: 3 }, stats, [{ set: "penetration", count: 1 }]).normal, base);
  // Fúria: +30% só contra alvo com efeito negativo.
  assert.equal(skillDamage({ rate: 1, pow: 1 }, stats, [{ set: "rage", count: 1 }]).normal, base);
  assert.equal(skillDamage({ rate: 1, pow: 1 }, stats, [{ set: "rage", count: 1 }], { debuffed: true }).normal, Math.round(935.5 * 1.3));
});

// Os 20 heróis mais usados no RTA (temporada de dezembro/2026) precisam ter os dados de dano.
const TOP_RTA = [
  "c7016",
  "c2188",
  "c2185",
  "c5002",
  "c2131",
  "c2112",
  "c5112",
  "c6024",
  "c2076",
  "c5154",
  "c1191",
  "c6005",
  "c2181",
  "c1153",
  "c1183",
  "c1104",
  "c2186",
  "c2124",
  "c2148",
  "c2184",
];
const noData = !fs.existsSync(path.join(DATA_DIR, "herodata.json")) && "sem data/herodata.json";

test("dano: os 20 mais usados no RTA têm skill de dano, salvo os que o Fribbels ainda não tem", { skip: noData }, () => {
  // Herói novo demais (ex.: Psyche e Bunny Girl Maid Cecilia em 12/2026) não está no herodata do Fribbels, e o
  // E7GW não publica os multiplicadores: fica sem dano até o Fribbels incluir (a busca diária baixa de novo).
  const inFribbels = loadSkills();
  const missing = TOP_RTA.filter((code) => inFribbels.has(code) && !Object.keys(damageSkills(code)).length);
  assert.deepEqual(missing, []);
  assert.ok(TOP_RTA.filter((code) => inFribbels.has(code)).length >= 15, "o herodata deveria ter a maioria do top 20");
});

test("otimizador: rankBy ordena as builds pelo dano da skill", { skip: noData }, async () => {
  const { parseGear } = await import("../src/domain/gear.js");
  const { defaultTarget } = await import("../src/domain/data.js");
  const { optimizeMany } = await import("../src/domain/optimizer.js");
  const { items } = parseGear(fs.readFileSync(new URL("../../tests/testgear_fribbels.txt", import.meta.url)));
  const [r] = optimizeMany([defaultTarget("c1144")], items, { rankBy: "S1", top: 5 });
  assert.ok(r.builds.length > 1 && r.builds.length <= 5);
  const dmg = r.builds.map((b: any) => b.damage.S1.expected);
  assert.deepEqual(
    dmg,
    [...dmg].sort((a, b) => b - a),
  );
});

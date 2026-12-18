// Reforja lv85 -> lv90 (lógica do Fribbels): estimativa de rolls e valores reforjados.
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { parseGear } from "../src/domain/gear.js";
import { estimateRolls, isReforgeable, reforgeCandidates, reforgeItem } from "../src/domain/reforge.js";

const epic = (subs: Record<string, number>, extra: any = {}) => ({
  id: "x",
  slot: "boots",
  set: "speed",
  level: 85,
  enhance: 15,
  rank: "Epic",
  main: { type: "atk_pct", value: 60 },
  subs,
  ...extra,
});

test("reforja: rolls bem definidos (flats e velocidade no máximo)", () => {
  const it = epic({ hp: 174, def: 31, atk: 39, spd: 24 });
  assert.deepEqual(estimateRolls(it), { hp: 1, def: 1, atk: 1, spd: 6 });
  const r = reforgeItem(it)!;
  assert.equal(r.level, 90);
  assert.equal(r.main.value, 65); // principal % vai para 65
  assert.deepEqual(r.subs, { hp: 230, def: 40, atk: 50, spd: 28 });
});

test("reforja: roll que sobra vai para o sub mais acima do esperado", () => {
  // Mínimos: atk% 3, crít 1, dano crít 1, vel 3 = 8 rolls; o 9º vai para o atk% (20 é o mais acima de 3 x 6).
  const it = epic({ atk_pct: 20, chc: 4, chd: 6, spd: 9 });
  assert.deepEqual(estimateRolls(it), { atk_pct: 4, chc: 1, chd: 1, spd: 3 });
  assert.deepEqual(reforgeItem(it)!.subs, { atk_pct: 25, chc: 5, chd: 7, spd: 11 });
});

test("reforja: usa os rolls do gear.txt quando vierem", () => {
  const it = epic({ atk_pct: 20, chc: 4, chd: 6, spd: 9 }, { rolls: { atk_pct: 3, chc: 1, chd: 2, spd: 3 } });
  assert.deepEqual(reforgeItem(it)!.subs, { atk_pct: 24, chc: 5, chd: 8, spd: 11 });
});

test("reforja: só lv85 +15, e nunca a arma da Gaveleet", () => {
  assert.equal(isReforgeable(epic({ spd: 4 }, { enhance: 12 })), false);
  assert.equal(isReforgeable(epic({ spd: 4 }, { level: 88 })), false);
  assert.equal(isReforgeable(epic({ spd: 4 }, { name: "GaveleetsSword" })), false);
  assert.equal(reforgeItem(epic({ spd: 4 }, { level: 90 })), null);
});

test("reforja: candidatos do gear de teste, ordenados pela nota", () => {
  const { items } = parseGear(fs.readFileSync(new URL("../../tests/testgear_fribbels.txt", import.meta.url)));
  const list = reforgeCandidates(items);
  assert.ok(list.length > 50);
  for (let i = 1; i < list.length; i++) assert.ok(list[i - 1].score >= list[i].score);
  for (const { item } of list) {
    // Toda peça Épica +15 soma 9 rolls (4 iniciais + 5 aprimoramentos), e nenhum sub passa de 6.
    const rolls = Object.values(item.reforged.rolls as Record<string, number>);
    assert.ok(rolls.every((r) => r >= 1 && r <= 6));
    if (item.rank === "Epic" && Object.keys(item.subs).length === 4)
      assert.equal(
        rolls.reduce((a, b) => a + b, 0),
        9,
        JSON.stringify(item.reforged.from),
      );
  }
  // Só os status pedidos entram na nota.
  const spdOnly = reforgeCandidates(items, new Set(["spd"]));
  assert.ok(
    spdOnly.every(({ item, score }) => score === Math.round((item.reforged.gain.spd || 0) * 2 * 10) / 10 || item.main.type === "spd"),
  );
});

test("otimizador com reforja: builds iguais ou melhores e lista do que reforjar", async () => {
  const { defaultTarget } = await import("../src/domain/data.js");
  const { optimizeMany } = await import("../src/domain/optimizer.js");
  const { items } = parseGear(fs.readFileSync(new URL("../../tests/testgear_fribbels.txt", import.meta.url)));
  const targets = [defaultTarget("c1144")];
  const [plain] = optimizeMany(targets, items, {});
  const [ref] = optimizeMany(targets, items, { reforge: true });
  assert.ok(ref.builds.length > 0);
  assert.ok(ref.builds[0].score >= plain.builds[0].score, "reforjar não pode piorar a melhor build");
  assert.deepEqual(
    ref.reforge.map((r: any) => r.id),
    ref.builds[0].items.filter((i: any) => i.reforged).map((i: any) => i.id),
  );
  assert.deepEqual(plain.reforge, []);
});

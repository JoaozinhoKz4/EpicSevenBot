// Fase 3: comparar builds, sugestão de upgrade e limpeza do link de build compartilhada.
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { diffPieces } from "../src/domain/compare.js";
import { parseGear } from "../src/domain/gear.js";
import { gearScore, suggestUpgrades } from "../src/domain/upgrade.js";

const piece = (slot: string, set: string, main: string, subs: Record<string, number>, id = slot) => ({
  id,
  slot,
  set,
  level: 90,
  enhance: 15,
  main: { type: main, value: 1 },
  subs,
});

test("comparar: diferença de set, principal e subs peça a peça", () => {
  const mine = [piece("weapon", "speed", "atk", { spd: 10, chc: 8 }), piece("boots", "speed", "spd", { atk_pct: 10 }, "b1")];
  const other = [piece("weapon", "attack", "atk", { spd: 4, chd: 6 }, "w2"), piece("boots", "speed", "spd", { atk_pct: 10 }, "b1")];
  const d = diffPieces(mine, other);
  const w = d.find((p) => p.slot === "weapon")!;
  assert.equal(w.sameSet, false);
  assert.equal(w.sameMain, true);
  assert.deepEqual(w.subs, { spd: 6, chc: 8, chd: -6 });
  const b = d.find((p) => p.slot === "boots")!;
  assert.equal(b.sameItem, true);
  assert.deepEqual(b.subs, {});
  // Slot vazio dos dois lados aparece sem peça.
  assert.equal(d.find((p) => p.slot === "ring")!.mine, null);
});

test("upgrade: nota de subs com os pesos do Fribbels", () => {
  assert.equal(gearScore({ subs: { spd: 10, atk_pct: 8 } }), 28); // 10 x 2 + 8 x 1
});

test("upgrade: sugestões no gear de teste", () => {
  const { items } = parseGear(fs.readFileSync(new URL("../../tests/testgear_fribbels.txt", import.meta.url)));
  const r = suggestUpgrades(items, { heroes: ["c1144", "c5001"], top: 2 });
  assert.equal(r.heroes.length, 2);
  // "Aprimorar" só tem peça abaixo de +15; "reforjar" só lv85; "vender" nunca tem peça equipada ou com cadeado.
  assert.ok(r.enhance.every((p: any) => p.enhance < 15));
  assert.ok(r.reforge.every((p: any) => p.level === 85));
  const byId = new Map(items.map((it: any) => [it.id, it]));
  assert.ok(r.sell.every((p: any) => !byId.get(p.id).equippedBy && !byId.get(p.id).locked && p.gearScore < r.sellBelow));
  // Peça sugerida para venda não pode estar entre as usadas.
  const used = new Set([...r.enhance, ...r.reforge].map((p: any) => p.id));
  assert.ok(r.sell.every((p: any) => !used.has(p.id)));
});

test("compartilhar: o link guarda só os campos da build", async () => {
  const { sanitizeBuild } = await import("../src/domain/share.js");
  const b = sanitizeBuild({
    hero: { code: "c1144", name: "Herói" },
    stats: { atk: 3000.123, hp: "x" },
    sets: [{ set: "speed", count: 1 }],
    damage: { S1: { normal: 10, crit: 20, expected: 15, targets: 1 }, hack: { expected: 1 } },
    items: [
      {
        id: "segredo",
        slot: "weapon",
        set: "speed",
        level: 90,
        enhance: 15,
        main: { type: "atk", value: 525 },
        subs: { spd: 4 },
        equippedBy: "Outro",
      },
    ],
    owner: "não deve ir",
  });
  assert.equal(b.stats.atk, 3000.1);
  assert.equal(b.stats.hp, null);
  assert.deepEqual(Object.keys(b.damage), ["S1"]);
  assert.equal("id" in b.items[0], false);
  assert.equal("equippedBy" in b.items[0], false);
  assert.equal("owner" in b, false);
  assert.throws(() => sanitizeBuild({ items: [] }), /peças/);
});

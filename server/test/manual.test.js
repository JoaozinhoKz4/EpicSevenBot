import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { applyManual, deleteManualHero, loadManual, saveManualHero, setManualFile } from "../src/manualGear.js";

const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "e7m-")), "manual-gear.json");
setManualFile(tmp);
const item = (id, slot, equippedId = null) => ({ id, slot, set: "speed", level: 88, enhance: 15, rank: "Epic", main: { type: slot === "weapon" ? "atk" : "spd", value: 100 }, subs: { spd: 10 }, equippedId, equippedBy: equippedId ? "Velha" : null });
const parsed = {
  items: [item("1", "weapon", "h9"), item("2", "boots"), item("3", "ring", "h9")],
  owned: ["c1001"], geared: { c1001: 2 }, heroCodeById: { h9: "c1001" }, skipped: 0,
};

test("gear manual: peça do inventário + peça digitada", () => {
  saveManualHero("c2188", {
    items: {
      weapon: { ref: "1" },
      helmet: { set: "health", main: { type: "hp", value: "2700" }, enhance: 15, subs: { spd: "18", hp_pct: "20,5", chc: "" } },
    },
  }, new Set(["1", "2", "3"]));
  const g = applyManual(parsed, loadManual(), () => "Psyche");
  assert.ok(g.owned.includes("c2188"));
  assert.equal(g.geared.c2188, 2);
  assert.equal(g.geared.c1001, 1); // a arma saiu da Velha
  const mine = g.items.filter((i) => i.equippedId === "manual:c2188");
  assert.deepEqual(mine.map((i) => i.slot).sort(), ["helmet", "weapon"]);
  const helm = mine.find((i) => i.slot === "helmet");
  assert.equal(helm.set, "health");
  assert.deepEqual(helm.subs, { spd: 18, hp_pct: 20.5 });
  assert.equal(parsed.items[0].equippedId, "h9", "não altera o gear original");
});

test("gear manual: validações", () => {
  assert.throws(() => saveManualHero("c2188", { items: { ring: { ref: "999" } } }, new Set(["1"])), /não está no gear/);
  assert.throws(() => saveManualHero("c2188", { items: { weapon: { set: "speed", main: { type: "spd", value: 40 } } } }), /principal inválido/);
  assert.throws(() => saveManualHero("c2188", { items: { boots: { set: "speed", main: { type: "spd", value: 45 }, subs: { spd: 5 } } } }), /repetir/);
  assert.throws(() => saveManualHero("c2188", { items: { boots: { set: "xx", main: { type: "spd", value: 45 } } } }), /conjunto/);
});

test("gear manual: só marcar que tem o herói e apagar", () => {
  saveManualHero("c1189", { owned: true, items: {} });
  assert.ok(applyManual(parsed).owned.includes("c1189"));
  deleteManualHero("c1189");
  assert.ok(!applyManual(parsed).owned.includes("c1189"));
});

test("gear manual: gear.txt novo descarta o que já traz", async () => {
  const { pruneManual } = await import("../src/manualGear.js");
  const typed = { set: "speed", main: { type: "spd", value: 45 }, subs: { chc: 12 } };
  saveManualHero("c2188", { items: { weapon: { ref: "1" }, boots: typed, ring: { set: "hit", main: { type: "eff", value: 65 }, subs: { spd: 10 } } } }, new Set(["1"]));
  saveManualHero("c1189", { items: { boots: typed } });
  const novo = {
    items: [{ id: "77", slot: "boots", set: "speed", main: { type: "spd", value: 45 }, subs: { chc: 12 } }],
    owned: ["c1189"], heroCodeById: { h1: "c1189" },
  };
  const r = pruneManual(novo);
  assert.deepEqual(r.removed, ["c1189"]); // o arquivo já traz a Nil
  assert.deepEqual(r.trimmed.c2188.sort(), ["boots", "weapon"]);
  assert.deepEqual(Object.keys(loadManual().heroes.c2188.items), ["ring"]); // só a peça que não existe no arquivo
});

test("gear manual: código de exportar/importar", async () => {
  const { exportCode, importCode } = await import("../src/manualGear.js");
  const eq = {
    weapon: { slot: "weapon", set: "speed", enhance: 15, main: { type: "atk", value: 515 }, subs: { spd: 18, chc: 9 } },
    boots: { slot: "boots", set: "immunity", enhance: 12, main: { type: "spd", value: 40 }, subs: { hp_pct: 7.5 } },
  };
  const code = exportCode("c2188", "Psyche", eq);
  assert.match(code, /^E7GEAR1:/);
  const inv = [{ id: "x9", slot: "weapon", set: "speed", main: { type: "atk", value: 515 }, subs: { spd: 18, chc: 9 } }];
  const r = importCode(`  ${code}\n`, inv);
  assert.equal(r.code, "c2188");
  assert.equal(r.pieces.weapon.ref, "x9");
  assert.equal(r.pieces.boots.set, "immunity");
  assert.equal(r.pieces.boots.enhance, 12);
  assert.throws(() => importCode("abc"), /E7GEAR1/);
  assert.throws(() => importCode("E7GEAR1:%%%"), /inválido/);
});

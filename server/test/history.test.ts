import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
// Histórico e ajustes ficam só em memória nos testes (context.js).
const { resetUserData } = await import("../src/domain/context.js");
const { buildSnapshot, deleteSnapshot, heroHistory, heroMenu, listSnapshots, recordUpload } = await import("../src/domain/history.js");

// Precisa de um gear.txt real (com heróis e itens equipados): tests/gear_usuario.txt, fora do git.
const GEAR = new URL("../../tests/gear_usuario.txt", import.meta.url);
const skip = !fs.existsSync(GEAR) && "sem tests/gear_usuario.txt";
const user = `_teste_${process.pid}`;

test("foto do gear guarda a build de cada herói e o dono de cada item", { skip }, () => {
  const snap = buildSnapshot(fs.readFileSync(GEAR));
  const geared = Object.values(snap.heroes).filter((h) => h.items.length);
  assert.ok(geared.length > 0);
  assert.ok(geared.every((h) => h.items.length <= 6));
  assert.equal(
    Object.keys(snap.owners).length,
    geared.reduce((n, h) => n + h.items.length, 0),
  );
});

test("histórico separa builds diferentes do mesmo herói e não duplica arquivo igual", { skip }, () => {
  const raw = fs.readFileSync(GEAR, "utf8");
  const data = JSON.parse(raw.replace(/^\uFEFF/, ""));
  assert.equal(recordUpload(user, raw, { date: Date.parse("2026-11-01") }).saved, true);
  assert.equal(recordUpload(user, raw, { date: Date.parse("2026-11-02") }).duplicate, true);

  // Tira a arma de um herói e a deixa solta no inventário.
  const it = data.items.find((i) => /^\d+$/.test(String(i.ingameEquippedId)) && String(i.gear || i.type).toLowerCase() === "weapon");
  const hid = String(it.ingameEquippedId);
  delete it.ingameEquippedId;
  assert.equal(recordUpload(user, JSON.stringify(data), { date: Date.parse("2026-12-01") }).saved, true);
  assert.equal(listSnapshots(user).length, 2);

  const menu = heroMenu(user).find((h) => h.id === hid);
  assert.equal(menu.builds, 2);
  const h = heroHistory(user, hid);
  assert.equal(h.periods.length, 2);
  assert.ok(h.periods[0].current);
  assert.ok(h.periods[0].missing.includes("weapon") && !h.periods[1].missing.includes("weapon"));
  const old = h.periods[1].items.find((x) => x.slot === "weapon");
  assert.equal(old.status, "free");
  assert.equal(
    h.periods[1].items.filter((x) => x.slot !== "weapon").every((x) => x.status === "here" && x.sameAsNow),
    true,
  );

  deleteSnapshot(user, listSnapshots(user)[1].id);
  assert.equal(heroHistory(user, hid).periods.length, 1);
});

test("peça nova sem slot e com principal zerado é lida pelo código e pelo valor base", async () => {
  const { parseGear } = await import("../src/domain/gear.js");
  const raw = JSON.stringify({
    heroes: [{ id: 1, code: "c2188", name: "Psyche", stars: 6 }],
    items: [
      {
        code: "emp16_w",
        id: 10,
        level: 0,
        enhance: 15,
        rank: "Epic",
        set: "ProtectionSet",
        f: "set_shield",
        main: { type: "Attack", value: 0 },
        op: [["att", 103]],
        substats: [{ type: "Speed", value: 8 }],
        ingameEquippedId: "1",
      },
      {
        code: "emp16_b",
        id: 11,
        level: 0,
        enhance: 15,
        rank: "Epic",
        f: "set_might",
        main: { type: "HealthPercent", value: 0 },
        op: [["max_hp_rate", 0.13]],
        substats: [],
        ingameEquippedId: "1",
      },
    ],
  });
  const g = parseGear(raw);
  assert.equal(g.skipped, 0);
  const [w, b] = g.items;
  assert.deepEqual([w.slot, w.main, w.autoFix, w.noLevel], ["weapon", { type: "atk", value: 515 }, ["slot", "main"], true]);
  assert.deepEqual([b.slot, b.set, b.main], ["boots", "might", { type: "hp_pct", value: 65 }]);
});

test("ajuste de peça vale nas fotos antigas e o gear manual entra no histórico", async () => {
  const { saveFix } = await import("../src/domain/itemFixes.js");
  resetUserData();
  const u = "_ajuste";
  const raw = JSON.stringify({
    heroes: [
      { id: 1, code: "c2188", name: "Psyche", stars: 6 },
      { id: 2, code: "c1017", name: "Achates", stars: 6 },
    ],
    items: [
      {
        code: "emp16_w",
        id: 10,
        level: 0,
        enhance: 15,
        rank: "Epic",
        set: "ProtectionSet",
        main: { type: "Attack", value: 0 },
        op: [["att", 103]],
        substats: [{ type: "Speed", value: 8 }],
        ingameEquippedId: "1",
      },
      {
        code: "x_h",
        id: 20,
        gear: "Helmet",
        level: 85,
        enhance: 15,
        rank: "Epic",
        set: "SpeedSet",
        main: { type: "Health", value: 2700 },
        substats: [],
        ingameEquippedId: "2",
      },
    ],
  });
  recordUpload(u, raw, { date: Date.parse("2026-12-01") });
  let h = heroHistory(u, "1");
  assert.equal(h.periods[0].items[0].noLevel, true);
  // Corrige o nível e um substatus da arma: a foto antiga passa a mostrar a peça corrigida.
  const { parseGear } = await import("../src/domain/gear.js");
  saveFix(parseGear(raw).items[0], { level: 88, subs: { spd: 9 } });
  h = heroHistory(u, "1");
  assert.deepEqual([h.periods[0].items[0].level, h.periods[0].items[0].subs, h.periods[0].items[0].fixed], [88, { spd: 9 }, true]);
  // Gear manual da Achates vira uma nova foto "manual" com outra build.
  const manual = {
    heroes: {
      c1017: {
        owned: true,
        items: {
          helmet: {
            slot: "helmet",
            set: "health",
            level: 85,
            enhance: 15,
            rank: "Epic",
            main: { type: "hp", value: 2765 },
            subs: { spd: 4 },
          },
        },
      },
    },
  };
  const r = recordUpload(u, raw, { kind: "manual", manual, date: Date.parse("2026-12-02") });
  assert.equal(r.saved, true);
  assert.equal(recordUpload(u, raw, { kind: "manual", manual, date: Date.parse("2026-12-03") }).duplicate, true);
  const a = heroHistory(u, "2");
  assert.equal(a.periods.length, 2);
  assert.equal(a.periods[0].manual, true);
  assert.deepEqual(
    a.periods[0].items.map((it) => [it.set, it.manual]),
    [["health", true]],
  );
  assert.equal(heroMenu(u).find((x) => x.id === "1").toCheck, 0);
});

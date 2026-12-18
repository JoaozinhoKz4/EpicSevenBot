import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { aggregate, parsePvePage } from "../src/domain/pve/scrape.js";
import { buildPriority, stageLabelPt } from "../src/domain/priority.js";
import { constellationScores } from "../src/domain/pve/constellation.js";
import { loadHeroes } from "../src/domain/data.js";

const snapshot = JSON.parse(fs.readFileSync(new URL("../src/domain/pve/snapshot.json", import.meta.url), "utf8"));

function fakePage(obj) {
  const flight = `42:["$","$L58",null,{"data":${JSON.stringify(obj)}}]\n`;
  return `<html><script>self.__next_f.push([1,${JSON.stringify(flight)}])</script></html>`;
}

test("lê o objeto de times do payload da página e resume por herói", () => {
  const html = fakePage({
    mode: "expedition",
    groups: [
      {
        label: "Boss {A}",
        slug: "a",
        stages: [
          {
            key: "a-1",
            sub: "Stage 1",
            heroes: [
              ["c1", 1, 80],
              ["c2", 2, 20],
            ],
          },
          { key: "a-2", sub: "Stage 2", heroes: [["c1", 1, 40]] },
        ],
      },
    ],
    heroes: {},
  });
  const page = parsePvePage(html);
  assert.equal(page.stages.length, 2);
  assert.equal(page.stages[0].label, "Boss {A} · Stage 1");
  const agg = aggregate(page);
  assert.deepEqual(agg.heroes.c1, [60, 80, 2, "Boss {A} · Stage 1"]);
  assert.deepEqual(agg.heroes.c2, [10, 20, 1, "Boss {A} · Stage 1"]);
});

test("rótulos de estágio em português", () => {
  assert.equal(stageLabelPt("Wyvern · Hell"), "Wyvern · Infernal");
  assert.equal(stageLabelPt("Floor 12"), "Andar 12");
});

test("prioridade: forte em RTA ou em PVE vai para buildar; sem uso vai para não precisa", () => {
  const rta = {
    gamesCount: 1000,
    heroes: [
      { code: "cRTA", name: "Meta", wins: 220, losses: 200, prebans: 10, appearances: 430 },
      { code: "cMeh", name: "Raro", wins: 5, losses: 5, prebans: 0, appearances: 10 },
    ],
  };
  const list = buildPriority({
    owned: ["cRTA", "c1145", "cMeh", "cNada", "cRTA"],
    geared: { cRTA: 4 },
    catalog: { c1145: { name: "Brieg", rarity: 5 } },
    rta,
    pve: snapshot,
  });
  const by = Object.fromEntries(list.map((h) => [h.code, h]));
  assert.equal(list.length, 4); // repetidos contam uma vez
  assert.equal(by.cRTA.tier, "build");
  assert.equal(by.cRTA.geared, 4);
  assert.equal(by.c1145.tier, "build");
  assert.ok(by.c1145.pveScore > 90);
  assert.equal(by.cNada.tier, "skip");
  assert.equal(by.cNada.score, 0);
  assert.ok(by.cMeh.score < by.cRTA.score);
  assert.ok(list[0].score >= list[list.length - 1].score);
});

test("Provação das Constelações: todos os nomes existem e peça-chave vai para buildar", () => {
  const catalog = loadHeroes();
  const { scores, missing } = constellationScores(catalog);
  assert.deepEqual(missing, []);
  const pyllis = Object.values(catalog).find((h) => h.name === "Shadow Knight Pyllis").code;
  assert.equal(scores.get(pyllis).score, 100);
  const list = buildPriority({ owned: [pyllis], catalog, rta: null, pve: null });
  assert.equal(list[0].tier, "build");
  assert.match(list[0].why[0].text, /peça-chave contra Ethel/);
});

test("GvG: herói forte em defesa vai para buildar no foco GvG", () => {
  const gvg = {
    defenses: [
      {
        rank: 1,
        heroes: [
          { code: "cDef", name: "Def" },
          { code: "cX", name: "X" },
          { code: "cY", name: "Y" },
        ],
        battles: 900,
        holds: 90,
        counters: [
          {
            heroes: [
              { code: "cAtk", name: "Atk" },
              { code: "cZ", name: "Z" },
              { code: "cW", name: "W" },
            ],
            w: 95,
            l: 5,
            battles: 100,
          },
        ],
        community: [],
        reports: [],
      },
      {
        rank: 2,
        heroes: [
          { code: "cA", name: "A" },
          { code: "cB", name: "B" },
          { code: "cC", name: "C" },
        ],
        battles: 9100,
        holds: 500,
        counters: [],
        community: [],
        reports: [],
      },
    ],
  };
  const list = buildPriority({ owned: ["cDef", "cAtk", "cNada"], catalog: {}, rta: null, pve: null, gvg });
  const by = Object.fromEntries(list.map((h) => [h.code, h]));
  assert.equal(by.cDef.tiers.gvg, "build");
  assert.equal(by.cAtk.tiers.gvg, "build");
  assert.equal(by.cNada.tiers.gvg, "skip");
  assert.equal(by.cDef.tiers.rta, "skip");
  assert.equal(by.cDef.scores.all, by.cDef.score);
  assert.match(by.cDef.why.map((w) => w.text).join(" "), /GvG defesa/);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanTeam, gvgIdeas, triosOf } from "../src/domain/arena/index.js";
import { loadGvg } from "../src/domain/gvg/index.js";
import { bestFourth, rankAttacks, wilson } from "../../client/src/components/arena/arenaRank.js";

test("Arena: 4 heróis viram 4 trios", () => {
  const t = triosOf(["a1", "b2", "c3", "d4"]);
  assert.equal(t.length, 4);
  for (const x of t) assert.equal(x.length, 3);
});

test("Arena: time limpo, sem repetir e dentro do limite", () => {
  assert.deepEqual(cleanTeam(["c1001", "c1001", "c2002"], 1, 4), ["c1001", "c2002"]);
  assert.equal(cleanTeam(["c1", "c2", "c3", "c4", "c5"], 1, 4), null);
  assert.equal(cleanTeam(["<script>"], 1, 4), null);
});

test("Arena: ideias da GvG acham o trio do top 50 dentro de uma defesa de 4", () => {
  const g = loadGvg();
  // A defesa mais bem colocada que tenha counters com heróis conhecidos: no snapshot que vem com o código
  // (usado no CI) a top 1 pode não ter counters, ao contrário dos dados baixados mais recentes.
  const top = [...g.defenses].sort((a, b) => a.rank - b.rank).find((d) => d.counters.some((c) => c.heroes.every((h) => h.code)));
  const trio = top.heroes.map((h) => h.code);
  const extra = Object.keys(g.kits).find((c) => !trio.includes(c));
  const ideas = gvgIdeas([...trio, extra], g);
  const hit = ideas.find((i) => i.defId === top.id);
  assert.ok(hit);
  assert.deepEqual(hit.left, [extra]);
  assert.ok(hit.counters.length > 0);
});

test("Arena: Wilson prefere muitas lutas a poucas", () => {
  assert.ok(wilson(1800, 2000) > wilson(3, 3));
  assert.equal(wilson(0, 0), 0);
});

test("Arena: ranking junta guia do jogo e lutas suas", () => {
  const hero = (c) => ({ code: c, name: c });
  const def = { id: "d", heroes: ["x1", "x2", "x3", "x4"] };
  const at = "2026-12-10T00:00:00Z";
  const records = [
    { defId: "d", kind: "guia", attack: ["a1", "a2", "a3", "a4"], key: "a1+a2+a3+a4", rate: 0.95, battles: 900, at },
    { defId: "d", kind: "guia", attack: ["b1", "b2", "b3", "b4"], key: "b1+b2+b3+b4", rate: 1, battles: 4, at },
    { defId: "d", kind: "luta", attack: ["b1", "b2", "b3", "b4"], key: "b1+b2+b3+b4", result: "loss", at },
    { defId: "outra", kind: "guia", attack: ["c1"], key: "c1", rate: 1, battles: 9999, at },
  ];
  const r = rankAttacks(def, records, {}, hero);
  assert.equal(r.length, 2);
  assert.equal(r[0].key, "a1+a2+a3+a4");
  assert.equal(r[1].losses, 1);
});

test("Arena: 4º herói sai da lista de candidatos com kit", () => {
  const g = loadGvg();
  const codes = Object.keys(g.kits).slice(0, 12);
  const hero = (c) => ({ code: c, name: c });
  const out = bestFourth(codes.slice(0, 3), codes.slice(3, 7), codes, g.kits, hero);
  assert.ok(out.length > 0);
  for (const f of out) assert.ok(!codes.slice(0, 3).includes(f.code));
});

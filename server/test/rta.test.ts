import { test } from "node:test";
import assert from "node:assert/strict";
import { buildModel, draftPhase, pickOrder, recommend } from "../src/domain/rta/model.js";
import { parseHeroPage, parseHeroesPage } from "../src/domain/rta/scrape.js";

// Dados inventados: A é forte, B combina com A, C vence A, D e E são medianos.
const h = (code, wins, losses, extra: any = {}) => ({
  code,
  name: code,
  appearances: wins + losses,
  wins,
  losses,
  postbans: 10,
  prebans: 0,
  paired: {},
  against: {},
  pickOrder: {},
  ...extra,
});
const data = {
  gamesCount: 1000,
  heroes: [
    h("A", 600, 400, { paired: { B: [180, 70] }, against: { C: [40, 110] } }),
    h("B", 500, 500, { paired: { A: [180, 70] } }),
    h("C", 500, 500, { against: { A: [110, 40] } }),
    h("D", 500, 500),
    h("E", 480, 520),
    h("F", 500, 500),
    h("G", 500, 500),
    h("H", 500, 500),
    h("I", 500, 500),
    h("J", 500, 500),
    h("K", 500, 500),
    h("L", 500, 500),
  ],
  allHeroes: [],
};

test("ordem do draft: 1-2-2-2-2-1", () => {
  assert.deepEqual(pickOrder("me"), ["me", "opp", "opp", "me", "me", "opp", "opp", "me", "me", "opp"]);
});

test("fases", () => {
  const base = { first: "me", prebanCount: 2, prebans: { me: [], opp: [] }, picks: { me: [], opp: [] }, postban: {} };
  assert.equal(draftPhase(base).phase, "preban");
  const p = { ...base, prebans: { me: ["X", "Y"], opp: ["Z", "W"] } };
  assert.deepEqual(draftPhase(p), { phase: "pick", turn: "me", picksLeftInTurn: 1, step: 0 });
  assert.equal(draftPhase({ ...p, picks: { me: ["A"], opp: [] } }).picksLeftInTurn, 2);
});

test("modelo: força, sinergia e confronto", () => {
  const m = buildModel(data);
  assert.ok(m.winProb(["A"], ["D"]) > 0.55);
  assert.ok(m.syn("A", "B") > 0.1);
  assert.ok(m.vs("C", "A") > 0.1);
  assert.ok(Math.abs(m.vs("A", "C") + m.vs("C", "A")) < 1e-9);
});

test("recomenda o melhor herói e o parceiro de sinergia", () => {
  const m = buildModel(data);
  const st = { first: "me", prebanCount: 0, protectedSlot: 3, prebans: { me: [], opp: [] }, picks: { me: [], opp: [] } };
  const r1 = recommend(m, st);
  assert.equal(r1.phase, "pick");
  assert.equal(r1.suggestions[0].code, "A");
  const r2 = recommend(m, { ...st, picks: { me: ["A"], opp: ["D", "E"] } });
  assert.equal(r2.suggestions[0].code, "B");
  assert.ok(r2.pair.codes.includes("B"));
  // Do outro lado, quem pega contra A é C.
  const r3 = recommend(m, { ...st, picks: { me: ["A"], opp: [] } });
  assert.equal(r3.turn, "opp");
  assert.equal(r3.suggestions[0].code, "C");
});

test("pós-ban respeita o pick protegido", () => {
  const m = buildModel(data);
  const st = {
    first: "me",
    prebanCount: 0,
    protectedSlot: 1,
    prebans: { me: [], opp: [] },
    picks: { me: ["A", "B", "D", "E", "F"], opp: ["C", "G", "H", "I", "J"] },
  };
  const r = recommend(m, st);
  assert.equal(r.phase, "postban");
  assert.ok(!r.postban.theirOptions.some((x) => x.code === "A"));
  assert.ok(!r.postban.myOptions.some((x) => x.code === "C"));
  const done = recommend(m, { ...st, postban: { me: "G", opp: "B" } });
  assert.equal(done.phase, "result");
});

const rscHtml = (obj) => {
  const line = `5:${JSON.stringify(["$", "$L9", null, obj])}\n`;
  return `<script>self.__next_f.push([1,${JSON.stringify(line)}])</script>`;
};

test("leitura do payload do site", () => {
  const html =
    rscHtml({ seasons: [{ code: "s1", name: "Temporada 1" }] }) +
    rscHtml({
      data: [
        {
          hero_code: "c1",
          hero_name: "Um",
          season_code: "s1",
          total_games: 10,
          total_wins: 6,
          total_losses: 4,
          total_bans: 1,
          total_prebans: 3,
        },
      ],
      gamesCount: "50",
    });
  const p = parseHeroesPage(html);
  assert.equal(p.season, "s1");
  assert.equal(p.gamesCount, 50);
  assert.deepEqual(p.heroes[0], { code: "c1", name: "Um", appearances: 10, wins: 6, losses: 4, postbans: 1, prebans: 3 });
  const d = parseHeroPage(
    rscHtml({
      pairedWithStats: [{ paired_with_hero_code: "c2", total_wins: 3, total_losses: 1 }],
      playedAgainstStats: [{ played_against_hero_code: "c3", total_wins: 1, total_losses: 2 }],
      pickOrderStats: [],
    }),
  );
  assert.deepEqual(d.paired, { c2: [3, 1] });
  assert.deepEqual(d.against, { c3: [1, 2] });
});

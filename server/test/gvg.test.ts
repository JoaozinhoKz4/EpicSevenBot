import { test } from "node:test";
import assert from "node:assert/strict";
import { loadGvg } from "../src/domain/gvg/index.js";
import { isoDay, parseCounters, parseDefenses, parseTakinha } from "../src/domain/gvg/parse.js";

test("GvG: todos os heróis da cópia têm código no herodata", () => {
  const g = loadGvg();
  assert.deepEqual(g.missing, []);
  assert.ok(g.defenses.length >= 50);
  for (const d of g.defenses) {
    assert.equal(d.heroes.length, 3);
    for (const c of d.counters) assert.equal(c.heroes.length, 3);
  }
});

test("GvG: ids das defesas não se repetem", () => {
  const ids = loadGvg().defenses.map((d) => d.id);
  assert.equal(new Set(ids).size, ids.length);
});

test("GvG: artefatos vêm das soluções do E7GW e do Samuh", () => {
  const g = loadGvg();
  const lisette = Object.values(loadGvg().defenses)
    .flatMap((d) => d.community)
    .flatMap((c) => c.loadout)
    .find((l) => l.name === "Mei Lin");
  assert.ok(lisette?.code);
  assert.ok(g.artifacts[lisette.code].some((a) => a.name === "Flame Dragon's Jewel" && a.gvg > 0));
});

const DEF_HTML = `<table><tr data-def-team="Lisette|Aubade Ludwig|Midnight Gala Lilias"> <td class="rank">1</td> <td><a href="/hero/lisette"><img></a> Lisette / Aubade Ludwig</td> <td class="num">17,034</td> <td class="num">1,183</td> <td class="num">15,851</td> <td class="text-right" data-v="6.94"><span>6.94%</span></td> <td data-v="10"><a>10<span> teams</span></a></td> </tr></table>
<p>Stats from the Dec 6 top-50 report.</p><h2>Other tracked defenses</h2><table><tr data-def-team="Harsetti|Notos|Setsuka"> <td><span>Harsetti / Notos / Setsuka</span></td> <td>10</td> <td>2,466</td> <td>100.00%</td> <td><a>View</a></td> </tr></table>`;

test("E7GW: lê o top 50 e as outras defesas", () => {
  const d = parseDefenses(DEF_HTML, new Date("2026-12-08T00:00:00Z"));
  assert.equal(d.report, "2026-12-06");
  assert.deepEqual(d.top[0], {
    rank: 1,
    heroes: ["Lisette", "Aubade Ludwig", "Midnight Gala Lilias"],
    battles: 17034,
    holds: 1183,
    losses: 15851,
    holdPct: 6.94,
  });
  assert.deepEqual(d.others[0], { heroes: ["Harsetti", "Notos", "Setsuka"], teams: 10, solutionBattles: 2466, bestRate: 1 });
});

const CNT_HTML = `<span data-captured="">e7bot report captured Dec 3, 2026 UTC (5 days ago)</span>
<div data-tab-panel="data"><table><tr data-filter-team="Empyrean Ilynav|Notos|Lisette"> <td class="rank">1</td> <td>Empyrean Ilynav / Notos / Lisette</td> <td class="num">446</td> <td class="num">421</td> <td class="num">25</td> <td><span>94.39%</span></td> </tr></table></div>
<div data-tab-panel="community"><section><div id="build-48" data-filter-team="Shepherd of the Dark Diene|Lady of the Scales|Mei Lin"><div title="1 up · 0 down"></div>
<div><a href="/hero/x"><img data-hero-tip="shepherd-of-the-dark-diene"></a> <span class="min-w-36 text-sm">Shepherd of the Dark Diene</span> <span class="chip chip-gold">Front</span> <span data-artifact-tip="efm03"><img src="/img/artifacts/efm03.png"> <b class="x">Tagehel&#039;s Ancient Book</b><span class="text-gold">+30</span></span> <img src="https://e7gw.xyz/img/sets/set_speed.png" alt="Speed"> Spd <span class="m">232</span></div>
<details open><summary>Defense loadout</summary><div><img data-hero-tip="frieren"><span>Frieren</span></div></details>
<div><span><span>HalfHazardous</span><span>· Nov 11, 2026 · 3 weeks ago</span></span><p>Make sure diene is faster &amp; tanky.</p></div><div><details><p>comentário</p></details></div></div></section></div>`;

test("E7GW: lê placar, soluções da comunidade e artefatos", () => {
  const c = parseCounters(CNT_HTML);
  assert.equal(c.captured, "2026-12-03");
  assert.deepEqual(c.counters, [{ heroes: ["Empyrean Ilynav", "Notos", "Lisette"], w: 421, l: 25 }]);
  assert.equal(c.community.length, 1);
  const b = c.community[0];
  assert.equal(b.tip, "Make sure diene is faster & tanky.");
  assert.equal(b.author, "HalfHazardous");
  assert.equal(b.date, "2026-11-11");
  assert.deepEqual(b.loadout[0], {
    name: "Shepherd of the Dark Diene",
    position: "Front",
    artifact: { code: "efm03", name: "Tagehel's Ancient Book", level: 30 },
    spd: 232,
    sets: ["Speed"],
  });
});

test("EpicSevenBuilds: relatos sem a nota automática", () => {
  const t = parseTakinha({
    defesas: [
      {
        heroes: ["A", "B", "C"],
        counters: [{ heroes: ["D", "E", "F"], wins: 2, losses: 1, notes: "Comp registrada automaticamente por Web Feedback." }],
      },
    ],
  });
  assert.deepEqual(t, [{ heroes: ["A", "B", "C"], reports: [{ heroes: ["D", "E", "F"], w: 2, l: 1, notes: "" }] }]);
  assert.equal(isoDay("Jan 2", new Date("2026-12-08")), "2026-01-02");
});

test("kit: extrai marcadores das skills", async () => {
  const { extractKit } = await import("../src/domain/gvg/kit.js");
  const k = extractKit([
    { indice: 1, nome: "Golpe", buff: [], debuff: [{ id: "stic_stun", nome: "Atordoar" }], efeitos: [], texto: "" },
    {
      indice: 2,
      nome: "Bênção",
      buff: [{ id: "stic_protect", nome: "Barreira" }],
      debuff: [],
      efeitos: [{ id: "cmn_revive" }],
      texto: "Contra-ataca quando um aliado é atingido.",
    },
  ]);
  assert.deepEqual(k.tags.stun, [1]);
  assert.deepEqual(k.tags.revive, [2]);
  assert.deepEqual(k.tags.counter, [2]);
  assert.equal(k.skills[1].name, "Bênção");
});

test("matchup: counters, ameaças e mate primeiro", async () => {
  const { analyzeMatchup } = await import("../../client/src/components/gvg/matchup.js");
  const kits = {
    a1: { tags: { dispel: [1], extinction: [3] } },
    a2: { tags: { cleanse: [2], barrier: [2] } },
    d1: { tags: { immunity: [2], revive: [3] } },
    d2: { tags: { stun: [1], dispel: [3] } },
  };
  const m = analyzeMatchup(
    [
      { code: "a1", name: "A1" },
      { code: "a2", name: "A2" },
    ],
    [
      { code: "d1", name: "D1" },
      { code: "d2", name: "D2" },
    ],
    kits,
  );
  assert.ok(m.counters.some((c) => c.a.includes("a1") && c.d.includes("d1") && /dissipa/.test(c.text)));
  assert.ok(m.counters.some((c) => /Extinção/.test(c.text)));
  assert.ok(m.counters.some((c) => /segura/.test(c.text) && c.d.includes("d2")));
  assert.ok(m.threats.some((t) => t.d.includes("d2") && /Barreira de A2/.test(t.text)));
  assert.equal(m.focus.code, "d2");
  assert.equal(m.missing.length, 0);
});

test("payload traz kits por código (cópia do bot)", async () => {
  const { loadGvg } = await import("../src/domain/gvg/index.js");
  const g = loadGvg();
  assert.ok(Object.keys(g.kits).length > 80);
  assert.ok(Object.values(g.kits).every((k) => k.tags && typeof k.tags === "object"));
});

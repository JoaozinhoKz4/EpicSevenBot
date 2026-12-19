import assert from "node:assert/strict";
import { test } from "node:test";
import { e7gwSlug, elementList, parseE7gwStats, parseTakinhaHeroes } from "../src/domain/heroes.js";
import { heroList, loadHeroes } from "../src/domain/data.js";

test("elemento novo (Éter) e desconhecido não quebram", () => {
  const els = elementList(["fire", "aether", "cosmic"]);
  assert.equal(els.find((e) => e.key === "aether").pt, "Éter");
  const cosmic = els.find((e) => e.key === "cosmic");
  assert.equal(cosmic.pt, "Cosmic");
  assert.equal(cosmic.known, false);
});

test("lista do EpicSevenBuilds", () => {
  const l = parseTakinhaHeroes([
    { codigo: "c2188", nome: "Psyche", nome_pt: "Psyche", elemento: "aether", classe: "knight", raridade: 5, novo: true },
    { codigo: "c5019", nome: "Azure Blood Dancer Ravi", elemento: "", classe: "", raridade: 0 },
    { codigo: "", nome: "lixo" },
  ]);
  assert.equal(l.length, 2);
  assert.deepEqual(l[0], { code: "c2188", name: "Psyche", namePt: null, element: "aether", cls: "knight", rarity: 5, isNew: true });
  assert.equal(l[1].element, null);
});

test("status base da página do E7GW", () => {
  const html = `<section class="gh-panel hp-narrow" data-base-stats="">
<div class="hp-kv"><span class="text-mut">Attack</span><b>794</b></div>
<div class="hp-kv"><span class="text-mut">Health</span><b>7,332</b></div>
<div class="hp-kv"><span class="text-mut">Defense</span><b>767</b></div>
<div class="hp-kv"><span class="text-mut">Speed</span><b>95</b></div>
<div class="hp-kv"><span class="text-mut">Crit Chance</span><b>15%</b></div>
<div class="hp-kv"><span class="text-mut">Crit Damage</span><b>150%</b></div>
<div class="hp-kv"><span class="text-mut">Dual Attack</span><b>3%</b></div>
<div class="hp-kv"><span class="text-mut">Effectiveness</span><b>0%</b></div>
<div class="hp-kv"><span class="text-mut">Effect Resist</span><b>0%</b></div>
</section>`;
  assert.deepEqual(parseE7gwStats(html), { atk: 794, hp: 7332, def: 767, spd: 95, chc: 15, chd: 150, eff: 0, efr: 0 });
  assert.equal(parseE7gwStats("<html>404</html>"), null);
  assert.equal(e7gwSlug("Archdemon's Shadow"), "archdemons-shadow");
  assert.equal(e7gwSlug("Acolyte of the End Kayron"), "acolyte-of-the-end-kayron");
});

test("Psyche entra na base de heróis com o tipo Éter", () => {
  const h = loadHeroes().c2188;
  assert.ok(h, "Psyche no catálogo");
  assert.equal(h.attribute, "aether");
  assert.equal(h.role, "knight");
  assert.equal(h.base.hp, 7332);
  const l = heroList();
  // Não confere isNew: a marca de "herói novo" sai quando a fonte atualiza (sync diário), e o teste
  // não pode depender de quão recente é o cache em DATA_DIR.
  assert.ok(l.find((x) => x.code === "c2188" && x.attribute === "aether"));
  assert.ok(l.find((x) => x.code === "c6023" && x.attribute === "dark")); // anunciado, sem status ainda
});

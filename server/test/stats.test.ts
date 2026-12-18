// Confere a conta de status contra as builds completas do Samuh e roda o otimizador no gear de teste.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR, loadSamuh, sumBonus, defaultTarget } from "../src/domain/data.js";
import { parseGear } from "../src/domain/gear.js";
import { compute } from "../src/domain/stats.js";
import { optimizeMany } from "../src/domain/optimizer.js";

// Sem samuh-builds.json (ex.: no CI, cujo download o site do Samuh bloqueia), este teste é pulado.
const noSamuh = !fs.existsSync(path.join(DATA_DIR, "samuh-builds.json")) && "sem data/samuh-builds.json";

test("status batem com as builds do Samuh (até 1%)", { skip: noSamuh }, () => {
  let total = 0,
    ok = 0;
  for (const p of Object.values(loadSamuh())) {
    for (const c of p.copias) {
      if (!c.completa) continue;
      const raws = c.pecas.map((pc) => ({
        gear: pc.slot,
        set: pc.set,
        main: pc.main_stat,
        substats: pc.substats,
        level: pc.level,
        enhance: pc.enhance,
      }));
      const { items } = parseGear(JSON.stringify(raws));
      const st = compute(c.atributos_base, items, sumBonus(c));
      const ref = c.atributos_referencia;
      const worst = Math.max(...Object.keys(ref).map((k) => Math.abs(st[k] - ref[k]) / Math.max(1, ref[k])));
      total++;
      if (worst <= 0.01) ok++;
    }
  }
  assert.ok(total > 100, `poucas builds: ${total}`);
  assert.equal(ok, total);
});

test("otimizador gera builds no gear de teste do Fribbels", () => {
  const file = path.join(DATA_DIR, "..", "tests", "testgear_fribbels.txt");
  const { items } = parseGear(fs.readFileSync(file));
  const res = optimizeMany([defaultTarget("c1144"), defaultTarget("c5001")], items, {});
  for (const r of res) {
    assert.ok(r.builds.length > 0, `${r.name}: ${r.error}`);
    assert.equal(r.builds[0].items.length, 6);
  }
  const ids = res.flatMap((r) => r.builds[0].items.map((i) => i.id));
  assert.equal(new Set(ids).size, ids.length, "itens repetidos entre heróis");
});

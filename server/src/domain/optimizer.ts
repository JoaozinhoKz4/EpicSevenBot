// Otimizador de builds.
//
// Para cada herói há um alvo (sets, mains de colar/anel/bota, status de referência ou pesos manuais,
// mínimos e máximos). Escolhemos os melhores itens de cada slot por uma nota linear, combinamos as duas
// metades (arma+elmo+armadura x colar+anel+bota), filtramos sets e mínimos e pontuamos. Depois um
// refinamento troca peça a peça usando o inventário inteiro.
import { SLOTS, STATS, STAT_IDX, setNeed } from "./gear.js";
import { N, baseVector, bonusVector, derived, finalMultipliers, itemVector, setBonusTable } from "./stats.js";
import { reforgeItem } from "./reforge.js";
import { buildDamage } from "./damage.js";

// Quanto vale "um roll" de cada status, para comparar status diferentes.
const UNIT_FLAT = { spd: 4, chc: 4.5, chd: 6, eff: 6.5, efr: 6.5 };
const UNIT_PCT = { atk: 0.065, hp: 0.065, def: 0.065 };
const OVER_BONUS = 0.3; // quanto vale passar do alvo
const OVER_CAP = 0.5; // até 150% do alvo conta
const CHC = STAT_IDX.chc;
export const DERIVED_KEYS = ["ehp", "dmg", "mcdmg", "dmgps", "ehpps"];

const hasValues = (o) => Object.values(o || {}).some((v) => v !== null && v !== "" && Number.isFinite(Number(v)));

export class Scorer {
  mult: number[];
  fixed: number[];
  mode: "ref" | "weights";
  ref: number[] | null;
  gainRef: number[];
  w: number[];
  hasMin: boolean;
  hasMax: boolean;
  min: number[];
  max: number[];
  dFilters: any[];

  constructor(target) {
    const base = target.base;
    const bonus = bonusVector(target.bonus, base);
    this.mult = finalMultipliers(target.bonus);
    this.fixed = baseVector(base).map((x, i) => (x + bonus[i]) * this.mult[i]);
    const units = STATS.map((s) => (s in UNIT_PCT ? base[s] * UNIT_PCT[s] : UNIT_FLAT[s]));
    let w;
    if (target.ref) {
      this.mode = "ref";
      this.ref = STATS.map((s) => Number(target.ref[s] ?? 0));
      const gain = this.ref.map((r, i) => Math.max((i === CHC ? Math.min(r, 100) : r) - this.fixed[i], 0));
      this.gainRef = gain.map((g) => (g > 0 ? g : 1));
      w = gain.map((g, i) => (g / units[i] < 0.5 ? 0 : g / units[i])); // ignora status sem investimento
    } else {
      this.mode = "weights";
      this.ref = null;
      this.gainRef = units;
      w = STATS.map((s) => Number(target.weights?.[s] ?? 0) || 0);
    }
    let sum = w.reduce((a, b) => a + b, 0);
    if (sum <= 0) {
      w = new Array(N).fill(0);
      w[STAT_IDX.spd] = 1;
      sum = 1;
    }
    this.w = w.map((x) => x / sum);
    this.hasMin = hasValues(target.min);
    this.hasMax = hasValues(target.max);
    const lim = (o, s, d) =>
      o?.[s] === null || o?.[s] === "" || o?.[s] === undefined || !Number.isFinite(Number(o[s])) ? d : Number(o[s]);
    this.min = STATS.map((s) => lim(target.min, s, -Infinity));
    this.max = STATS.map((s) => lim(target.max, s, Infinity));
    // Filtros de métricas derivadas (EHP, dano...), como os "rating filters" do Fribbels.
    this.dFilters = DERIVED_KEYS.map((k) => [k, lim(target.min, k, -Infinity), lim(target.max, k, Infinity)]).filter(
      ([, lo, hi]) => lo > -Infinity || hi < Infinity,
    );
  }

  /** V: status finais (array de 8) -> nota (100 = igual à referência). */
  score(V) {
    let total = 0;
    for (let i = 0; i < N; i++) {
      const w = this.w[i];
      if (!w) continue;
      const v = i === CHC && V[i] > 100 ? 100 : V[i];
      const x = (v - this.fixed[i]) / this.gainRef[i];
      const f = this.mode === "ref" ? (x < 1 ? x : 1 + OVER_BONUS * Math.min(x - 1, OVER_CAP)) : x;
      total += w * f;
    }
    return 100 * total;
  }

  ok(V) {
    if (this.hasMin) for (let i = 0; i < N; i++) if (V[i] < this.min[i]) return false;
    if (this.hasMax) for (let i = 0; i < N; i++) if (V[i] > this.max[i]) return false;
    if (this.dFilters.length) {
      const d = derived({ atk: V[0], hp: V[1], def: V[2], spd: V[3], chc: V[4], chd: V[5] });
      for (const [k, lo, hi] of this.dFilters) if (d[k] < lo || d[k] > hi) return false;
    }
    return true;
  }

  itemProxy(c) {
    let t = 0;
    for (let i = 0; i < N; i++) {
      let x = c[i] / this.gainRef[i];
      if (this.mode === "ref" && x > 1) x = 1;
      t += x * this.w[i];
    }
    return t;
  }
}

function product(lists) {
  return lists.reduce((acc, list) => acc.flatMap((a) => list.map((b) => [...a, b])), [[]]);
}

export class HeroOptimizer {
  t: any;
  sc: Scorer;
  base: any;
  reqs: [string, number][];
  forceSets: boolean;
  pool: Record<string, any[]>;
  vec: Map<string, number[]>;
  table: any;

  constructor(target, items, options: any = {}) {
    this.t = target;
    this.sc = new Scorer(target);
    this.base = target.base;
    this.reqs = (target.sets || []).filter((r) => r?.set).map((r) => [r.set, Number(r.pieces)]);
    const reqTotal = this.reqs.reduce((a, [, p]) => a + p, 0);
    this.forceSets = options.forceSets !== false && this.reqs.length > 0;
    const reqSets = new Set<any>(this.reqs.map(([s]) => s));
    const mains = target.mains || {};
    this.pool = Object.fromEntries(SLOTS.map((s) => [s, []]));
    for (const it of items) {
      const allowed = mains[it.slot];
      if (allowed?.length && !allowed.includes(it.main.type)) continue;
      if (this.forceSets && reqTotal >= 6 && !reqSets.has(it.set)) continue;
      this.pool[it.slot].push(it);
    }
    this.vec = new Map<any, any>();
    for (const s of SLOTS) for (const it of this.pool[s]) this.vec.set(it.id, itemVector(it, this.base));
    this.table = setBonusTable(this.base);
  }

  evalBuild(build) {
    const mult = this.sc.mult;
    const V = this.sc.fixed.map((x, i) => x / mult[i]);
    const counts: Record<string, any> = {};
    for (const it of build) {
      const v = this.vec.get(it.id);
      for (let i = 0; i < N; i++) V[i] += v[i];
      counts[it.set] = (counts[it.set] || 0) + 1;
    }
    for (const [s, c] of Object.entries(counts)) {
      const t = this.table[s];
      if (!t) continue;
      const times = Math.floor(c / setNeed(s));
      for (let i = 0; i < N; i++) V[i] += t[i] * times;
    }
    for (let i = 0; i < 3; i++) V[i] *= mult[i];
    let ok = this.sc.ok(V);
    if (ok && this.forceSets) ok = this.reqs.every(([s, p]) => (counts[s] || 0) >= p);
    return { V, score: this.sc.score(V), ok };
  }

  candidates(slot, k) {
    const ranked = [...this.pool[slot]].sort((a, b) => this.sc.itemProxy(this.vec.get(b.id)) - this.sc.itemProxy(this.vec.get(a.id)));
    const chosen = [];
    const ids = new Set<any>();
    const add = (it) => {
      if (!ids.has(it.id)) {
        ids.add(it.id);
        chosen.push(it);
      }
    };
    if (this.forceSets) {
      // Garante peças de cada set exigido; o resto sai do ranking geral.
      const per = Math.max(2, Math.floor(k / (this.reqs.length + 1)));
      for (const [s] of this.reqs)
        ranked
          .filter((it) => it.set === s)
          .slice(0, per)
          .forEach(add);
    }
    for (const it of ranked) {
      if (chosen.length >= k) break;
      add(it);
    }
    return chosen;
  }

  half(slots, cands, setKeys) {
    const combos = product(slots.map((s) => cands[s]));
    const M = setKeys.length;
    const idx = Object.fromEntries(setKeys.map((s, i) => [s, i]));
    const vec = new Float64Array(combos.length * N);
    const cnt = new Int8Array(combos.length * M);
    combos.forEach((combo, r) => {
      for (const it of combo) {
        const v = this.vec.get(it.id);
        for (let i = 0; i < N; i++) vec[r * N + i] += v[i];
        const j = idx[it.set];
        if (j !== undefined) cnt[r * M + j]++;
      }
    });
    return { combos, vec, cnt };
  }

  run(top = 5, k = 14) {
    const t0 = Date.now();
    const missing = SLOTS.filter((s) => !this.pool[s].length);
    if (missing.length) return { builds: [], error: `Sem itens válidos para: ${missing.join(", ")}` };

    const cands = Object.fromEntries(SLOTS.map((s) => [s, this.candidates(s, k)]));
    const present = new Set<any>(SLOTS.flatMap((s) => cands[s].map((it) => it.set)));
    const setKeys = [...new Set<any>([...this.reqs.map(([s]) => s), ...[...present].filter((s) => this.table[s])])].sort();
    const M = setKeys.length;
    const need = setKeys.map(setNeed);
    const tab = setKeys.map((s) => this.table[s] || new Array(N).fill(0));
    const reqIdx = this.forceSets ? this.reqs.map(([s]) => setKeys.indexOf(s)) : [];
    const reqP = this.forceSets ? this.reqs.map(([, p]) => p) : [];

    const A = this.half(SLOTS.slice(0, 3), cands, setKeys);
    const B = this.half(SLOTS.slice(3), cands, setKeys);
    const nA = A.combos.length,
      nB = B.combos.length;
    const keep = Math.max(top * 20, 100);
    let best = []; // [score, a, b]
    let threshold = -Infinity;
    const V = new Float64Array(N);
    const C = new Int8Array(M);
    const mult = this.sc.mult;
    const hasMult = mult.some((m) => m !== 1);
    const fixed = this.sc.fixed.map((x, i) => x / mult[i]);

    for (let a = 0; a < nA; a++) {
      const ao = a * N,
        ac = a * M;
      for (let b = 0; b < nB; b++) {
        const bo = b * N,
          bc = b * M;
        for (let j = 0; j < M; j++) C[j] = A.cnt[ac + j] + B.cnt[bc + j];
        let okSets = true;
        for (let r = 0; r < reqIdx.length; r++)
          if (C[reqIdx[r]] < reqP[r]) {
            okSets = false;
            break;
          }
        if (!okSets) continue;
        for (let i = 0; i < N; i++) V[i] = fixed[i] + A.vec[ao + i] + B.vec[bo + i];
        for (let j = 0; j < M; j++) {
          const times = (C[j] / need[j]) | 0;
          if (times) {
            const t = tab[j];
            for (let i = 0; i < N; i++) V[i] += t[i] * times;
          }
        }
        if (hasMult) for (let i = 0; i < 3; i++) V[i] *= mult[i];
        if (!this.sc.ok(V)) continue;
        const s = this.sc.score(V);
        if (s <= threshold) continue;
        best.push([s, a, b]);
        if (best.length > keep * 3) {
          best.sort((x, y) => y[0] - x[0]);
          best.length = keep;
          threshold = best[keep - 1][0];
        }
      }
    }
    best.sort((x, y) => y[0] - x[0]);
    best = best.slice(0, keep);
    const builds = best.map(([, a, b]) => [...A.combos[a], ...B.combos[b]]);
    const combos = nA * nB;
    if (!builds.length) {
      return {
        builds: [],
        error: "Nenhuma combinação atende aos sets e aos filtros de status pedidos. Tente afrouxar os mínimos.",
        combos,
        seconds: (Date.now() - t0) / 1000,
      };
    }
    // Refinamento: troca peça a peça com o inventário completo.
    const refined = builds.slice(0, Math.max(top * 3, 15)).map((b) => this.refine(b));
    const uniq = new Map<any, any>();
    for (const b of [...refined, ...builds]) {
      const key = b
        .map((it) => it.id)
        .sort()
        .join("|");
      if (uniq.has(key)) continue;
      const r = this.evalBuild(b);
      if (r.ok) uniq.set(key, { ...r, build: b });
    }
    // Builds com status idênticos (itens gêmeos) aparecem uma vez só.
    const seenStats = new Set<any>();
    const ranked = [...uniq.values()]
      .sort((x, y) => y.score - x.score)
      .filter((r) => {
        const sig = r.V.map((x) => Math.round(x)).join(",");
        if (seenStats.has(sig)) return false;
        seenStats.add(sig);
        return true;
      })
      .slice(0, top);
    return { builds: ranked.map((r) => this.describe(r.build, r.V, r.score)), combos, seconds: (Date.now() - t0) / 1000 };
  }

  refine(build) {
    build = [...build];
    let cur = this.evalBuild(build);
    if (!cur.ok) return build;
    for (let round = 0; round < 4; round++) {
      let improved = false;
      SLOTS.forEach((slot, si) => {
        let bestIt = build[si],
          bestS = cur.score;
        for (const it of this.pool[slot]) {
          if (it.id === build[si].id) continue;
          const trial = [...build];
          trial[si] = it;
          const r = this.evalBuild(trial);
          if (r.ok && r.score > bestS + 1e-9) {
            bestIt = it;
            bestS = r.score;
          }
        }
        if (bestIt !== build[si]) {
          build[si] = bestIt;
          cur = this.evalBuild(build);
          improved = true;
        }
      });
      if (!improved) break;
    }
    return build;
  }

  describe(build, V, score) {
    const round1 = (x) => Math.round(x * 10) / 10;
    const stats = Object.fromEntries(STATS.map((s, i) => [s, round1(V[i])]));
    const counts: Record<string, any> = {};
    for (const it of build) counts[it.set] = (counts[it.set] || 0) + 1;
    const sets = Object.entries(counts)
      .filter(([s, c]) => c >= setNeed(s))
      .map(([s, c]) => ({ set: s, count: Math.floor(c / setNeed(s)) }));
    const pctOfRef = this.sc.ref
      ? Object.fromEntries(STATS.map((s, i) => [s, this.sc.ref[i] ? round1((100 * V[i]) / this.sc.ref[i]) : null]))
      : null;
    return {
      score: round1(score),
      stats,
      derived: Object.fromEntries(Object.entries(derived(stats)).map(([k, v]) => [k, Math.round(v)])),
      pctOfRef,
      sets,
      items: build,
    };
  }
}

/** Otimiza os heróis na ordem dada; itens usados por um herói saem do inventário dos próximos. */
export function optimizeMany(targets, items, options: any = {}) {
  // Com options.reforge, as peças lv85 +15 entram como se já estivessem reforjadas (lv90). A peça leva
  // `reforged` (antes/depois), e a build mostra quais vale reforjar para chegar nos status dela.
  if (options.reforge) items = items.map((it) => reforgeItem(it) || it);
  const minEnhance = Number(options.minEnhance ?? 15);
  const top = Number(options.top ?? 5);
  // options.rankBy = "S1" | "S2" | "S3": ordena as builds pelo dano esperado dessa skill. O otimizador
  // ordena pelos atributos; para ter de onde escolher, ele gera 4x mais candidatas e o dano decide.
  const rankBy = /^S[123]$/.test(String(options.rankBy || "")) ? String(options.rankBy) : null;
  const target = options.damageTarget || {};
  const withDamage = (code, b) => b && { ...b, damage: buildDamage(code, b.stats, b.sets, target) };
  const used = new Set<any>();
  const results = [];
  for (const t of targets) {
    const avail = items.filter((it) => !used.has(it.id) && it.enhance >= minEnhance);
    const head = {
      code: t.code,
      name: t.name,
      target: { sets: t.sets, mains: t.mains, ref: t.ref, source: t.source, artifact: t.artifact },
    };
    if (!t.base) {
      results.push({
        ...head,
        builds: [],
        error:
          "Herói ainda sem status base: o Fribbels e o E7GW não têm os dados dele. O bot tenta de novo sozinho todo dia (ou use o ⟳ Sync da aba GvG).",
        warnings: [],
      });
      continue;
    }
    const warnings = [];
    const want = rankBy ? top * 4 : top;
    let res = new HeroOptimizer(t, avail, options).run(want);
    if (!res.builds.length && t.sets?.length && options.forceSets !== false) {
      res = new HeroOptimizer(t, avail, { ...options, forceSets: false }).run(want);
      warnings.push("Seu inventário não fecha os sets da referência; mostrando builds com sets livres.");
    }
    if (!res.builds.length && Object.values(t.mains || {}).some((m) => m?.length)) {
      res = new HeroOptimizer({ ...t, mains: {} }, avail, { ...options, forceSets: false }).run(want);
      warnings.push("Também liberei os status principais de colar, anel e botas.");
    }
    res = { ...res, builds: res.builds.map((b) => withDamage(t.code, b)) };
    if (rankBy) {
      const dmg = (b) => b.damage?.[rankBy]?.expected ?? -1;
      if (res.builds.some((b) => dmg(b) >= 0)) res.builds = [...res.builds].sort((a, b) => dmg(b) - dmg(a));
      else warnings.push(`Sem dados de dano para a ${rankBy} deste herói; mantive a ordem pelos atributos.`);
      res.builds = res.builds.slice(0, top);
    }
    if (res.builds.length) for (const it of res.builds[0].items) used.add(it.id);
    const eq = options.equipped?.[t.code];
    // Peças da melhor build que precisam ser reforjadas (só aparece com options.reforge).
    const reforge = (res.builds[0]?.items || [])
      .filter((it) => it.reforged)
      .map((it) => ({ id: it.id, slot: it.slot, score: it.reforged.score }));
    results.push({ ...head, ...res, warnings, reforge, equipped: eq?.length ? withDamage(t.code, describeEquipped(t, eq)) : null });
  }
  return results;
}

/**
 * Build que está no herói agora (do gear.txt), descrita no mesmo formato das builds sugeridas
 * e pontuada contra o mesmo alvo, para comparar lado a lado. Não passa por filtros de set/main/+15.
 */
export function describeEquipped(target, items) {
  const opt = new HeroOptimizer({ ...target, mains: {}, min: {}, max: {} }, items, { forceSets: false });
  const build = SLOTS.map((s) => items.find((it) => it.slot === s)).filter(Boolean);
  const r = opt.evalBuild(build);
  return { ...opt.describe(build, r.V, r.score), missing: SLOTS.filter((s) => !build.some((it) => it.slot === s)) };
}

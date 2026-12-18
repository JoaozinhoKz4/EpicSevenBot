// Ranking dos ataques de uma defesa de Arena.
// Junta o que foi copiado do Guia de Estratégia do jogo (% de vitória e nº de lutas), as suas lutas
// e a leitura dos kits. A nota usa o limite inferior de Wilson: 90% em 2.000 lutas vale mais que
// 100% em 3 lutas. Cada luta sua conta como OWN_WEIGHT lutas do guia (é a sua conta, com o seu gear).
import { analyzeMatchup } from "../gvg/matchup.js";

export const OWN_WEIGHT = 3;
const GUIDE_DEFAULT_N = 20; // guia sem nº de lutas anotado

export const keyOf = (codes) => [...codes].sort().join("+");

/** Limite inferior de Wilson (z = 1,28 ≈ 80% de confiança). */
export function wilson(w, n, z = 1.28) {
  if (!n) return 0;
  const p = w / n;
  const z2 = z * z;
  return (p + z2 / (2 * n) - z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / (1 + z2 / n);
}

/** Saldo da leitura de kit (counters - ameaças), limitado a ±5. */
export function kitBalance(attack, defense, kits) {
  const m = analyzeMatchup(attack, defense, kits || {});
  if (m.empty) return null;
  return { counters: m.counters.length, threats: m.threats.length, delta: Math.max(-5, Math.min(5, m.counters.length - m.threats.length)) };
}

/**
 * @param def     { id, heroes: [códigos] }
 * @param records registros da defesa ({ kind: "guia"|"luta", attack, key, rate, battles, result, at })
 * @param hero    (code) => { code, name }
 * @returns lista ordenada de ataques
 */
export function rankAttacks(def, records, kits, hero) {
  const defense = def.heroes.map(hero);
  const byKey = new Map();
  for (const r of records) {
    if (r.defId !== def.id) continue;
    const k = r.key || keyOf(r.attack);
    const a = byKey.get(k) || { key: k, codes: r.attack, guide: null, wins: 0, losses: 0, records: [] };
    a.records.push(r);
    if (r.kind === "guia") {
      if (!a.guide || r.at > a.guide.at) a.guide = { rate: r.rate, battles: r.battles, at: r.at };
    } else if (r.result === "win") a.wins++;
    else if (r.result === "loss") a.losses++;
    byKey.set(k, a);
  }
  const out: any[] = [];
  for (const a of byKey.values()) {
    const team = a.codes.map(hero);
    const gN = a.guide ? a.guide.battles || GUIDE_DEFAULT_N : 0;
    const w = (a.guide ? a.guide.rate * gN : 0) + a.wins * OWN_WEIGHT;
    const n = gN + (a.wins + a.losses) * OWN_WEIGHT;
    const kit = kitBalance(team, defense, kits);
    const base = wilson(w, n);
    // O kit só desempata (até ±5 pontos); sem nenhum registro de luta ele vira a nota inteira.
    const score = n ? base * 100 + (kit?.delta || 0) : 30 + (kit?.delta || 0) * 4;
    out.push({ ...a, team, w, n, base, kit, score, records: a.records.sort((x, y) => (y.at > x.at ? 1 : -1)) });
  }
  return out.sort((x, y) => y.score - x.score || y.n - x.n);
}

/**
 * Melhor 4º herói para completar um trio de ataque contra a defesa inteira, só pela leitura dos kits.
 * `pool` = códigos candidatos (os da sua conta, ou todos que têm kit).
 */
export function bestFourth(trio, defenseCodes, pool, kits, hero, top = 4) {
  const defense = defenseCodes.map(hero);
  const base = trio.map(hero);
  const out: any[] = [];
  for (const c of pool) {
    if (trio.includes(c) || !kits?.[c]) continue;
    const kb = kitBalance([...base, hero(c)], defense, kits);
    if (!kb) continue;
    out.push({ code: c, ...kb });
  }
  return out.sort((a, b) => b.delta - a.delta || b.counters - a.counters || a.threats - b.threats).slice(0, top);
}

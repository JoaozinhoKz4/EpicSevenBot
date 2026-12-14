// Cálculo de status finais (mesma conta do Fribbels).
import { STATS, STAT_IDX, itemStats, setNeed } from "./gear.js";

export const N = STATS.length;

export const baseVector = (base) => STATS.map((s) => Number(base?.[s] ?? 0));

/** Quanto o item soma em cada status final, já convertendo % em valor sobre a base. */
export function itemVector(item, base) {
  const v = new Array(N).fill(0);
  for (const [k, val] of Object.entries(itemStats(item))) {
    if (k === "atk_pct") v[0] += (val / 100) * base.atk;
    else if (k === "hp_pct") v[1] += (val / 100) * base.hp;
    else if (k === "def_pct") v[2] += (val / 100) * base.def;
    else v[STAT_IDX[k]] += val;
  }
  return v;
}

/** Bônus de cada ativação de set. */
export function setBonusTable(base) {
  const vec = (kv) => {
    const v = new Array(N).fill(0);
    for (const [k, val] of Object.entries(kv)) v[STAT_IDX[k]] = val;
    return v;
  };
  return {
    health: vec({ hp: 0.2 * base.hp }),
    defense: vec({ def: 0.2 * base.def }),
    attack: vec({ atk: 0.45 * base.atk }),
    speed: vec({ spd: 0.25 * base.spd }),
    critical: vec({ chc: 12 }),
    hit: vec({ eff: 20 }),
    destruction: vec({ chd: 60 }),
    resist: vec({ efr: 20 }),
    revenge: vec({ spd: 0.12 * base.spd }),
    torrent: vec({ hp: -0.1 * base.hp }),
    warfare: vec({ hp: 0.2 * base.hp }),
    reversal: vec({ spd: 0.15 * base.spd }),
    weakening: vec({ spd: 0.15 * base.spd }),
  };
}

/** Bônus fora do gear (artefato, imprint, EE). Chaves planas + atk_pct/hp_pct/def_pct sobre a base. */
export function bonusVector(bonus, base) {
  const v = new Array(N).fill(0);
  for (const [k, raw] of Object.entries(bonus || {})) {
    const val = Number(raw);
    if (raw == null || raw === "" || !Number.isFinite(val)) continue;
    if (k === "atk_pct") v[0] += (val / 100) * base.atk;
    else if (k === "hp_pct") v[1] += (val / 100) * base.hp;
    else if (k === "def_pct") v[2] += (val / 100) * base.def;
    else if (k in STAT_IDX) v[STAT_IDX[k]] += val;
  }
  return v;
}

/** Multiplicadores finais (ex.: artefato Lethe): final_atk/final_def/final_hp em %, sobre o total. */
export function finalMultipliers(bonus) {
  const m = (k) => 1 + (Number(bonus?.[k]) || 0) / 100;
  const out = new Array(N).fill(1);
  out[0] = m("final_atk");
  out[1] = m("final_hp");
  out[2] = m("final_def");
  return out;
}

export function compute(base, items, bonus: any = {}) {
  const total = baseVector(base).map((x, i) => x + bonusVector(bonus, base)[i]);
  const counts: Record<string, any> = {};
  for (const it of items) {
    itemVector(it, base).forEach((x, i) => (total[i] += x));
    counts[it.set] = (counts[it.set] || 0) + 1;
  }
  const table = setBonusTable(base);
  for (const [s, c] of Object.entries(counts)) {
    if (!table[s]) continue;
    const times = Math.floor(c / setNeed(s));
    table[s].forEach((x, i) => (total[i] += x * times));
  }
  const mult = finalMultipliers(bonus);
  return Object.fromEntries(STATS.map((s, i) => [s, total[i] * mult[i]]));
}

/** Métricas derivadas no estilo do Fribbels. */
export function derived(st) {
  const cr = Math.min(st.chc, 100) / 100;
  const cd = Math.min(st.chd, 350) / 100;
  const ehp = st.hp * (st.def / 300 + 1);
  const dmg = cr * st.atk * cd + (1 - cr) * st.atk;
  return { ehp, dmg, mcdmg: st.atk * cd, dmgps: (dmg * st.spd) / 1000, ehpps: (ehp * st.spd) / 1000 };
}

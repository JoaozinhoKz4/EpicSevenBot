// Reforja de peças lv85 -> lv90, portada da lógica do Fribbels Optimizer (app/js/lib/reforge.js).
//
// Ao reforjar, o principal vai para um valor fixo e cada sub ganha um valor que depende de quantas vezes
// ele foi sorteado (rolls, contando o sorteio inicial). O gear.txt não traz os rolls de cada sub, então
// eles são estimados a partir do valor, como o Fribbels faz:
//   1. cada sub começa com o mínimo de rolls possível para o valor que tem (valor / maior roll possível);
//   2. os rolls que faltam para o total da raridade (Épico +15 = 9) vão, um a um, para o sub que estiver
//      mais "acima" do esperado para os rolls que já tem, respeitando o máximo possível de cada sub.
// O resultado é uma estimativa: para um sub com valor ambíguo, o jogo pode ter usado outra divisão.

/** Principal de uma peça lv90 +15, por tipo de status. */
const MAIN_LV90: Record<string, number> = {
  atk: 525,
  hp: 2835,
  def: 310,
  chd: 70,
  chc: 60,
  hp_pct: 65,
  def_pct: 65,
  atk_pct: 65,
  eff: 65,
  efr: 65,
  spd: 45,
};

/** Quanto o sub ganha na reforja, pelo número de rolls (índice = rolls, de 1 a 6). */
const PCT_GAIN = [0, 1, 3, 4, 5, 7, 8]; // atk%, hp%, def%, eficácia, resistência
const CHD_GAIN = [0, 1, 2, 3, 4, 6, 7];
const SPD_GAIN = [0, 0, 1, 2, 3, 4, 4];
const PCT_STATS = new Set(["atk_pct", "hp_pct", "def_pct", "eff", "efr"]);

/** Rolls totais (sorteio inicial + aprimoramentos) de uma peça +15, por raridade. */
const MAX_ROLLS_15: Record<string, number> = { Epic: 9, Heroic: 8, Rare: 7, Good: 6, Normal: 5 };
/** Peças abaixo de +15 têm um roll a menos a cada 3 níveis de aprimoramento que faltam. */
const maxRolls = (rank: string, enhance: number) => (MAX_ROLLS_15[rank] ?? 9) - Math.max(0, 5 - Math.floor(enhance / 3));

/**
 * Faixa de rolls possível para o valor de um sub numa peça lv85 (o Fribbels usa os mesmos divisores):
 * min = valor / maior roll, max = valor / menor roll. `multi` é o valor médio de um roll, usado para
 * decidir qual sub recebe os rolls que sobram.
 */
function rollRange(stat: string, value: number) {
  if (PCT_STATS.has(stat)) return { min: Math.ceil(value / 8), max: Math.floor(value / 4), multi: 6 };
  if (stat === "chc") return { min: Math.ceil(value / 5), max: Math.floor(value / 3), multi: 4 };
  if (stat === "chd") return { min: Math.ceil(value / 7), max: Math.floor(value / 4), multi: 5.5 };
  if (stat === "spd") return { min: Math.ceil(value / 4), max: Math.round(value / 2), multi: 3 };
  // Flats: os rolls são bem definidos pelo valor (ataque ~39, defesa ~31, vida ~174 por roll).
  const per = stat === "atk" ? 39 : stat === "def" ? 31 : 174;
  const n = Math.max(1, Math.round(value / per));
  return { min: n, max: n, multi: per };
}

/** Peça da Gaveleet (arma lv85 do evento): o jogo não deixa reforjar. */
export const isGaveleets = (item: any) => item.level === 85 && /gavelee?t/i.test(String(item.name || ""));

/** Dá para reforjar agora? (lv85 +15, fora a Gaveleet) */
export const isReforgeable = (item: any) => item.level === 85 && item.enhance === 15 && !isGaveleets(item);

/**
 * Rolls estimados de cada sub. Usa os rolls do próprio gear.txt quando ele traz (`item.rolls`).
 * Segue a ordem dos subs da peça: nas raridades menores, os últimos subs entraram depois e rolaram menos.
 */
export function estimateRolls(item: any): Record<string, number> {
  const keys = Object.keys(item.subs || {});
  if (item.rolls && keys.every((k) => Number(item.rolls[k]) > 0)) return { ...item.rolls };
  const info = keys.map((k) => ({ k, value: Number(item.subs[k]), ...rollRange(k, Number(item.subs[k])), rolls: 0 }));
  for (const s of info) s.rolls = Math.max(1, s.min);

  // Subs que entraram no aprimoramento (raridade abaixo de Épico) rolaram no máximo 1 ou 2 vezes.
  // Subs iniciais por raridade: Épico já nasce com 4; Heroico com 3 (o 4º entra no +12); e assim por diante.
  const initial = ({ Epic: 4, Heroic: 3, Rare: 2, Good: 1, Normal: 0 } as Record<string, number>)[item.rank] ?? 4;
  const late = 4 - initial;
  const lateCap = item.enhance >= 15 ? 2 : item.enhance >= 12 ? 1 : 0;
  for (let i = info.length - late; i < info.length; i++) if (i >= 0 && lateCap) info[i].max = Math.min(info[i].max, lateCap);

  let missing = maxRolls(item.rank, item.enhance) - info.reduce((n, s) => n + s.rolls, 0);
  while (missing-- > 0) {
    // O sub mais acima do esperado (valor - rolls * média) ganha o próximo roll.
    let best: (typeof info)[number] | null = null;
    let bestDiff = -Infinity;
    for (const s of info) {
      if (s.rolls + 1 > s.max) continue;
      const diff = (s.value - s.rolls * s.multi) / s.multi;
      if (diff > bestDiff) [best, bestDiff] = [s, diff];
    }
    if (!best) break;
    best.rolls++;
  }
  return Object.fromEntries(info.map((s) => [s.k, Math.min(6, s.rolls)]));
}

/** Quanto um sub ganha na reforja, dado o número de rolls. */
export function subGain(stat: string, rolls: number) {
  const r = Math.max(1, Math.min(6, rolls));
  if (PCT_STATS.has(stat)) return PCT_GAIN[r];
  if (stat === "chc") return r;
  if (stat === "chd") return CHD_GAIN[r];
  if (stat === "spd") return SPD_GAIN[r];
  if (stat === "atk") return 11 * r;
  if (stat === "def") return 9 * r;
  if (stat === "hp") return 56 * r;
  return 0;
}

/**
 * Peso de cada status para somar ganhos diferentes numa nota só (o mesmo do Fribbels):
 * 1 ponto de ataque% vale 1, 1 de velocidade vale 2, e assim por diante.
 */
export const STAT_WEIGHT: Record<string, number> = {
  atk_pct: 1,
  def_pct: 1,
  hp_pct: 1,
  eff: 1,
  efr: 1,
  atk: 3.46 / 39,
  hp: 3.09 / 174,
  def: 4.99 / 31,
  chd: 8 / 7,
  chc: 8 / 5,
  spd: 2,
};

/**
 * Versão reforjada da peça (lv90), ou null se ela não puder ser reforjada agora. A peça nova guarda
 * `reforged: { from, rolls, gain, score }` para a tela mostrar o antes/depois.
 */
export function reforgeItem(item: any) {
  if (!isReforgeable(item)) return null;
  const rolls = estimateRolls(item);
  const subs: Record<string, number> = {};
  const gain: Record<string, number> = {};
  for (const [k, v] of Object.entries(item.subs as Record<string, number>)) {
    gain[k] = subGain(k, rolls[k]);
    subs[k] = v + gain[k];
  }
  const mainValue = MAIN_LV90[item.main.type] ?? item.main.value;
  const mainGain = mainValue - item.main.value;
  if (mainGain) gain[`main:${item.main.type}`] = mainGain;
  const score = Object.entries(gain).reduce((n, [k, g]) => n + g * (STAT_WEIGHT[k.replace(/^main:/, "")] || 0), 0);
  return {
    ...item,
    level: 90,
    main: { ...item.main, value: mainValue },
    subs,
    reforged: { from: { main: item.main, subs: item.subs }, rolls, gain, score: Math.round(score * 10) / 10 },
  };
}

/**
 * Peças que dá para reforjar agora, da que mais ganha para a que menos ganha (pela nota de STAT_WEIGHT).
 * `useful` (opcional) restringe a nota aos status que importam (ex.: os da build de um herói).
 */
export function reforgeCandidates(items: any[], useful?: Set<string>) {
  return items
    .map(reforgeItem)
    .filter(Boolean)
    .map((r: any) => {
      const score = useful
        ? Object.entries(r.reforged.gain as Record<string, number>).reduce((n, [k, g]) => {
            const stat = k.replace(/^main:/, "");
            return n + (useful.has(stat.replace(/_pct$/, "")) ? g * (STAT_WEIGHT[stat] || 0) : 0);
          }, 0)
        : r.reforged.score;
      return { item: r, score: Math.round(score * 10) / 10 };
    })
    .sort((a, b) => b.score - a.score);
}

// Prioridade de build dos heróis da conta: junta o uso no RTA e o uso em PVE.
//
// Notas de 0 a 100 (100 = no topo do uso):
//  - RTA: taxa de pick por partida + metade da taxa de pré-ban (herói muito banido é forte e
//    precisa estar pronto quando passa), com um ajuste leve pelo win rate.
//  - PVE, por modo: média de uso em todos os estágios + 1/4 do maior uso num estágio (pega
//    tanto o herói que vai em tudo quanto o especialista de um chefe).
//    Expedição pesa mais (conteúdo sazonal que volta sempre), depois Caçadas (farm de
//    equipamento) e por último Abismo (passou, não precisa mais).
//  - Provação das Constelações: sem estatística pública; usa a lista de times de guias da
//    comunidade em pve/constellation.js (peça-chave 100, titular 60–80, alternativa 35).
//  - GvG: uso em defesa e em ataque no relatório da aba GvG (gvg/score.js).
//  - Nota geral: "ou" probabilístico, 1 - (1 - RTA)(1 - PVE)(1 - GvG): forte em um modo já basta.
//    Com um foco escolhido (PVE, RTA ou GvG), a faixa sai só da nota daquele modo.
import { MODES } from "./pve/scrape.js";
import { CONSTELLATION, constellationScores } from "./pve/constellation.js";
import { gvgReasons, gvgScores } from "./gvg/score.js";

export const TIERS = [
  { key: "build", label: "Buildar", min: 55 },
  { key: "later", label: "Menos prioritário", min: 25 },
  { key: "skip", label: "Não precisa buildar", min: -1 },
];
export const FOCUS = [
  { key: "all", label: "Geral" },
  { key: "pve", label: "PVE" },
  { key: "rta", label: "RTA" },
  { key: "gvg", label: "GvG" },
];
export const tierOf = (score) => TIERS.find((t) => score >= t.min).key;
const MODE_W = { expedition: 1, constellation: 1, hunt: 0.8, abyss: 0.6 };
const RTA_FULL = 30; // pick + pré-ban/2 (em %) que já vale nota máxima
const PVE_FULL = 40; // média + máx/4 (em %) que já vale nota máxima
const CURVE = 0.6; // < 1 realça diferenças entre heróis pouco usados

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const curve = (x, full) => Math.pow(clamp(x / full, 0, 1), CURVE);
const r1 = (x) => Math.round(x * 10) / 10;
const or = (xs) => 1 - xs.reduce((p, x) => p * (1 - x), 1);

/** Traduz rótulos de estágio ("Floor 3", "Wyvern · Hell", "Pain Pursuer Moroi · Stage 3"). */
export function stageLabelPt(s) {
  return String(s || "")
    .replace(/\bFloor\b/g, "Andar")
    .replace(/\bStage\b/g, "Estágio")
    .replace(/\bHell\b/g, "Infernal")
    .replace(/\bHard\b/g, "Difícil")
    .replace(/\bNormal\b/g, "Normal");
}

export function rtaScores(rta) {
  const out = new Map<any, any>();
  if (!rta?.heroes?.length) return out;
  const games = rta.gamesCount || 1;
  for (const h of rta.heroes) {
    const n = (h.wins || 0) + (h.losses || 0);
    const pick = (100 * n) / games;
    const preban = (100 * (h.prebans || 0)) / games;
    const wr = (h.wins + 30) / (n + 60); // suavizado para a média
    const raw = pick + preban / 2;
    const score = 100 * clamp(curve(raw, RTA_FULL) * clamp(1 + (wr - 0.5) * 3, 0.85, 1.15), 0, 1);
    out.set(h.code, { score: Math.round(score), pick: r1(pick), preban: r1(preban), wr: r1(100 * (n ? h.wins / n : 0)), games: n });
  }
  return out;
}

export function pveScores(pve) {
  const out = new Map<any, any>();
  for (const [mode, d] of Object.entries(pve?.modes || {})) {
    if (!MODES[mode]) continue;
    for (const [code, [avg, max, n, best]] of Object.entries(d.heroes || {})) {
      const score = 100 * curve(avg + max / 4, PVE_FULL);
      const e = out.get(code) || {};
      e[mode] = { score: Math.round(score), avg, max, n, stages: d.stages, best: stageLabelPt(best) };
      out.set(code, e);
    }
  }
  return out;
}

function reasons(rta, modes) {
  const why = [];
  if (rta && (rta.pick >= 1 || rta.preban >= 5)) {
    let t = `RTA: escolhido em ${rta.pick}% das partidas`;
    if (rta.preban >= 5) t += `, pré-ban em ${rta.preban}%`;
    why.push({ kind: "rta", text: `${t} (vitória ${rta.wr}%)` });
  }
  for (const [mode, m] of Object.entries(modes || {}).sort((a, b) => b[1].score - a[1].score)) {
    if (mode === "constellation") {
      const parts = m.bosses.map((b) => `${b.role} contra ${b.name} (time de ${b.team})`);
      why.push({ kind: "pve", text: `${CONSTELLATION.label}: ${parts.join("; ")}` });
      continue;
    }
    if (m.max < 3) continue;
    const label = MODES[mode].label;
    const spread = m.n >= m.stages * 0.5 ? `em ${m.n} de ${m.stages} estágios, média ${r1(m.avg)}%` : `${m.n} de ${m.stages} estágios`;
    why.push({ kind: "pve", text: `${label}: até ${r1(m.max)}% das vitórias (${m.best}); ${spread}` });
  }
  return why;
}

/**
 * Classifica os heróis da conta.
 * @param owned códigos dos heróis da conta (do gear.txt)
 * @param geared {código: nº de itens equipados}
 * @param catalog {código: {name, rarity, role, attribute}}
 */
export function buildPriority({ owned = [], geared = {}, catalog = {}, rta = null, pve = null, gvg = null }: any) {
  const R = rtaScores(rta);
  const G = gvgScores(gvg);
  const P = pveScores(pve);
  const C = constellationScores(catalog).scores;
  for (const [code, c] of C) P.set(code, { ...(P.get(code) || {}), constellation: c });
  const rtaNames = new Map<any, any>((rta?.allHeroes || []).map((h) => [h.code, h.name]));
  const pveNames = pve?.names || {};
  const list = [...new Set<any>(owned)].map((code) => {
    const info = catalog[code] || {};
    const r = R.get(code) || null;
    const modes = P.get(code) || {};
    const pveScore = 100 * or(Object.entries(modes).map(([k, m]) => (MODE_W[k] ?? 0.5) * (m.score / 100)));
    const rtaScore = r?.score || 0;
    const g = G.get(code) || null;
    const gvgScore = g?.score || 0;
    const score = Math.round(100 * or([rtaScore / 100, pveScore / 100, gvgScore / 100]));
    const tier = tierOf(score);
    return {
      code,
      name: info.name || rtaNames.get(code) || pveNames[code] || code,
      rarity: info.rarity ?? null,
      role: info.role ?? null,
      attribute: info.attribute ?? null,
      score,
      tier,
      rta: r,
      rtaScore: Math.round(rtaScore),
      pveScore: Math.round(pveScore),
      gvgScore: Math.round(gvgScore),
      gvg: g,
      // Nota e faixa por foco (Geral / PVE / RTA / GvG).
      scores: { all: score, pve: Math.round(pveScore), rta: Math.round(rtaScore), gvg: Math.round(gvgScore) },
      tiers: { all: tier, pve: tierOf(Math.round(pveScore)), rta: tierOf(Math.round(rtaScore)), gvg: tierOf(Math.round(gvgScore)) },
      modes,
      geared: geared[code] || 0,
      why: [...reasons(r, modes), ...gvgReasons(g)],
    };
  });
  list.sort((a, b) => b.score - a.score || (b.rarity || 0) - (a.rarity || 0) || a.name.localeCompare(b.name));
  return list;
}

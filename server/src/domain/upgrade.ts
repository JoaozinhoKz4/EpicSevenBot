// Sugestão de upgrade de gear (Fase 3, item 7 do roadmap): quais peças do inventário mais ajudam os heróis
// prioritários (aprimorar ou reforjar) e quais não servem para nenhum deles (candidatas a vender).
//
// Como funciona:
// 1. roda o otimizador para os heróis prioritários (os de maior nota na aba Prioridades), aceitando peças de
//    qualquer nível de aprimoramento e com a reforja ligada;
// 2. cada peça que aparece nas melhores builds ganha pontos (mais pontos para heróis mais prioritários e para
//    a 1ª build); se ela não está +15 é "aprimorar", se está lv85 +15 e a build usa a versão reforjada é "reforjar";
// 3. peça livre, sem cadeado, que não entrou em nenhuma build e com nota baixa de subs vira "vender".
// É uma sugestão: o otimizador só olha os heróis e alvos escolhidos, e a nota não sabe de usos fora deles.
import { defaultTarget } from "./data.js";
import { optimizeMany } from "./optimizer.js";
import { STAT_WEIGHT } from "./reforge.js";

/** Nota dos subs da peça (mesmos pesos do Fribbels: 1 ponto de ataque% = 1, 1 de velocidade = 2...). */
export function gearScore(item: any) {
  const s = Object.entries(item.subs || {}).reduce((n, [k, v]) => n + Number(v) * (STAT_WEIGHT[k] || 0), 0);
  return Math.round(s * 10) / 10;
}

/** Nota mínima para uma peça +15 não ser sugerida para venda (por volta de 4 rolls bons em status úteis). */
const SELL_BELOW = 30;

export interface UpgradeOptions {
  /** Heróis prioritários, do mais para o menos importante. */
  heroes: string[];
  /** Builds consideradas por herói. */
  top?: number;
}

export function suggestUpgrades(items: any[], { heroes, top = 3 }: UpgradeOptions) {
  const targets = heroes.map((code) => defaultTarget(code)).filter((t) => t?.base);
  // Cada herói otimiza com o inventário inteiro (sem tirar as peças dos anteriores): a pergunta é
  // "quais peças servem para quem importa", não montar todos ao mesmo tempo.
  const uses = new Map<string, { score: number; heroes: Set<string>; reforge: boolean }>();
  targets.forEach((t, rank) => {
    const [r] = optimizeMany([t], items, { minEnhance: 0, top, reforge: true, forceSets: true });
    (r?.builds || []).forEach((b: any, bi: number) => {
      for (const it of b.items) {
        const u = uses.get(it.id) || { score: 0, heroes: new Set<string>(), reforge: false };
        // Herói mais prioritário e build melhor valem mais.
        u.score += (targets.length - rank) * (top - bi);
        u.heroes.add(t.name);
        if (it.reforged) u.reforge = true;
        uses.set(it.id, u);
      }
    });
  });

  const byId = new Map(items.map((it) => [it.id, it]));
  const piece = (it: any) => ({
    id: it.id,
    slot: it.slot,
    set: it.set,
    level: it.level,
    enhance: it.enhance,
    rank: it.rank,
    main: it.main,
    subs: it.subs,
    equippedBy: it.equippedBy || null,
    gearScore: gearScore(it),
  });
  const used = [...uses.entries()]
    .map(([id, u]) => ({ it: byId.get(id), ...u }))
    .filter((u) => u.it)
    .sort((a, b) => b.score - a.score);

  const enhance = used.filter((u) => u.it.enhance < 15).map((u) => ({ ...piece(u.it), heroes: [...u.heroes], weight: u.score }));
  const reforge = used
    .filter((u) => u.reforge && u.it.level === 85)
    .map((u) => ({ ...piece(u.it), heroes: [...u.heroes], weight: u.score }));
  const sell = items
    .filter((it) => !uses.has(it.id) && !it.equippedBy && !it.equippedId && !it.locked && it.enhance >= 15 && gearScore(it) < SELL_BELOW)
    .map(piece)
    .sort((a, b) => a.gearScore - b.gearScore);

  return { heroes: targets.map((t) => ({ code: t.code, name: t.name })), enhance, reforge, sell, sellBelow: SELL_BELOW };
}

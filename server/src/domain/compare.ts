// Comparar builds (Fase 3, item 6 do roadmap): a build atual do herói contra a build de referência do Samuh
// e contra a build anterior do próprio histórico, peça a peça e nos status finais.
import { defaultTarget, loadSamuh } from "./data.js";
import { SLOTS, parseGear } from "./gear.js";
import { heroHistory, heroMenu } from "./history.js";
import { describeEquipped } from "./optimizer.js";

/** Peça resumida para a comparação. */
const view = (it: any) => it && { id: it.id ?? null, set: it.set, level: it.level, enhance: it.enhance, main: it.main, subs: it.subs };

/** Cópia de referência do Samuh (a mesma que o otimizador usa: a primeira completa). */
function samuhCopy(code: string) {
  const p = loadSamuh()[code];
  if (!p?.copias?.length) return null;
  return [...p.copias].sort((a, b) => (b.completa ? 1 : 0) - (a.completa ? 1 : 0) || (a.copia || 0) - (b.copia || 0))[0];
}

/** Peças da referência do Samuh, no formato interno (mesma leitura do teste de status). */
function samuhItems(copy: any) {
  const raws = (copy?.pecas || []).map((pc: any) => ({
    gear: pc.slot,
    set: pc.set,
    main: pc.main_stat,
    substats: pc.substats,
    level: pc.level,
    enhance: pc.enhance,
    rank: pc.grade,
  }));
  return raws.length ? parseGear(JSON.stringify(raws)).items : [];
}

/**
 * Diferença slot a slot entre duas builds: o que mudou de set e de principal, e a diferença de cada sub
 * (positiva = a build atual tem mais).
 */
export function diffPieces(mine: any[], other: any[]) {
  return SLOTS.map((slot) => {
    const a = mine.find((it) => it.slot === slot);
    const b = other.find((it) => it.slot === slot);
    const subs: Record<string, number> = {};
    for (const k of new Set([...Object.keys(a?.subs || {}), ...Object.keys(b?.subs || {})])) {
      const d = (Number(a?.subs?.[k]) || 0) - (Number(b?.subs?.[k]) || 0);
      if (Math.abs(d) >= 0.5) subs[k] = Math.round(d * 10) / 10;
    }
    return {
      slot,
      mine: view(a) || null,
      other: view(b) || null,
      sameSet: Boolean(a && b && a.set === b.set),
      sameMain: Boolean(a && b && a.main.type === b.main.type),
      sameItem: Boolean(a && b && a.id != null && a.id === b.id),
      subs,
    };
  });
}

/** Diferença dos status finais (atual - outra). */
const diffStats = (a: Record<string, number> = {}, b: Record<string, number> = {}) =>
  Object.fromEntries(
    Object.keys(a)
      .filter((k) => b[k] != null)
      .map((k) => [k, Math.round((a[k] - b[k]) * 10) / 10]),
  );

/**
 * Comparação completa de um herói. `equipped` são as peças que ele usa hoje (gear.txt).
 * Devolve a build atual e, quando houver, a referência do Samuh e a build anterior do histórico.
 */
export function compareHero(code: string, equipped: any[], user: string) {
  const target = defaultTarget(code);
  if (!target?.base) return null;
  const current = describeEquipped(target, equipped);

  const copy = samuhCopy(code);
  const refItems = samuhItems(copy);
  const reference = refItems.length
    ? {
        stats: copy.atributos_referencia || describeEquipped(target, refItems).stats,
        pieces: diffPieces(equipped, refItems),
        statDiff: diffStats(current.stats, copy.atributos_referencia || {}),
      }
    : null;

  // Build anterior no histórico: o período logo antes do atual (o histórico vem do mais novo para o mais antigo).
  let previous = null;
  const hid = heroMenu(user).find((h) => h.code === code)?.id;
  const periods = hid ? heroHistory(user, hid)?.periods || [] : [];
  const prev = periods.find((p) => !p.current && p.items?.length);
  if (prev) {
    const prevStats = describeEquipped(target, prev.items).stats;
    previous = {
      from: prev.from,
      to: prev.to,
      stats: prevStats,
      pieces: diffPieces(equipped, prev.items),
      statDiff: diffStats(current.stats, prevStats),
    };
  }

  return {
    code,
    name: target.name,
    current: { stats: current.stats, sets: current.sets, pieces: equipped.map(view) },
    reference,
    previous,
  };
}

// Regras da build compartilhada por link (sem banco), usadas pelo módulo api/share.
import { BadRequestException } from "@nestjs/common";

const STATS = ["atk", "hp", "def", "spd", "chc", "chd", "eff", "efr"];

const num = (v: unknown) => (Number.isFinite(Number(v)) ? Math.round(Number(v) * 10) / 10 : null);
const text = (v: unknown, max = 60) => String(v ?? "").slice(0, max);

/**
 * Só os campos da build que a página pública mostra, com tipos conferidos: o link nunca carrega dados da
 * conta (ids de peças, outros heróis, inventário) nem um JSON arbitrário enviado pelo navegador.
 */
export function sanitizeBuild(b: any) {
  if (!b || typeof b !== "object") throw new BadRequestException("Build inválida.");
  const items = (Array.isArray(b.items) ? b.items : []).slice(0, 6).map((it: any) => ({
    slot: text(it?.slot, 12),
    set: text(it?.set, 20),
    level: num(it?.level),
    enhance: num(it?.enhance),
    main: { type: text(it?.main?.type, 10), value: num(it?.main?.value) },
    subs: Object.fromEntries(
      Object.entries(it?.subs || {})
        .slice(0, 4)
        .map(([k, v]) => [text(k, 10), num(v)]),
    ),
    reforged: Boolean(it?.reforged),
  }));
  if (!items.length) throw new BadRequestException("A build não tem peças.");
  const damage = Object.fromEntries(
    Object.entries(b.damage || {})
      .filter(([k]) => /^S[123]$/.test(k))
      .map(([k, d]: [string, any]) => [
        k,
        {
          normal: num(d?.normal),
          crit: num(d?.crit),
          expected: num(d?.expected),
          targets: num(d?.targets),
        },
      ]),
  );
  return {
    hero: { code: text(b.hero?.code, 12), name: text(b.hero?.name, 60) },
    stats: Object.fromEntries(STATS.map((k) => [k, num(b.stats?.[k])])),
    sets: (Array.isArray(b.sets) ? b.sets : []).slice(0, 3).map((s: any) => ({ set: text(s?.set, 20), count: num(s?.count) })),
    damage,
    items,
    note: text(b.note, 200),
  };
}

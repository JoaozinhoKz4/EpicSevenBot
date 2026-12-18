import { PCT_STATS } from "../../constants";

export const FOUR = new Set([
  "attack",
  "speed",
  "destruction",
  "lifesteal",
  "counter",
  "rage",
  "revenge",
  "injury",
  "protection",
  "reversal",
  "riposte",
  "warfare",
  "weakening",
]);

export const SEL_KEY = "e7history-hero";

export const dateTxt = (iso, withTime = false) =>
  iso
    ? new Date(iso).toLocaleString(
        "pt-BR",
        withTime
          ? { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }
          : { day: "2-digit", month: "2-digit", year: "numeric" },
      )
    : "–";

export const val = (k, v) => (PCT_STATS.has(k) ? `${Math.round(v)}%` : Math.round(v));

export function activeSets(items) {
  const counts: Record<string, number> = {};
  for (const it of items) counts[it.set] = (counts[it.set] || 0) + 1;
  return Object.entries(counts)
    .map(([set, n]) => ({ set, times: Math.floor(n / (FOUR.has(set) ? 4 : 2)) }))
    .filter((s) => s.times > 0)
    .sort((a, b) => Number(FOUR.has(b.set)) - Number(FOUR.has(a.set)));
}

export const STATUS = {
  here: { cls: "ok", txt: () => "Já está nele" },
  other: { cls: "warn", txt: (it) => `Hoje em: ${it.owner}` },
  free: { cls: "free", txt: () => "Solto no inventário" },
  gone: { cls: "bad", txt: () => "Não existe mais" },
};

export function periodTitle(p) {
  if (p.current) return "Build atual";
  return p.from === p.to ? `Em ${dateTxt(p.from)}` : `De ${dateTxt(p.from)} até ${dateTxt(p.to)}`;
}

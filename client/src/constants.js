export const STATS = ["atk", "hp", "def", "spd", "chc", "chd", "eff", "efr"];
export const STAT_PT = {
  atk: "Ataque", hp: "Vida", def: "Defesa", spd: "Velocidade", chc: "Chance crít.", chd: "Dano crít.",
  eff: "Eficácia", efr: "Resistência", atk_pct: "Ataque %", hp_pct: "Vida %", def_pct: "Defesa %",
};
export const PCT_STATS = new Set(["chc", "chd", "eff", "efr", "atk_pct", "hp_pct", "def_pct"]);
export const SLOT_PT = { weapon: "Arma", helmet: "Elmo", armor: "Armadura", necklace: "Colar", ring: "Anel", boots: "Botas" };
export const SET_PT = {
  health: "Vida", defense: "Defesa", attack: "Ataque", speed: "Velocidade", critical: "Crítico", hit: "Eficácia",
  destruction: "Destruição", lifesteal: "Vampirismo", counter: "Contra-ataque", resist: "Resistência", unity: "União",
  rage: "Fúria", immunity: "Imunidade", penetration: "Penetração", revenge: "Vingança", injury: "Ferimento",
  protection: "Proteção", torrent: "Torrente", reversal: "Reversão", riposte: "Retaliação", warfare: "Guerra",
  pursuit: "Perseguição", weakening: "Enfraquecimento", fervor: "Fervor",
};
export const MAIN_OPTS = {
  necklace: ["atk", "atk_pct", "hp", "hp_pct", "def", "def_pct", "chc", "chd"],
  ring: ["atk", "atk_pct", "hp", "hp_pct", "def", "def_pct", "eff", "efr"],
  boots: ["atk", "atk_pct", "hp", "hp_pct", "def", "def_pct", "spd"],
};
export const BONUS_KEYS = ["atk", "hp", "def", "spd", "chc", "chd", "eff", "efr", "atk_pct", "hp_pct", "def_pct"];

export const fmt = (k, v) =>
  v == null ? "–" : PCT_STATS.has(k) ? `${Math.round(v)}%` : Math.round(v).toLocaleString("pt-BR");

export const setsText = (t) => (t?.sets || []).map((s) => `${SET_PT[s.set] || s.set} ${s.pieces}`).join(" + ") || "sets livres";
export const mainsText = (t) =>
  ["necklace", "ring", "boots"]
    .map((s) => `${SLOT_PT[s]}: ${(t?.mains?.[s] || []).map((m) => STAT_PT[m]).join("/") || "qualquer"}`)
    .join(" · ");

export async function api(path, opts) {
  const r = await fetch(path, opts);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || r.statusText);
  return j;
}

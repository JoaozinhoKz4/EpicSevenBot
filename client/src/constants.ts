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

export async function api(path: string, opts?: RequestInit): Promise<any> {
  const r = await fetch(path, opts);
  const j = await r.json().catch(() => ({}));
  if (r.status === 404 && path.startsWith("/api/") && !j.error) {
    // A interface é nova mas o servidor que respondeu é de uma versão antiga.
    throw new Error("O servidor do bot está desatualizado. Feche a janela antiga do bot e rode o iniciar.bat de novo.");
  }
  if (!r.ok) throw new Error(j.error || r.statusText);
  return j;
}

/**
 * Rola só o painel que contém `el` (o .pane mais próximo, ou a aba inteira no modo estreito),
 * sem mexer nos outros painéis nem na janela, ao contrário de scrollIntoView.
 * align "nearest": só rola se o elemento estiver fora da área visível; "start": leva ao topo.
 */
export function revealInPane(el, { align = "nearest", offset = 8, smooth = true } = {}) {
  if (!el) return;
  let pane = el.parentElement;
  while (pane && !(pane.scrollHeight > pane.clientHeight && /(auto|scroll)/.test(getComputedStyle(pane).overflowY))) {
    pane = pane.parentElement;
  }
  if (!pane) return;
  const p = pane.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  let delta;
  if (align === "start") delta = r.top - p.top - offset;
  else if (r.top < p.top + offset) delta = r.top - p.top - offset;
  else if (r.bottom > p.bottom - offset) delta = Math.min(r.bottom - p.bottom + offset, r.top - p.top - offset);
  else return;
  pane.scrollTo({ top: pane.scrollTop + delta, behavior: smooth ? "smooth" : "auto" });
}

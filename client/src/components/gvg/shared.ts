export const MODE_KEY = "e7gvg-modo";

export const MINE_KEY = "e7gvg-so-meus";

export const TAKINHA_GVG = "https://epicseven.takinhaflix.com/gvg";

export const LOW_SAMPLE = 30;

export const POS_PT = { Front: "Frente", Back: "Trás", Top: "Cima", Bottom: "Baixo", Left: "Esquerda", Right: "Direita", Center: "Centro" };

export const SETS_PT = {
  Speed: "Velocidade",
  Health: "Vida",
  Defense: "Defesa",
  Attack: "Ataque",
  Critical: "Crítico",
  Hit: "Eficácia",
  Destruction: "Destruição",
  Lifesteal: "Vampirismo",
  Counter: "Contra-ataque",
  Resist: "Resistência",
  Unity: "União",
  Rage: "Fúria",
  Immunity: "Imunidade",
  Penetration: "Penetração",
  Revenge: "Vingança",
  Injury: "Ferimento",
  Protection: "Proteção",
  Torrent: "Torrente",
  Reversal: "Reversão",
  Riposte: "Retaliação",
  Warfare: "Guerra",
  Pursuit: "Perseguição",
  Weakening: "Enfraquecimento",
  Fervor: "Fervor",
};

export const pct = (v, d = 1) => (v == null ? "–" : `${(v * 100).toFixed(d).replace(".", ",")}%`);

export const fmtInt = (n) => (n == null ? "–" : Number(n).toLocaleString("pt-BR"));

export const fmtDay = (iso) => (iso ? new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString("pt-BR") : "–");

export const fmtWhen = (iso) => (iso ? new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "–");

export const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

export const codesOf = (team) => team.map((h) => h.code).filter(Boolean);

export const haveCount = (team, owned) => team.filter((h) => h.code && owned.has(h.code)).length;

export const uniqSets = (sets) => [...new Set<string>(sets || [])].map((s) => SETS_PT[s] || s).join(" + ");

export function readLs(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v == null ? fallback : JSON.parse(v);
  } catch {
    return fallback;
  }
}

export function writeLs(key, v) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* armazenamento indisponível */
  }
}

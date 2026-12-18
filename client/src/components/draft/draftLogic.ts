// Estado do draft no navegador. O draft é uma lista de ações; o estado é derivado dela,
// assim "desfazer" é só remover a última ação.

// Ícones servidos pelo próprio backend (com cache local).
export { heroIconUrl as ICON } from "../../ui/HeroIcon";

// Tipos do jogo. O servidor (/api/meta) completa estas listas com qualquer elemento/classe novo
// que aparecer nos dados (applyMeta); o que ainda não tiver nome aparece com o nome cru.
export const ELEMENT_PT = { fire: "Fogo", ice: "Gelo", wind: "Terra", light: "Luz", dark: "Trevas", aether: "Éter" };
// As cores dos elementos conhecidos ficam em ui/tokens.css (--el-*) e em .el-tag[data-el].
const KNOWN_ELEMENT_COLORS = new Set(["fire", "ice", "wind", "light", "dark", "aether"]);
const cap = (s) =>
  String(s)
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
export const elementName = (k) => (k ? ELEMENT_PT[k] || cap(k) : "");
export const className = (k) => (k ? CLASS_PT[k] || cap(k) : "");

/**
 * Elemento novo vindo do servidor com cor própria: cria a regra .el-tag[data-el="..."] numa folha de
 * estilo gerada em tempo de execução, sem estilo inline. Cores inválidas são ignoradas (fica a neutra).
 */
let elementSheet: CSSStyleSheet | null = null;
function registerElementColor(key: string, color: string) {
  if (KNOWN_ELEMENT_COLORS.has(key) || typeof document === "undefined" || !CSS.supports("color", color)) return;
  if (!elementSheet) {
    elementSheet = new CSSStyleSheet();
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, elementSheet];
  }
  elementSheet.insertRule(`.el-tag[data-el="${CSS.escape(key)}"] { --el: ${color}; }`);
  KNOWN_ELEMENT_COLORS.add(key);
}
/** Junta o que o servidor sabe (elementos/classes novos) às listas acima. */
export function applyMeta(meta) {
  for (const e of meta?.elements || []) {
    if (!e?.key) continue;
    if (!ELEMENT_PT[e.key]) ELEMENT_PT[e.key] = e.pt || cap(e.key);
    if (e.color) registerElementColor(e.key, e.color);
  }
  for (const c of meta?.classes || []) if (c?.key && !CLASS_PT[c.key]) CLASS_PT[c.key] = c.pt || cap(c.key);
}
export const CLASS_PT = {
  warrior: "Guerreiro",
  knight: "Cavaleiro",
  assassin: "Assassino",
  ranger: "Arqueiro",
  mage: "Mago",
  manauser: "Espiritualista",
};
export const PHASES = [
  ["preban", "Pré-ban"],
  ["pick", "Draft"],
  ["postban", "Pós-ban"],
  ["result", "Resultado"],
];

export const DEFAULT_SETUP = { first: "me", prebanCount: 2, protectedSlot: 3 };

/** Ordem dos picks: quem começa pega 1, depois 2 e 2 alternados, e o último pega 1. */
export function pickOrder(first) {
  const A = first;
  const B = first === "me" ? "opp" : "me";
  return [A, B, B, A, A, B, B, A, A, B];
}

export function deriveState(setup, actions) {
  const s = {
    ...setup,
    prebans: { me: [], opp: [] },
    picks: { me: [], opp: [] },
    postban: { me: null, opp: null },
  };
  for (const a of actions) {
    if (a.type === "preban") s.prebans[a.side].push(a.code);
    else if (a.type === "pick") s.picks[a.side].push(a.code);
    else if (a.type === "postban") s.postban[a.side] = a.code;
  }
  return s;
}

/** Fase atual e de quem é a vez. */
export function phaseOf(s) {
  const n = s.prebanCount;
  if (s.prebans.me.length < n || s.prebans.opp.length < n) {
    return { phase: "preban", turn: s.prebans.me.length < n ? "me" : "opp" };
  }
  const order = pickOrder(s.first);
  const made = s.picks.me.length + s.picks.opp.length;
  if (made < 10) {
    const turn = order[made];
    let left = 0;
    for (let i = made; i < 10 && order[i] === turn; i++) left++;
    return { phase: "pick", turn, left, step: made };
  }
  if (!s.postban.me) return { phase: "postban", turn: "me" };
  if (!s.postban.opp) return { phase: "postban", turn: "opp" };
  return { phase: "result", turn: null };
}

/** Heróis que já não podem ser escolhidos. */
export function takenSet(s) {
  return new Set([...s.prebans.me, ...s.prebans.opp, ...s.picks.me, ...s.picks.opp]);
}

/** Ação que um clique num herói gera na fase atual (ou null se não vale). */
export function actionFor(s, ph, code) {
  if (ph.phase === "preban") {
    if (s.prebans[ph.turn].includes(code)) return null;
    return { type: "preban", side: ph.turn, code };
  }
  if (ph.phase === "pick") {
    if (takenSet(s).has(code)) return null;
    return { type: "pick", side: ph.turn, code };
  }
  if (ph.phase === "postban") {
    // Eu bano um herói do oponente; o oponente bane um meu.
    const target = ph.turn === "me" ? s.picks.opp : s.picks.me;
    const prot = s.protectedSlot ? target[s.protectedSlot - 1] : null;
    if (!target.includes(code) || code === prot) return null;
    return { type: "postban", side: ph.turn, code };
  }
  return null;
}

export function turnText(ph) {
  if (ph.phase === "preban") {
    return ph.turn === "me" ? "Seus pré-bans: escolha quem banir." : "Pré-bans do oponente: marque os heróis que ele baniu.";
  }
  if (ph.phase === "pick") {
    const n = ph.left === 2 ? "2 heróis" : "1 herói";
    return ph.turn === "me"
      ? `Sua vez: escolha ${n}.`
      : `Vez do oponente: marque ${ph.left === 2 ? "os 2 heróis" : "o herói"} que ele escolheu.`;
  }
  if (ph.phase === "postban") {
    return ph.turn === "me" ? "Pós-ban: escolha um herói do oponente para banir." : "Pós-ban do oponente: marque qual herói seu ele baniu.";
  }
  return "Draft completo.";
}

export const OVERRIDE_KEY = "e7prioridade-manual";

export const HIDE_LOW_KEY = "e7prioridade-esconder3";

export const FOCUS_KEY = "e7prioridade-foco";

export const FOCUS_FALLBACK = [
  { key: "all", label: "Geral" },
  { key: "pve", label: "PVE" },
  { key: "rta", label: "RTA" },
  { key: "gvg", label: "GvG" },
];

export const FOCUS_INFO = {
  all: { ico: "◎", hint: "Junta RTA, PVE e GvG: forte em qualquer um já basta." },
  pve: { ico: "⛰", hint: "Expedição, Caçadas, Abismo e Provação das Constelações." },
  rta: { ico: "⚔", hint: "Picks e pré-bans da temporada de RTA." },
  gvg: { ico: "⛨", hint: "Defesas mais comuns e times que as derrubam na Guerra de Guildas." },
};

export const MODE_TXT = { all: "no RTA, em PVE ou na GvG", pve: "em PVE", rta: "no RTA", gvg: "na GvG" };

export const tierHint = (key, focus) =>
  ({
    build: `Muito usados ${MODE_TXT[focus]}. Vale investir equipamento bom.`,
    later: "Úteis em alguma situação. Builde depois dos principais ou quando o conteúdo pedir.",
    skip: `Quase sem uso ${MODE_TXT[focus]} hoje. Não gaste equipamento bom com eles.`,
  })[key];

/** Mudanças manuais por foco. Versões antigas guardavam um objeto só (vale como "Geral"). */
export function readOverrides() {
  const v = readJson(OVERRIDE_KEY, {});
  const legacy = Object.values(v).some((x) => typeof x === "string");
  return legacy ? { all: v } : v;
}

export function readJson(key, fallback) {
  try {
    const v = JSON.parse(localStorage.getItem(key) || "null");
    return v ?? fallback;
  } catch {
    return fallback;
  }
}

export function writeJson(key, v) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* armazenamento indisponível */
  }
}

export const fmtDate = (iso) => (iso ? new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "–");

export const fmtInt = (n) => (n == null ? "–" : Number(n).toLocaleString("pt-BR"));

export const level = (v) => (v >= 55 ? "good" : v >= 25 ? "mid" : "low");

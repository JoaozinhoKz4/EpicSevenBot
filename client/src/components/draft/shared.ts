import { DEFAULT_SETUP } from "./draftLogic";

export const SAVE_KEY = "e7draft";

export function loadSaved() {
  try {
    const v = JSON.parse(localStorage.getItem(SAVE_KEY) || "null");
    if (v?.setup && Array.isArray(v.actions)) return v;
  } catch {
    /* nada salvo */
  }
  return { setup: DEFAULT_SETUP, actions: [], season: "", onlyOwned: false, onlyBuilt: false };
}

export const fmtDate = (iso) => (iso ? new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "–");

export const fmtInt = (n) => (n == null ? "–" : Number(n).toLocaleString("pt-BR"));

export const wpClass = (p) => (p >= 55 ? "good" : p <= 45 ? "bad" : "mid");

/* ---------------- Dados (temporada + atualização) ---------------- */

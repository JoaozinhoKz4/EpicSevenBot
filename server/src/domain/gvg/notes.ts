// Seus ataques de GvG (por conta, no banco). makeNote é a regra; loadNotes/saveNotes, o armazenamento.
import { clone, userData } from "../context.js";

/** Chave do time: códigos em ordem alfabética, unidos por "+". */
export const teamKey = (codes) => [...codes].sort().join("+");

export function loadNotes() {
  try {
    return clone(userData().notes) || [];
  } catch {
    return [];
  }
}
function saveNotes(list) {
  userData().save("notes", list);
}

const okCode = (c) => /^[a-z0-9_]{2,20}$/i.test(String(c));

/** Monta a nota (sem gravar): `attack` = chave do time listado, ou `heroes` = seu próprio time (3 códigos). */
export function makeNote({ defId, attack, heroes, text, result, artifacts }: Record<string, any>) {
  const t = String(text || "")
    .trim()
    .slice(0, 2000);
  const def = String(defId || "").slice(0, 80);
  if (!def) throw new Error("Defesa não informada.");
  const own = Array.isArray(heroes) ? heroes.map(String).filter(okCode).slice(0, 3) : [];
  const key = own.length === 3 ? teamKey(own) : String(attack || "").slice(0, 80);
  if (!key) throw new Error("Escolha os 3 heróis do ataque.");
  if (!t && !result) throw new Error("Escreva a nota ou marque se venceu.");
  const arts: Record<string, any> = {};
  for (const [code, name] of Object.entries(artifacts || {})) if (okCode(code) && name) arts[code] = String(name).slice(0, 60);
  const note = {
    id: `n${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    defId: def,
    attack: key,
    heroes: own.length === 3 ? own : null,
    text: t,
    result: result === "win" || result === "loss" ? result : null,
    artifacts: Object.keys(arts).length ? arts : null,
    at: new Date().toISOString(),
  };
  return note;
}

export function addNote(input: Record<string, any>) {
  const note = makeNote(input);
  saveNotes([...loadNotes(), note]);
  return note;
}

export function deleteNote(id) {
  const list = loadNotes();
  const next = list.filter((n) => n.id !== id);
  if (next.length === list.length) return false;
  saveNotes(next);
  return true;
}

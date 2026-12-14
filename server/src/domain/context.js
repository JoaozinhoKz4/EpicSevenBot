// Dados da conta que está fazendo a requisição (bônus, gear manual, ajustes de peças, notas de GvG,
// Arena e histórico). O backend NestJS carrega esses dados do PostgreSQL (TypeORM) e roda cada
// requisição dentro de runWithUserData(); as regras do bot (que são síncronas) leem daqui com userData()
// e gravam com userData().save(tipo, valor), que atualiza a memória e agenda a gravação no banco.
// Fora de uma requisição (testes), vale um armazenamento só em memória.
import { AsyncLocalStorage } from "node:async_hooks";

const als = new AsyncLocalStorage();

/** Histórico guardado só em memória (testes). */
export function memoryHistory() {
  const entries = [];
  const snaps = new Map();
  const raws = new Map();
  return {
    list: () => entries,
    getSnap: (id) => snaps.get(id) ?? null,
    getRaw: (id) => raws.get(id) ?? null,
    saveSnap: (id, snap) => void snaps.set(id, snap),
    add: (entry, snap, raw) => {
      entries.push(entry);
      entries.sort((a, b) => a.date.localeCompare(b.date));
      snaps.set(entry.id, snap);
      raws.set(entry.id, raw);
    },
    remove: (id) => {
      const i = entries.findIndex((e) => e.id === id);
      if (i >= 0) entries.splice(i, 1);
      snaps.delete(id);
      raws.delete(id);
    },
  };
}

/** Dados vazios de uma conta. `onSave(tipo, valor)` é chamado a cada gravação. */
export function createUserData({ key = "local", extras = {}, manual = { heroes: {} }, fixes = {}, notes = [], arena = { defenses: [], records: [] }, history = memoryHistory(), onSave = null } = {}) {
  const data = {
    key, extras, manual, fixes, notes, arena, history,
    save(kind, value) {
      data[kind] = value;
      onSave?.(kind, value);
    },
  };
  return data;
}

let fallback = createUserData();
/** Só para testes: começa de novo com dados vazios. */
export function resetUserData(opts) {
  fallback = createUserData(opts);
  return fallback;
}

let strict = false;
/** No servidor: sem conta na requisição, as regras não podem cair no armazenamento compartilhado. */
export function requireUserContext() {
  strict = true;
}

export const runWithUserData = (data, fn) => als.run(data, fn);
export function userData() {
  const store = als.getStore();
  if (store) return store;
  if (strict) throw new Error("Entre na sua conta.");
  return fallback;
}
/** Cópia para as regras poderem mexer sem alterar o que está em memória antes de salvar. */
export const clone = (v) => (v == null ? v : structuredClone(v));

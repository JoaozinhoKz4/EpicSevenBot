// Dados da conta que está fazendo a requisição (bônus, gear manual, ajustes de peças, notas de GvG,
// Arena e histórico). O backend NestJS carrega esses dados do PostgreSQL (TypeORM) e roda cada
// requisição dentro de runWithUserData(); as regras do bot (que são síncronas) leem daqui com userData()
// e gravam com userData().save(tipo, valor), que atualiza a memória e agenda a gravação no banco.
// Fora de uma requisição (testes), vale um armazenamento só em memória.
import { AsyncLocalStorage } from "node:async_hooks";

/** Histórico de builds da conta (fotos do gear.txt). */
export interface HistoryRepo {
  list(): any[];
  getSnap(id: string): any;
  getRaw(id: string): any;
  saveSnap(id: string, snap: any): void;
  add(entry: any, snap: any, raw: any): void;
  remove(id: string): void;
}

export type UserDataKind = "extras" | "manual" | "fixes" | "notes" | "arena";

/** Dados da conta disponíveis para as regras do bot durante a requisição. */
export interface UserData {
  key: string;
  extras: Record<string, any>;
  manual: { heroes: Record<string, any>; [k: string]: any };
  fixes: Record<string, any>;
  notes: any[];
  arena: { defenses: any[]; records: any[] };
  history: HistoryRepo;
  save(kind: UserDataKind, value: any): void;
}

export interface UserDataInit {
  key?: string;
  extras?: Record<string, any>;
  manual?: UserData["manual"];
  fixes?: Record<string, any>;
  notes?: any[];
  arena?: UserData["arena"];
  history?: HistoryRepo;
  onSave?: ((kind: UserDataKind, value: any) => void) | null;
}

const als = new AsyncLocalStorage<UserData>();

/** Histórico guardado só em memória (testes). */
export function memoryHistory(): HistoryRepo {
  const entries = [];
  const snaps = new Map<any, any>();
  const raws = new Map<any, any>();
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
export function createUserData({
  key = "local",
  extras = {},
  manual = { heroes: {} },
  fixes = {},
  notes = [],
  arena = { defenses: [], records: [] },
  history = memoryHistory(),
  onSave = null,
}: UserDataInit = {}): UserData {
  const data: UserData = {
    key,
    extras,
    manual,
    fixes,
    notes,
    arena,
    history,
    save(kind, value) {
      data[kind] = value;
      onSave?.(kind, value);
    },
  };
  return data;
}

let fallback = createUserData();
/** Só para testes: começa de novo com dados vazios. */
export function resetUserData(opts?: UserDataInit): UserData {
  fallback = createUserData(opts);
  return fallback;
}

let strict = false;
/** No servidor: sem conta na requisição, as regras não podem cair no armazenamento compartilhado. */
export function requireUserContext() {
  strict = true;
}

export const runWithUserData = <T>(data: UserData, fn: () => T): T => als.run(data, fn);
export function userData(): UserData {
  const store = als.getStore();
  if (store) return store;
  if (strict) throw new Error("Entre na sua conta.");
  return fallback;
}
/** Cópia para as regras poderem mexer sem alterar o que está em memória antes de salvar. */
export const clone = <T>(v: T): T => (v == null ? v : structuredClone(v));

import { http, query, seg } from "./client";

/** Gear da conta, builds, bônus e ajustes de peças. */
export const gearApi = {
  current: () => http.get("/api/gear"),
  upload: (file: File) => http.upload("/api/gear", file),
  target: (code: string) => http.get(`/api/target/${seg(code)}`),
  optimize: (targets: unknown, options: unknown) => http.post("/api/optimize", { targets, options }),
  compare: (code: string) => http.get(`/api/compare/${seg(code)}`),
  upgrade: () => http.get("/api/upgrade"),
  extras: (code: string) => http.get(`/api/extras/${seg(code)}`),
  saveExtras: (code: string, body: unknown) => http.put(`/api/extras/${seg(code)}`, body),
  itemFix: (id: string) => http.get(`/api/item-fix/${seg(id)}`),
  saveItemFix: (id: string, body: unknown) => http.put(`/api/item-fix/${seg(id)}`, body),
  removeItemFix: (id: string) => http.del(`/api/item-fix/${seg(id)}`),
};

/** Gear manual (heróis montados à mão). */
export const manualGearApi = {
  list: () => http.get("/api/manual-gear"),
  get: (code: string) => http.get(`/api/manual-gear/${seg(code)}`),
  save: (code: string, body: { owned: unknown; items: unknown }) => http.put(`/api/manual-gear/${seg(code)}`, body),
  remove: (code: string) => http.del(`/api/manual-gear/${seg(code)}`),
  exportText: (code: string) => http.get(`/api/manual-gear/${seg(code)}/export`),
  importText: (text: string) => http.post("/api/manual-gear-import", { text }),
  inventory: (slot: string, filter: { set?: string; main?: string }) => http.get(`/api/manual-gear-inventory/${seg(slot)}${query(filter)}`),
};

/** Prioridades de build e dados de PVE. */
export const priorityApi = {
  get: () => http.get("/api/priority"),
  updatePve: () => http.post("/api/pve/update"),
};

/** Builds compartilhadas por link. */
export const shareApi = {
  create: (payload: unknown) => http.post("/api/share", payload),
  get: (id: string) => http.get(`/api/share/${seg(id)}`),
};

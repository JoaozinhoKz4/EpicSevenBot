import { http, seg } from "./client";

/** Guerra de guildas: dados, Sync, notas de ataque e defesas da conta. */
export const gvgApi = {
  get: () => http.get("/api/gvg"),
  syncStatus: () => http.get("/api/gvg/sync"),
  startSync: () => http.post("/api/gvg/sync"),
  lookup: (names: string[]) => http.post("/api/gvg/lookup", { names }),
  saveNote: (body: unknown) => http.post("/api/gvg/notes", body),
  removeNote: (id: string) => http.del(`/api/gvg/notes/${seg(id)}`),
  defenses: () => http.get("/api/gvg/defenses"),
  saveDefense: (body: unknown) => http.post("/api/gvg/defenses", body),
  removeDefense: (id: string | number) => http.del(`/api/gvg/defenses/${seg(id)}`),
};

/** Arena: defesas vistas e lutas registradas. */
export const arenaApi = {
  get: () => http.get("/api/arena"),
  saveDefense: (heroes: unknown) => http.post("/api/arena/defenses", { heroes }),
  removeDefense: (id: string) => http.del(`/api/arena/defenses/${seg(id)}`),
  saveRecord: (body: unknown) => http.post("/api/arena/records", body),
  removeRecord: (id: string) => http.del(`/api/arena/records/${seg(id)}`),
};

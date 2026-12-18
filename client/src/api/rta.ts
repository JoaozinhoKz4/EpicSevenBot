import { http, query, seg } from "./client";

/** Draft de RTA: dados de temporada, recomendações e histórico de drafts. */
export const rtaApi = {
  status: () => http.get("/api/rta/status"),
  heroes: (season?: string) => http.get(`/api/rta/heroes${query({ season })}`),
  recommend: (body: unknown) => http.post("/api/rta/recommend", body),
  update: (season: string | null) => http.post("/api/rta/update", { season }),
  drafts: (season?: string) => http.get(`/api/rta/drafts${query({ season })}`),
  saveDraft: (body: unknown) => http.post("/api/rta/drafts", body),
  patchDraft: (id: string | number, body: unknown) => http.patch(`/api/rta/drafts/${seg(id)}`, body),
  removeDraft: (id: string | number) => http.del(`/api/rta/drafts/${seg(id)}`),
};

import { http, seg } from "./client";

/** Histórico de gear da conta. */
export const historyApi = {
  list: () => http.get("/api/history"),
  hero: (id: string) => http.get(`/api/history/hero/${seg(id)}`),
  importFile: (file: File, date: number) => http.upload("/api/history/import", file, { "X-File-Date": String(date) }),
  remove: (id: string) => http.del(`/api/history/${seg(id)}`),
};

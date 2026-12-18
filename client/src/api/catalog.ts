import type { MetaInfo } from "../../../shared/api";
import { http } from "./client";

/** Dados do jogo iguais para todas as contas. */
export const catalogApi = {
  meta: () => http.get<MetaInfo>("/api/meta"),
  heroes: () => http.get("/api/heroes"),
  artifacts: () => http.get("/api/artifacts"),
  spineManifest: () => http.get("/api/spine/manifest"),
};

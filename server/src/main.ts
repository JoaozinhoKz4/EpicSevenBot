// Backend do Planejador E7 (NestJS + TypeORM/PostgreSQL).
import "reflect-metadata";
import { Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import express from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { AppModule } from "./app.module.js";
import { requireUserContext } from "./domain/context.js";
import { ensureData } from "./domain/data.js";
import { autoUpdatePve } from "./domain/pve/store.js";
import { autoUpdate } from "./domain/rta/store.js";
import { autoSyncHeroes } from "./domain/gvg/sync.js";

const PORT = Number(process.env.PORT || 8777);
// No Docker o backend escuta em 0.0.0.0; rodando direto na máquina, só nela.
const HOST = process.env.HOST || "127.0.0.1";
const CLIENT_DIST = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../client/dist");

async function bootstrap() {
  const log = new Logger("E7");
  requireUserContext();
  // herodata, builds do Samuh e artefatos (cache em DATA_DIR). Com DATA_BEST_EFFORT=true (Render), uma fonte fora do ar
  // só gera aviso; o admin baixa de novo depois em POST /api/update-data.
  await ensureData({ bestEffort: process.env.DATA_BEST_EFFORT === "true" });

  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false });
  app.set("trust proxy", true);
  // gear.txt chega cru (pode passar de 10 MB); o resto é JSON.
  app.use(["/api/gear", "/api/history/import"], express.raw({ type: "*/*", limit: "50mb" }));
  app.use(express.json({ limit: "10mb" }));
  app.enableShutdownHooks();

  // Sem o nginx (rodando fora do Docker), o próprio backend serve o build do React.
  if (fs.existsSync(CLIENT_DIST)) {
    app.use(express.static(CLIENT_DIST));
    app.use(/^\/(?!api\/).*/, (_req: express.Request, res: express.Response) => res.sendFile(path.join(CLIENT_DIST, "index.html")));
  }

  await app.listen(PORT, HOST);
  log.log(`Backend rodando em http://${HOST === "0.0.0.0" ? "localhost" : HOST}:${PORT}`);
  autoUpdate(); // dados de RTA em segundo plano
  autoUpdatePve(); // estatísticas de PVE
  autoSyncHeroes(); // heróis novos (lista + status base do E7GW), uma vez por dia
}

bootstrap().catch((e) => {
  console.error(e);
  process.exit(1);
});

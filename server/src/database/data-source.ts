// Configuração do TypeORM usada pelo Nest (app.module), pela CLI de migrations (cli.ts) e pelos scripts.
import "reflect-metadata";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DataSource, type DataSourceOptions } from "typeorm";
import { ENTITIES } from "./entities.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));

export function dataSourceOptions(): DataSourceOptions {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Defina DATABASE_URL (veja o .env.example).");
  return {
    type: "postgres",
    url,
    ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: false } : undefined,
    extra: { max: Number(process.env.DATABASE_POOL_MAX || 10) },
    entities: ENTITIES,
    migrations: [path.join(HERE, "migrations", "*.js")],
    migrationsTableName: "migrations",
    synchronize: false,
    logging: process.env.DATABASE_LOG === "true" ? "all" : ["error", "warn"],
  };
}

export const createDataSource = () => new DataSource(dataSourceOptions());

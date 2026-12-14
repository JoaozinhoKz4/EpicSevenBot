// Pastas do projeto. DATA_DIR pode vir do ambiente (no Docker é um volume).
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(HERE, "../../../data"));

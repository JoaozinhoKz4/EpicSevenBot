// Copia os dados do usuário de uma pasta data/ (contas, histórico, gear atual, ajustes, notas) para o
// PostgreSQL de DATABASE_URL. Uso: npm run db:import -w server -- [pasta] [--sobrescrever]
// Sem pasta, usa a data/ do projeto. Por padrão não sobrescreve o que já está no banco.
import path from "node:path";
import { closeStorage, importFolder, initStorage } from "../storage.js";

const args = process.argv.slice(2);
const overwrite = args.includes("--sobrescrever");
const dir = args.find((a) => !a.startsWith("--"));
if (!process.env.DATABASE_URL) {
  console.error("Defina DATABASE_URL (veja o .env.example).");
  process.exit(1);
}
await initStorage({ retries: 5 });
const n = await importFolder(dir ? path.resolve(dir) : undefined, { overwrite });
console.log(`${n} arquivos copiados para o PostgreSQL.`);
await closeStorage();

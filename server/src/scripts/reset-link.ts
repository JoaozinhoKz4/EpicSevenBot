// Gera um link de redefinição de senha para uma conta (para quando o próprio admin esqueceu a senha).
//   npm run password:reset-link -w server -- "Nome da conta"
//   no Docker: docker compose exec backend node server/dist/scripts/reset-link.js "Nome da conta"
// O link completo usa PUBLIC_URL (ou http://localhost:WEB_PORT).
import "reflect-metadata";
import { createDataSource } from "../database/data-source.js";
import { User } from "../database/entities.js";
import { userKey } from "../domain/accounts.js";
import { issueResetToken, publicUrl, RESET_HOURS } from "../common/password-reset.js";

const name = process.argv.slice(2).join(" ").trim();
if (!name) {
  console.error('Use: npm run password:reset-link -w server -- "Nome da conta"');
  process.exit(1);
}
const ds = createDataSource();
await ds.initialize();
await ds.runMigrations();
try {
  const user = await ds.getRepository(User).findOne({ where: { key: userKey(name) } });
  if (!user) {
    console.error(`Conta "${name}" não encontrada.`);
    process.exitCode = 1;
  } else {
    const { path, expiresAt } = await issueResetToken(ds, user.id, null);
    console.log(`Link de redefinição para "${user.name}" (vale ${RESET_HOURS} h, até ${expiresAt.toLocaleString("pt-BR")}, uso único):`);
    console.log(`${publicUrl()}${path}`);
  }
} finally {
  await ds.destroy();
}

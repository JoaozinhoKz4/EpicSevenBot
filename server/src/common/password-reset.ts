// Links de redefinição de senha. Quem gera o link é um admin (aba Admin), a recuperação por e-mail ou pelo gear,
// ou quem tem acesso ao servidor (npm run password:reset-link). O link vale RESET_HOURS (padrão 24 h),
// serve uma vez só e gerar um novo cancela os anteriores da mesma conta.
import crypto from "node:crypto";
import { DataSource, IsNull } from "typeorm";
import { PasswordReset } from "../database/entities.js";
import { newToken } from "../domain/accounts.js";

export const RESET_HOURS = Math.max(1, Number(process.env.RESET_HOURS) || 24);
export const hashResetToken = (token: string) =>
  crypto
    .createHash("sha256")
    .update(String(token || ""))
    .digest("hex");

/** Caminho do link (o site lê ?reset= na tela de entrada). */
export const resetPath = (token: string) => `/?reset=${token}`;

/** Endereço público do site, para o comando no servidor montar o link completo. */
export const publicUrl = () =>
  String(process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || `http://localhost:${process.env.WEB_PORT || 8080}`).replace(
    /\/+$/,
    "",
  );

export async function issueResetToken(db: DataSource, userId: string, createdBy: string | null = null) {
  const repo = db.getRepository(PasswordReset);
  // Um link por vez: os anteriores que ainda não foram usados deixam de valer.
  await repo.delete({ userId, usedAt: IsNull() });
  const token = newToken();
  const expiresAt = new Date(Date.now() + RESET_HOURS * 3600e3);
  await repo.insert({ userId, tokenHash: hashResetToken(token), createdBy, expiresAt });
  return { token, expiresAt, path: resetPath(token) };
}

// Regras de conta (sem banco): chave do usuário, validação de nome/senha e hash da senha (scrypt).
import crypto from "node:crypto";

export const ROLES = ["user", "admin"];
export const SESSION_DAYS = 90;

/** Chave do usuário: minúsculas, sem acento, só letras, números, _, . e -. */
export const userKey = (name) =>
  String(name || "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase().replace(/[^a-z0-9_.-]+/g, "_").replace(/^\.+/, "_");

export const newSalt = () => crypto.randomBytes(16).toString("hex");
export const newToken = () => crypto.randomBytes(24).toString("hex");
export const hashPassword = (pw, salt) => crypto.scryptSync(String(pw), salt, 64).toString("hex");

export function checkPassword(pw, salt, hash) {
  const a = Buffer.from(hashPassword(pw, salt), "hex");
  const b = Buffer.from(String(hash || ""), "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** Valida nome e senha do cadastro. Lança erro com a mensagem em português; devolve o nome limpo. */
export function checkInput(name, password) {
  name = String(name || "").trim();
  if (name.length < 2 || name.length > 30) throw new Error("O nome precisa ter de 2 a 30 caracteres.");
  if (!/^[\p{L}\p{N} _.-]+$/u.test(name)) throw new Error("Use só letras, números, espaço, ponto, _ ou - no nome.");
  if (String(password || "").length < 4) throw new Error("A senha precisa ter pelo menos 4 caracteres.");
  return name;
}

/** Contas que sempre são admin (variável ADMIN_USERS, nomes separados por vírgula). */
export const envAdmins = () => new Set<any>(String(process.env.ADMIN_USERS || "").split(",").map((n) => userKey(n)).filter(Boolean));

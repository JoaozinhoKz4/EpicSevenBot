// Regras de conta (sem banco): chave do usuário, validação de nome/senha e hash da senha (scrypt).
import crypto from "node:crypto";

export const ROLES = ["user", "admin"];
export const SESSION_DAYS = 90;
/** Tamanho mínimo da senha nova (cadastro, troca e redefinição). Senhas antigas mais curtas continuam entrando. */
export const PASSWORD_MIN = Math.max(4, Number(process.env.PASSWORD_MIN) || 8);

/** Chave do usuário: minúsculas, sem acento, só letras, números, _, . e -. */
export const userKey = (name) =>
  String(name || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_.-]+/g, "_")
    .replace(/^\.+/, "_");

export const newSalt = () => crypto.randomBytes(16).toString("hex");
export const newToken = () => crypto.randomBytes(24).toString("hex");
export const hashPassword = (pw, salt) => crypto.scryptSync(String(pw), salt, 64).toString("hex");

export function checkPassword(pw, salt, hash) {
  const a = Buffer.from(hashPassword(pw, salt), "hex");
  const b = Buffer.from(String(hash || ""), "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** Nome de conta novo: só letras sem acento (A-Z) e números, sem espaços nem caracteres especiais. */
export const ACCOUNT_NAME_RE = /^[A-Za-z0-9]+$/;
export const ACCOUNT_NAME_RULE = "Use só letras sem acento e números no nome, sem espaços nem caracteres especiais.";

/**
 * Valida nome e senha do cadastro. Lança erro com a mensagem em português; devolve o nome limpo.
 * A regra do nome vale só para contas novas: contas antigas (ex.: com acento) continuam entrando, porque o login
 * compara pela chave normalizada (userKey) e não passa por aqui.
 */
export function checkInput(name, password) {
  name = String(name || "").trim();
  if (name.length < 2 || name.length > 30) throw new Error("O nome precisa ter de 2 a 30 caracteres.");
  if (!ACCOUNT_NAME_RE.test(name)) throw new Error(ACCOUNT_NAME_RULE);
  checkNewPassword(password);
  return name;
}

/** Valida uma senha nova; lança erro com a mensagem em português. */
export function checkNewPassword(password) {
  if (String(password || "").length < PASSWORD_MIN) throw new Error(`A senha precisa ter pelo menos ${PASSWORD_MIN} caracteres.`);
}

/**
 * Normaliza e valida um e-mail (minúsculas, sem espaços). Devolve o e-mail limpo ou lança erro.
 * A validação é só de formato: quem prova que o e-mail é da pessoa é o link de confirmação.
 */
export function normalizeEmail(email) {
  const e = String(email || "")
    .trim()
    .toLowerCase();
  if (e.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e)) throw new Error("E-mail inválido.");
  return e;
}

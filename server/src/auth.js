// Login e controle de acesso. As contas ficam em users.json (no PostgreSQL quando há DATABASE_URL).
// Senhas guardadas com scrypt (sal por usuário); a sessão é um cookie HttpOnly que dura 90 dias.
// Perfis: "user" e "admin". A primeira conta criada vira admin; ADMIN_USERS (nomes separados por vírgula)
// também dá admin. Admin pode bloquear contas e trocar perfis no painel de admin.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "./data.js";
import { store } from "./storage.js";

const FILE = path.join(DATA_DIR, "users.json");
export const COOKIE = "e7sid";
export const ROLES = ["user", "admin"];
const envAdmins = () => new Set(String(process.env.ADMIN_USERS || "").split(",").map((n) => userKey(n)).filter(Boolean));
const roleOf = (key, u) => (envAdmins().has(key) ? "admin" : u?.role === "admin" ? "admin" : "user");
const secureCookie = () => (process.env.COOKIE_SECURE === "true" ? "; Secure" : "");
const SESSION_DAYS = 90;

function load() {
  try {
    const d = JSON.parse(store.readFileSync(FILE, "utf8"));
    return { users: d.users || {}, sessions: d.sessions || {} };
  } catch {
    return { users: {}, sessions: {} };
  }
}
function save(d) {
  store.writeFileSync(FILE, JSON.stringify(d, null, 2));
}

/** Chave do usuário (nome de pasta seguro): minúsculas, sem acento. */
export const userKey = (name) =>
  String(name || "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase().replace(/[^a-z0-9_.-]+/g, "_").replace(/^\.+/, "_");

const hashPw = (pw, salt) => crypto.scryptSync(String(pw), salt, 64).toString("hex");

function checkInput(name, password) {
  name = String(name || "").trim();
  if (name.length < 2 || name.length > 30) throw new Error("O nome precisa ter de 2 a 30 caracteres.");
  if (!/^[\p{L}\p{N} _.-]+$/u.test(name)) throw new Error("Use só letras, números, espaço, ponto, _ ou - no nome.");
  if (String(password || "").length < 4) throw new Error("A senha precisa ter pelo menos 4 caracteres.");
  return name;
}

function newSession(d, key) {
  const token = crypto.randomBytes(24).toString("hex");
  const now = Date.now();
  // Limpa sessões vencidas.
  for (const [t, s] of Object.entries(d.sessions)) if (now - s.createdAt > SESSION_DAYS * 864e5) delete d.sessions[t];
  d.sessions[token] = { user: key, createdAt: now };
  return token;
}

export function register(name, password) {
  name = checkInput(name, password);
  const d = load();
  const key = userKey(name);
  if (d.users[key]) throw new Error("Já existe uma conta com esse nome.");
  const salt = crypto.randomBytes(16).toString("hex");
  if (process.env.ALLOW_REGISTRATION === "false" && Object.keys(d.users).length) throw new Error("Novas contas estão desativadas. Peça a um admin.");
  const firstAccount = !Object.keys(d.users).length;
  d.users[key] = { name, salt, hash: hashPw(password, salt), createdAt: Date.now(), role: firstAccount ? "admin" : "user", lastLoginAt: Date.now() };
  const token = newSession(d, key);
  save(d);
  return { token, user: { key, name, role: roleOf(key, d.users[key]) } };
}

export function login(name, password) {
  const d = load();
  const key = userKey(name);
  const u = d.users[key];
  const ok = u && crypto.timingSafeEqual(Buffer.from(hashPw(password, u.salt), "hex"), Buffer.from(u.hash, "hex"));
  if (!ok) throw new Error("Nome ou senha incorretos.");
  if (u.disabled) throw new Error("Esta conta está bloqueada. Fale com um admin.");
  u.lastLoginAt = Date.now();
  const token = newSession(d, key);
  save(d);
  return { token, user: { key, name: u.name, role: roleOf(key, u) } };
}

export function logout(token) {
  const d = load();
  if (token && d.sessions[token]) {
    delete d.sessions[token];
    save(d);
  }
}

export const hasUsers = () => Object.keys(load().users).length > 0;

function readCookie(req, name) {
  for (const part of String(req.headers.cookie || "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
}

/** Usuário da requisição (ou null). */
export function sessionUser(req) {
  const token = readCookie(req, COOKIE);
  if (!token) return null;
  const d = load();
  const s = d.sessions[token];
  if (!s || Date.now() - s.createdAt > SESSION_DAYS * 864e5) return null;
  const u = d.users[s.user];
  if (!u || u.disabled) return null;
  return { key: s.user, name: u.name, role: roleOf(s.user, u), token };
}

export function setSessionCookie(res, token) {
  res.setHeader("Set-Cookie", `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}${secureCookie()}`);
}
export function clearSessionCookie(res) {
  res.setHeader("Set-Cookie", `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secureCookie()}`);
}

/** Middleware: exige login. */
export function requireUser(req, res, next) {
  const u = sessionUser(req);
  if (!u) return res.status(401).json({ error: "Entre na sua conta para ver o histórico." });
  req.user = u;
  next();
}

/** Middleware: exige perfil admin. */
export function requireAdmin(req, res, next) {
  const u = sessionUser(req);
  if (!u) return res.status(401).json({ error: "Entre na sua conta." });
  if (u.role !== "admin") return res.status(403).json({ error: "Só administradores podem ver isso." });
  req.user = u;
  next();
}

// ---------- Administração de contas ----------
/** Contas para o painel de admin (sem senha). */
export function listUsers() {
  const d = load();
  const now = Date.now();
  const active = {};
  for (const s of Object.values(d.sessions)) if (now - s.createdAt <= SESSION_DAYS * 864e5) active[s.user] = (active[s.user] || 0) + 1;
  return Object.entries(d.users)
    .map(([key, u]) => ({
      key, name: u.name, role: roleOf(key, u), roleFromEnv: envAdmins().has(key), disabled: !!u.disabled,
      createdAt: u.createdAt || null, lastLoginAt: u.lastLoginAt || null, sessions: active[key] || 0,
    }))
    .sort((a, b) => (b.lastLoginAt || 0) - (a.lastLoginAt || 0));
}

const adminCount = (d) => Object.entries(d.users).filter(([k, u]) => !u.disabled && roleOf(k, u) === "admin").length;

/** Troca perfil e/ou bloqueio de uma conta. `actor` é a chave do admin que fez a mudança. */
export function updateUser(key, { role, disabled } = {}, actor = null) {
  const d = load();
  const u = d.users[key];
  if (!u) throw new Error("Conta não encontrada.");
  if (key === actor && (role === "user" || disabled === true)) throw new Error("Você não pode tirar o seu próprio acesso de admin.");
  if (role != null) {
    if (!ROLES.includes(role)) throw new Error("Perfil inválido.");
    if (role === "user" && envAdmins().has(key)) throw new Error("Essa conta é admin pelo ADMIN_USERS do servidor.");
    u.role = role;
  }
  if (disabled != null) u.disabled = !!disabled;
  if (adminCount(d) === 0) throw new Error("Precisa sobrar pelo menos um admin ativo.");
  if (u.disabled) for (const [t, s] of Object.entries(d.sessions)) if (s.user === key) delete d.sessions[t];
  save(d);
  return listUsers().find((x) => x.key === key);
}

/** Encerra todas as sessões de uma conta. */
export function revokeSessions(key) {
  const d = load();
  let n = 0;
  for (const [t, s] of Object.entries(d.sessions)) if (s.user === key) { delete d.sessions[t]; n++; }
  save(d);
  return n;
}

/** Garante um admin: sem nenhum (contas antigas, de antes dos perfis), a conta mais antiga vira admin. */
export function ensureAdmin() {
  const d = load();
  const keys = Object.keys(d.users);
  if (!keys.length || adminCount(d) > 0) return null;
  const oldest = keys.filter((k) => !d.users[k].disabled).sort((a, b) => (d.users[a].createdAt || 0) - (d.users[b].createdAt || 0))[0];
  if (!oldest) return null;
  d.users[oldest].role = "admin";
  save(d);
  console.log(`Nenhum admin encontrado: a conta "${d.users[oldest].name}" virou admin.`);
  return oldest;
}

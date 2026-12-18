import type { AccountInfo, AuthMe, AuthResult } from "../../../shared/api";
import { http, seg, type Json } from "./client";

/** Conta, sessão e recuperação de senha. */
export const authApi = {
  me: () => http.get<AuthMe>("/api/auth/me"),
  login: (name: string, password: string) => http.post<AuthResult>("/api/auth/login", { name, password }),
  register: (name: string, password: string) => http.post<AuthResult>("/api/auth/register", { name, password }),
  logout: () => http.post("/api/auth/logout"),
  account: () => http.get<AccountInfo>("/api/auth/account"),
  changePassword: (current: string, password: string) => http.post<Json>("/api/auth/password", { current, password }),
  /** Rotas de e-mail e recuperação: o corpo varia por passo, então recebem o objeto pronto. */
  post: (path: "email" | "email/confirm" | "email/remove" | "email/resend" | string, body: unknown) =>
    http.post<Json>(`/api/auth/${path}`, body),
  resetCheck: (token: string) => http.post<Json>("/api/auth/reset/check", { token }),
  reset: (token: string, password: string) => http.post<Json>("/api/auth/reset", { token, password }),
  recoverStart: (name: string) => http.post<Json>("/api/auth/recover/start", { name }),
  recoverEmail: (login: string) => http.post<Json>("/api/auth/recover/email", { login }),
  recoverAnswer: (id: string, answers: unknown) => http.post<Json>("/api/auth/recover/answer", { id, answers }),
  confirmEmail: (token: string) => http.post<Json>("/api/auth/email/confirm", { token }),
};

/** Área do admin. */
export const adminApi = {
  metrics: (days: number) => http.get(`/api/admin/metrics?days=${seg(days)}`),
  users: () => http.get("/api/admin/users"),
  updateUser: (key: string, body: unknown) => http.patch(`/api/admin/users/${seg(key)}`, body),
  logoutUser: (key: string) => http.post(`/api/admin/users/${seg(key)}/logout`),
  resetLink: (key: string) => http.post(`/api/admin/users/${seg(key)}/reset-link`),
};
